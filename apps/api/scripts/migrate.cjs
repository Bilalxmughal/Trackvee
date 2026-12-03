#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const migrationsDir = path.resolve(__dirname, '../migrations');
const ledgerName = 'yotrack_schema_migrations';
const baselineThrough = 58;
const migrationLockId = 806_391_058;
const baselineSchemaMarkers = new Map([
  ['055_internal_role_permissions.sql', 'has_internal_role_permissions'],
  ['055_user_city_access.sql', 'has_user_city_access'],
]);

function shouldRecordBaselineMigration(migration, schema) {
  const marker = baselineSchemaMarkers.get(migration.name);
  return !marker || schema[marker] === true;
}

function loadDatabaseUrl() {
  if (!process.env.DATABASE_URL) {
    const envPath = path.resolve(__dirname, '../../../.env');
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  return process.env.DATABASE_URL;
}

function readMigrations() {
  return fs.readdirSync(migrationsDir)
    .filter(name => /^\d{3}_[a-z0-9_]+\.sql$/i.test(name))
    .sort()
    .map(name => {
      const sql = fs.readFileSync(path.join(migrationsDir, name), 'utf8');
      return {
        name,
        version: Number(name.slice(0, 3)),
        sql,
        checksum: crypto.createHash('sha256').update(sql).digest('hex'),
      };
    });
}

async function tableExists(db) {
  const { rows } = await db.query('SELECT to_regclass($1) IS NOT NULL AS exists', [`public.${ledgerName}`]);
  return rows[0].exists;
}

async function ensureLedger(db, migrations) {
  if (await tableExists(db)) {
    const { rows } = await db.query(`SELECT EXISTS (SELECT 1 FROM ${ledgerName}) AS has_records`);
    if (rows[0].has_records) return;
  }

  const bootstrap = migrations.find(migration => migration.name === '059_schema_migration_ledger.sql');
  if (!bootstrap) throw new Error('Migration 059_schema_migration_ledger.sql is required to initialize migration tracking');

  const { rows } = await db.query(`
    SELECT
      EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> $1) AS has_application_tables,
      to_regclass('public.global_display_id_seq') IS NOT NULL AS has_global_sequence,
      to_regclass('public.push_notification_campaigns') IS NOT NULL AS has_campaigns,
      to_regclass('public.internal_role_permissions') IS NOT NULL AS has_internal_role_permissions,
      to_regclass('public.user_city_access') IS NOT NULL AS has_user_city_access,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'push_notification_campaigns' AND column_name = 'display_id'
      ) AS has_campaign_display_id
  `, [ledgerName]);
  const schema = rows[0];
  const isProductionBaseline = schema.has_global_sequence && schema.has_campaigns && schema.has_campaign_display_id;
  if (schema.has_application_tables && !isProductionBaseline) {
    throw new Error('Existing database schema does not match the verified migration-058 baseline; refusing automatic migration bootstrap');
  }

  await db.query('BEGIN');
  try {
    await db.query(bootstrap.sql);
    await db.query(
      `INSERT INTO ${ledgerName} (name, checksum) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
      [bootstrap.name, bootstrap.checksum],
    );

    if (isProductionBaseline) {
      for (const migration of migrations.filter(item => item.version <= baselineThrough && shouldRecordBaselineMigration(item, schema))) {
        await db.query(
          `INSERT INTO ${ledgerName} (name, checksum) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
          [migration.name, migration.checksum],
        );
      }
      console.log(`Recorded existing production migrations through ${String(baselineThrough).padStart(3, '0')} without rerunning them`);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

async function run() {
  const migrations = readMigrations();
  const db = new Client({ connectionString: loadDatabaseUrl(), connectionTimeoutMillis: 10_000 });
  await db.connect();
  let lockAcquired = false;
  try {
    await db.query('SELECT pg_advisory_lock($1::bigint)', [migrationLockId]);
    lockAcquired = true;
    await ensureLedger(db, migrations);

    const { rows } = await db.query(`SELECT name, checksum FROM ${ledgerName}`);
    const applied = new Map(rows.map(row => [row.name, row.checksum.trim()]));

    for (const migration of migrations) {
      const existingChecksum = applied.get(migration.name);
      if (existingChecksum) {
        if (existingChecksum !== migration.checksum) {
          throw new Error(`Checksum mismatch for applied migration ${migration.name}; applied migration files must remain immutable`);
        }
        continue;
      }

      await db.query('BEGIN');
      try {
        await db.query(migration.sql);
        await db.query(`INSERT INTO ${ledgerName} (name, checksum) VALUES ($1, $2)`, [migration.name, migration.checksum]);
        await db.query('COMMIT');
        console.log(`Applied ${migration.name}`);
      } catch (error) {
        await db.query('ROLLBACK');
        throw new Error(`Migration ${migration.name} failed: ${error.message}`, { cause: error });
      }
    }
    console.log('Database migrations are current');
  } finally {
    if (lockAcquired) await db.query('SELECT pg_advisory_unlock($1::bigint)', [migrationLockId]);
    await db.end();
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error(`Migration runner failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { readMigrations, shouldRecordBaselineMigration };
