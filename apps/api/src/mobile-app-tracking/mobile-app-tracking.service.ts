import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { MobileAppTrackingQueryDto, MobileInstallRegistrationDto, MobileScreenUsageBatchDto, MobileUsageConsentDto } from './dto/mobile-app-tracking.dto.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class MobileAppTrackingService {
  constructor(private readonly db: DataSource) {}

  async registerInstall(user: User, dto: MobileInstallRegistrationDto) {
    if (!user.organizationId || !user.role.startsWith('client_')) throw new BadRequestException('A client account is required');
    const result = await this.db.query(`
      INSERT INTO mobile_app_installs (
        installation_id, user_id, organization_id, platform, manufacturer, model,
        os_name, os_version, app_version, build_version, consent_version
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (installation_id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        manufacturer = EXCLUDED.manufacturer,
        model = EXCLUDED.model,
        os_name = EXCLUDED.os_name,
        os_version = EXCLUDED.os_version,
        app_version = EXCLUDED.app_version,
        build_version = EXCLUDED.build_version,
        consent_version = EXCLUDED.consent_version,
        consent_at = NOW(),
        consent_revoked_at = NULL,
        last_seen_at = NOW()
      WHERE mobile_app_installs.organization_id = EXCLUDED.organization_id
      RETURNING id, installation_id AS "installationId", first_seen_at AS "firstSeenAt",
        last_seen_at AS "lastSeenAt", platform, app_version AS "appVersion"
    `, [dto.installationId, user.id, user.organizationId, dto.platform, dto.manufacturer ?? null,
      dto.model ?? null, dto.osName ?? null, dto.osVersion ?? null, dto.appVersion ?? null, dto.buildVersion ?? null, dto.consentVersion]);
    if (!result[0]) throw new ConflictException('This app installation is already linked to another organization');
    return result[0];
  }

  async updateConsent(user: User, dto: MobileUsageConsentDto) {
    if (!user.organizationId || !user.role.startsWith('client_')) throw new BadRequestException('A client account is required');
    if (dto.allowed) return { allowed: true, registered: false };
    await this.db.query(`DELETE FROM mobile_app_installs WHERE installation_id=$1 AND user_id=$2 AND organization_id=$3`,
      [dto.installationId, user.id, user.organizationId]);
    return { allowed: false, removed: true };
  }

  async recordScreenEvents(user: User, dto: MobileScreenUsageBatchDto) {
    if (!user.organizationId || !user.role.startsWith('client_')) throw new BadRequestException('A client account is required');
    const install = await this.db.query(`
      SELECT 1 FROM mobile_app_installs
      WHERE installation_id = $1 AND user_id = $2 AND organization_id = $3 AND consent_revoked_at IS NULL
    `, [dto.installationId, user.id, user.organizationId]);
    if (!install[0]) throw new NotFoundException('App installation not found');

    const now = Date.now();
    const rows: unknown[][] = [];
    for (const event of dto.events) {
      if (!UUID_RE.test(event.eventId)) throw new BadRequestException('Invalid event ID');
      const startedAt = new Date(event.startedAt);
      const endedAt = new Date(event.endedAt);
      const duration = Number(event.durationSeconds);
      const elapsed = endedAt.getTime() - startedAt.getTime();
      if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime())
        || elapsed < 0 || elapsed > 6 * 60 * 60_000 || Math.abs(elapsed / 1000 - duration) > 120
        || endedAt.getTime() > now + 5 * 60_000 || startedAt.getTime() < now - 30 * 24 * 60 * 60_000) {
        throw new BadRequestException('Screen usage time range is invalid');
      }
      rows.push([event.eventId, dto.installationId, user.id, user.organizationId,
        event.screenKey, startedAt.toISOString(), endedAt.toISOString(), duration]);
    }
    if (rows.length) {
      const values: unknown[] = [];
      const tuples = rows.map(row => {
        const offset = values.length;
        values.push(...row);
        return `(${row.map((_, index) => `$${offset + index + 1}`).join(', ')})`;
      });
      await this.db.query(`
        INSERT INTO mobile_app_usage_events
          (event_id, installation_id, user_id, organization_id, screen_key, started_at, ended_at, duration_seconds)
        VALUES ${tuples.join(', ')}
        ON CONFLICT (event_id) DO NOTHING
      `, values);
      await this.db.query('UPDATE mobile_app_installs SET last_seen_at = NOW() WHERE installation_id = $1 AND user_id = $2 AND organization_id = $3',
        [dto.installationId, user.id, user.organizationId]);
    }
    return { accepted: rows.length };
  }

  async getSummary(query: MobileAppTrackingQueryDto) {
    const { from, to } = this.range(query);
    const orgId = query.organizationId ?? null;
    const [installs, usage] = await Promise.all([
      this.db.query(`
        SELECT COUNT(*)::int AS "totalInstalls",
          COUNT(*) FILTER (WHERE last_seen_at >= NOW() - INTERVAL '7 days')::int AS "activeLast7Days",
          COUNT(*) FILTER (WHERE platform = 'android')::int AS android,
          COUNT(*) FILTER (WHERE platform = 'ios')::int AS ios
        FROM mobile_app_installs WHERE ($1::uuid IS NULL OR organization_id = $1)
      `, [orgId]),
      this.db.query(`
        SELECT COUNT(*)::int AS "screenViews",
          COALESCE(SUM(duration_seconds), 0)::bigint AS "foregroundSeconds",
          COUNT(DISTINCT user_id)::int AS "activeUsers"
        FROM mobile_app_usage_events
        WHERE event_type = 'screen_view' AND started_at >= $1 AND started_at < $2
          AND ($3::uuid IS NULL OR organization_id = $3)
      `, [from, to, orgId]),
    ]);
    return { ...installs[0], ...usage[0], from, to };
  }

  async listInstalls(query: MobileAppTrackingQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const offset = (page - 1) * limit;
    const params: unknown[] = [];
    const where: string[] = [];
    const add = (value: unknown) => { params.push(value); return `$${params.length}`; };
    if (query.organizationId) where.push(`i.organization_id = ${add(query.organizationId)}::uuid`);
    if (query.platform) where.push(`i.platform = ${add(query.platform)}`);
    if (query.q) {
      const q = add(`%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(u.email ILIKE ${q} ESCAPE '\\' OR concat_ws(' ', u.first_name, u.last_name) ILIKE ${q} ESCAPE '\\' OR o.name ILIKE ${q} ESCAPE '\\' OR i.model ILIKE ${q} ESCAPE '\\')`);
    }
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const from = this.range(query).from;
    const to = this.range(query).to;
    const count = await this.db.query(`SELECT COUNT(*)::int AS total FROM mobile_app_installs i JOIN users u ON u.id=i.user_id JOIN organizations o ON o.id=i.organization_id ${filter}`, params);
    const rows = await this.db.query(`
      SELECT i.id, i.installation_id AS "installationId", i.platform, i.manufacturer, i.model,
        i.os_name AS "osName", i.os_version AS "osVersion", i.app_version AS "appVersion",
        i.build_version AS "buildVersion", i.first_seen_at AS "firstSeenAt", i.last_seen_at AS "lastSeenAt",
        u.id AS "userId", u.display_id AS "userDisplayId", u.email,
        concat_ws(' ', u.first_name, u.last_name) AS "userName",
        o.id AS "organizationId", o.display_id AS "organizationDisplayId", o.name AS "organizationName",
        o.type AS "organizationType", o.contact_no AS "clientContact",
        EXISTS (SELECT 1 FROM mobile_push_tokens p WHERE p.installation_id=i.installation_id AND p.user_id=i.user_id AND p.organization_id=i.organization_id) AS "pushRegistered",
        (SELECT COUNT(*)::int FROM mobile_app_usage_events e WHERE e.installation_id=i.installation_id
          AND e.user_id=i.user_id AND e.organization_id=i.organization_id AND e.started_at >= $${params.length + 1}
          AND e.started_at < $${params.length + 2}) AS "screenViews",
        (SELECT COALESCE(SUM(duration_seconds), 0)::bigint FROM mobile_app_usage_events e WHERE e.installation_id=i.installation_id
          AND e.user_id=i.user_id AND e.organization_id=i.organization_id AND e.started_at >= $${params.length + 1}
          AND e.started_at < $${params.length + 2}) AS "foregroundSeconds"
      FROM mobile_app_installs i
      JOIN users u ON u.id=i.user_id
      JOIN organizations o ON o.id=i.organization_id
      ${filter}
      ORDER BY i.last_seen_at DESC
      LIMIT $${params.length + 3} OFFSET $${params.length + 4}
    `, [...params, from, to, limit, offset]);
    return { data: rows, total: count[0]?.total ?? 0, page, limit };
  }

  async getScreenUsage(query: MobileAppTrackingQueryDto) {
    const { from, to } = this.range(query);
    return this.db.query(`
      SELECT screen_key AS "screenKey", COUNT(*)::int AS visits,
        COUNT(DISTINCT user_id)::int AS "uniqueUsers",
        COUNT(DISTINCT installation_id)::int AS "uniqueInstalls",
        COALESCE(SUM(duration_seconds), 0)::bigint AS "foregroundSeconds",
        COALESCE(ROUND(AVG(duration_seconds)), 0)::int AS "averageSeconds"
      FROM mobile_app_usage_events
      WHERE event_type='screen_view' AND started_at >= $1 AND started_at < $2
        AND ($3::uuid IS NULL OR organization_id=$3)
        AND ($4::varchar IS NULL OR screen_key=$4)
      GROUP BY screen_key ORDER BY SUM(duration_seconds) DESC
    `, [from, to, query.organizationId ?? null, query.q ?? null]);
  }

  async getInstallUsage(id: string, query: MobileAppTrackingQueryDto) {
    if (!UUID_RE.test(id)) throw new NotFoundException('App install not found');
    const { from, to } = this.range(query);
    const install = await this.db.query(`
      SELECT i.id, i.installation_id AS "installationId", i.platform, i.manufacturer, i.model,
        i.os_name AS "osName", i.os_version AS "osVersion", i.app_version AS "appVersion",
        i.build_version AS "buildVersion", i.first_seen_at AS "firstSeenAt", i.last_seen_at AS "lastSeenAt",
        u.display_id AS "userDisplayId", u.email, concat_ws(' ',u.first_name,u.last_name) AS "userName",
        o.display_id AS "organizationDisplayId", o.name AS "organizationName", o.contact_no AS "clientContact"
      FROM mobile_app_installs i JOIN users u ON u.id=i.user_id JOIN organizations o ON o.id=i.organization_id
      WHERE i.id=$1
    `, [id]);
    if (!install[0]) throw new NotFoundException('App install not found');
    const screens = await this.db.query(`
      SELECT screen_key AS "screenKey", COUNT(*)::int AS visits,
        COALESCE(SUM(duration_seconds),0)::bigint AS "foregroundSeconds",
        COALESCE(ROUND(AVG(duration_seconds)),0)::int AS "averageSeconds",
        MAX(ended_at) AS "lastVisitedAt"
      FROM mobile_app_usage_events WHERE installation_id=$1 AND started_at >= $2 AND started_at < $3
      GROUP BY screen_key ORDER BY SUM(duration_seconds) DESC
    `, [install[0].installationId, from, to]);
    return { install: install[0], screens, from, to };
  }

  private range(query: MobileAppTrackingQueryDto): { from: Date; to: Date } {
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 24 * 60 * 60_000);
    const to = query.to ? new Date(query.to) : new Date();
    if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)) to.setUTCDate(to.getUTCDate() + 1);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to || to.getTime() - from.getTime() > 366 * 24 * 60 * 60_000) {
      throw new BadRequestException('Date range must be valid and no longer than 366 days');
    }
    return { from, to };
  }
}
