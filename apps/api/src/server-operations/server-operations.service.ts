import { BadGatewayException, HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile as execFileCallback } from 'node:child_process';
import { lstat, readFile, readdir, statfs } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { DataSource } from 'typeorm';
import { ServerMonitorSettingsDto } from './dto/server-monitor-settings.dto.js';
import { ApiRequestMetrics } from './api-request-metrics.js';

const execFile = promisify(execFileCallback);
const GITHUB_REPOSITORY = 'Bilalxmughal/Trackvee';
const DEPLOY_WORKFLOW = 'deploy.yml';

interface Pm2Process {
  name?: string;
  pm2_env?: { status?: string; restart_time?: number; pm_uptime?: number };
  monit?: { memory?: number; cpu?: number };
}

export interface MonitorSettings {
  memoryThresholdPercent: number;
  diskThresholdPercent: number;
  loadThresholdPercent: number;
  apiErrorThresholdPercent: number;
  apiP95ThresholdMs: number;
  gatewayLagThresholdSeconds: number;
  backupMaxAgeHours: number;
  dbConnectionThresholdPercent: number;
  dbSlowQueryThresholdSeconds: number;
}

export interface BackupHealth {
  status: 'not_configured' | 'missing' | 'stale' | 'fresh' | 'unavailable';
  lastFileAt: string | null;
  sizeBytes: number | null;
  ageHours: number | null;
}

interface ActiveMonitorAlert {
  key: string;
  severity: 'warning' | 'critical';
  message: string;
  value: number | null;
  threshold: number | null;
}

@Injectable()
export class ServerOperationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ServerOperationsService.name);
  private lastManualDispatchAt = 0;
  private sampleTimer?: NodeJS.Timeout;
  private initialSampleTimer?: NodeJS.Timeout;
  private sampling = false;
  private lastPruneAt = 0;
  private lastSamplingErrorAt = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly requestMetrics: ApiRequestMetrics,
  ) {}

  onModuleInit() {
    this.initialSampleTimer = setTimeout(() => void this.sampleMetrics(), 10_000);
    this.sampleTimer = setInterval(() => void this.sampleMetrics(), 60_000);
    this.initialSampleTimer.unref();
    this.sampleTimer.unref();
  }

  onModuleDestroy() {
    if (this.initialSampleTimer) clearTimeout(this.initialSampleTimer);
    if (this.sampleTimer) clearInterval(this.sampleTimer);
  }

  async getOverview() {
    const rootPath = process.platform === 'win32' ? process.cwd().split(/[\\/]/)[0] + '\\' : '/';
    const [filesystem, pm2, settings, memoryAvailable, database, activeTrackerCount] = await Promise.all([
      statfs(rootPath).catch(() => null),
      this.readPm2Processes(),
      this.getMonitoringSettings(),
      this.getMemoryAvailableBytes(),
      this.getDatabaseHealth(),
      this.getActiveTrackerCount(),
    ]);
    const memoryTotal = os.totalmem();
    const memoryFree = memoryAvailable;
    const diskTotal = filesystem ? Number(filesystem.blocks) * Number(filesystem.bsize) : null;
    const diskFree = filesystem ? Number(filesystem.bfree) * Number(filesystem.bsize) : null;

    return {
      checkedAt: new Date().toISOString(),
      host: {
        hostname: os.hostname(),
        platform: os.platform(),
        release: os.release(),
        architecture: os.arch(),
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(os.uptime()),
        cpuCores: os.cpus().length,
        loadAverage: os.loadavg(),
      },
      memory: {
        totalBytes: memoryTotal,
        availableBytes: memoryFree,
        usedPercent: memoryTotal ? Math.round((1 - memoryFree / memoryTotal) * 100) : null,
      },
      disk: {
        totalBytes: diskTotal,
        freeBytes: diskFree,
        usedPercent: diskTotal && diskFree !== null ? Math.round((1 - diskFree / diskTotal) * 100) : null,
      },
      apiProcess: {
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryBytes: process.memoryUsage().rss,
      },
      services: pm2,
      database,
      activeTrackerCount,
      backup: await this.getBackupHealth(settings.backupMaxAgeHours),
      manualDeployConfigured: Boolean(this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim()),
    };
  }

  private async getDatabaseHealth(): Promise<{ activeConnections: number; maxConnections: number; longestActiveQuerySeconds: number | null } | null> {
    try {
      const [row] = await this.dataSource.query(`
        SELECT count(*) FILTER (WHERE backend_type = 'client backend')::int AS active_connections,
          current_setting('max_connections')::int AS max_connections,
          COALESCE(MAX(EXTRACT(EPOCH FROM (now() - query_start))) FILTER (
            WHERE state = 'active' AND pid <> pg_backend_pid() AND query_start IS NOT NULL
          ), 0)::int AS longest_active_query_seconds
        FROM pg_stat_activity
      `) as Array<Record<string, number | string>>;
      return {
        activeConnections: Number(row['active_connections']),
        maxConnections: Number(row['max_connections']),
        longestActiveQuerySeconds: Number(row['longest_active_query_seconds']),
      };
    } catch { return null; }
  }

  private async getActiveTrackerCount(): Promise<number | null> {
    try {
      const [row] = await this.dataSource.query(`
        SELECT count(*)::int AS count FROM devices
        WHERE inventory_status = 'assigned' AND vehicle_id IS NOT NULL
          AND last_seen_at >= now() - interval '5 minutes'
      `) as Array<{ count: number | string }>;
      return Number(row['count']);
    } catch { return null; }
  }

  async getMonitoringSettings(): Promise<MonitorSettings> {
    const [row] = await this.dataSource.query(`
      SELECT memory_threshold_percent, disk_threshold_percent, load_threshold_percent,
        api_error_threshold_percent, api_p95_threshold_ms, gateway_lag_threshold_seconds,
        backup_max_age_hours, db_connection_threshold_percent, db_slow_query_threshold_seconds
      FROM server_monitor_settings WHERE id = 1
    `) as Array<Record<string, number>>;
    if (!row) throw new ServiceUnavailableException('Server monitoring migration is not applied');
    return {
      memoryThresholdPercent: Number(row['memory_threshold_percent']),
      diskThresholdPercent: Number(row['disk_threshold_percent']),
      loadThresholdPercent: Number(row['load_threshold_percent']),
      apiErrorThresholdPercent: Number(row['api_error_threshold_percent']),
      apiP95ThresholdMs: Number(row['api_p95_threshold_ms']),
      gatewayLagThresholdSeconds: Number(row['gateway_lag_threshold_seconds']),
      backupMaxAgeHours: Number(row['backup_max_age_hours']),
      dbConnectionThresholdPercent: Number(row['db_connection_threshold_percent']),
      dbSlowQueryThresholdSeconds: Number(row['db_slow_query_threshold_seconds']),
    };
  }

  async updateMonitoringSettings(settings: ServerMonitorSettingsDto) {
    await this.dataSource.query(`
      UPDATE server_monitor_settings SET memory_threshold_percent = $1, disk_threshold_percent = $2,
        load_threshold_percent = $3, api_error_threshold_percent = $4, api_p95_threshold_ms = $5,
        gateway_lag_threshold_seconds = $6, backup_max_age_hours = $7,
        db_connection_threshold_percent = $8, db_slow_query_threshold_seconds = $9, updated_at = now()
      WHERE id = 1
    `, [settings.memoryThresholdPercent, settings.diskThresholdPercent, settings.loadThresholdPercent,
      settings.apiErrorThresholdPercent, settings.apiP95ThresholdMs, settings.gatewayLagThresholdSeconds,
      settings.backupMaxAgeHours, settings.dbConnectionThresholdPercent, settings.dbSlowQueryThresholdSeconds]);
    return this.getMonitoringSettings();
  }

  async getMetricHistory(range: string) {
    const window = range === '7d' ? '7 days' : '24 hours';
    const bucket = range === '7d' ? '10 minutes' : '1 minute';
    const rows = await this.dataSource.query(`
      SELECT date_bin($1::interval, sampled_at, TIMESTAMPTZ '2000-01-01') AS sampled_at,
        MAX(cpu_cores)::int AS cpu_cores,
        AVG(load_1m)::float AS load_1m, AVG(load_5m)::float AS load_5m, AVG(load_15m)::float AS load_15m,
        AVG(memory_used_percent)::int AS memory_used_percent, AVG(disk_used_percent)::int AS disk_used_percent,
        SUM(api_request_count)::int AS api_request_count, SUM(api_5xx_count)::int AS api_5xx_count,
        MAX(api_p95_ms)::int AS api_p95_ms, AVG(gateway_ingest_count)::int AS gateway_ingest_count,
        AVG(gateway_ingest_failures)::int AS gateway_ingest_failures,
        MAX(gateway_max_packet_lag_seconds)::int AS gateway_max_packet_lag_seconds,
        (array_agg(api_status ORDER BY sampled_at DESC))[1] AS api_status,
        (array_agg(gateway_status ORDER BY sampled_at DESC))[1] AS gateway_status,
        (array_agg(backup_status ORDER BY sampled_at DESC))[1] AS backup_status,
        MAX(backup_last_file_at) AS backup_last_file_at, MAX(backup_size_bytes)::bigint AS backup_size_bytes,
        AVG(db_active_connections)::int AS db_active_connections, MAX(db_max_connections)::int AS db_max_connections,
        MAX(db_longest_active_query_seconds)::int AS db_longest_active_query_seconds,
        AVG(active_tracker_count)::int AS active_tracker_count
      FROM server_metric_samples
      WHERE sampled_at >= now() - $2::interval
      GROUP BY 1 ORDER BY 1 ASC
    `, [bucket, window]);
    return { range: range === '7d' ? '7d' : '24h', samples: rows };
  }

  async getMonitorAlerts() {
    return this.dataSource.query(`
      SELECT id, alert_key AS key, severity, message, current_value AS value,
        threshold_value AS threshold, status, first_seen_at, last_seen_at, resolved_at
      FROM server_monitor_alerts
      WHERE status = 'active' OR last_seen_at >= now() - interval '7 days'
      ORDER BY (status = 'active') DESC, last_seen_at DESC
      LIMIT 100
    `);
  }

  private async getBackupHealth(maxAgeHours: number): Promise<BackupHealth> {
    const configuredPath = this.config.get<string>('SERVER_BACKUP_DIR')?.trim();
    if (!configuredPath) return { status: 'not_configured', lastFileAt: null, sizeBytes: null, ageHours: null };
    try {
      const directory = path.resolve(configuredPath);
      const files = await readdir(directory, { withFileTypes: true });
      let latest: { modifiedAt: Date; size: number } | null = null;
      for (const file of files) {
        if (!file.isFile() || !/^yotrack-db-[\w.-]+\.sql\.gz$/.test(file.name)) continue;
        const fullPath = path.join(directory, file.name);
        const info = await lstat(fullPath);
        if (!info.isFile() || info.size <= 0) continue;
        if (!latest || info.mtimeMs > latest.modifiedAt.getTime()) latest = { modifiedAt: info.mtime, size: info.size };
      }
      if (!latest) return { status: 'missing', lastFileAt: null, sizeBytes: null, ageHours: null };
      const ageHours = Math.max(0, (Date.now() - latest.modifiedAt.getTime()) / 3_600_000);
      return { status: ageHours <= maxAgeHours ? 'fresh' : 'stale', lastFileAt: latest.modifiedAt.toISOString(), sizeBytes: latest.size, ageHours: Math.round(ageHours * 10) / 10 };
    } catch {
      return { status: 'unavailable', lastFileAt: null, sizeBytes: null, ageHours: null };
    }
  }

  private async getMemoryAvailableBytes(): Promise<number> {
    if (process.platform === 'linux') {
      try {
        const contents = await readFile('/proc/meminfo', 'utf8');
        const match = contents.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
        if (match) return Number(match[1]) * 1024;
      } catch { /* Fall back to the runtime's available-memory value. */ }
    }
    return os.freemem();
  }

  private async sampleMetrics(): Promise<void> {
    if (this.sampling || !this.dataSource.isInitialized) return;
    this.sampling = true;
    let drainedRequestMetrics: ReturnType<ApiRequestMetrics['drainSnapshot']> | null = null;
    try {
      const [overview, settings] = await Promise.all([this.getOverview(), this.getMonitoringSettings()]);
      const requestMetrics = this.requestMetrics.drainSnapshot();
      drainedRequestMetrics = requestMetrics;
      const sampledAt = new Date(Math.floor(Date.now() / 60_000) * 60_000);
      const apiErrorRate = requestMetrics.requestCount
        ? (requestMetrics.errorCount / requestMetrics.requestCount) * 100 : null;
      const alertInputs: ActiveMonitorAlert[] = [];
      const addIfHigh = (key: string, value: number | null, threshold: number, message: string, severity: ActiveMonitorAlert['severity'] = 'warning') => {
        if (value != null && value >= threshold) alertInputs.push({ key, severity, message, value, threshold });
      };
      addIfHigh('memory', overview.memory.usedPercent, settings.memoryThresholdPercent, `Host memory usage is ${overview.memory.usedPercent}%`);
      addIfHigh('root-disk', overview.disk.usedPercent, settings.diskThresholdPercent, `Root disk usage is ${overview.disk.usedPercent}%`);
      const loadPercent = overview.host.cpuCores > 0 ? overview.host.loadAverage[0]! / overview.host.cpuCores * 100 : null;
      addIfHigh('load', loadPercent, settings.loadThresholdPercent, `One-minute server load is ${overview.host.loadAverage[0]?.toFixed(2)} across ${overview.host.cpuCores} CPU cores`, loadPercent != null && loadPercent >= 150 ? 'critical' : 'warning');
      if (requestMetrics.requestCount >= 10) {
        addIfHigh('api-error-rate', apiErrorRate, settings.apiErrorThresholdPercent, `API 5xx error rate is ${apiErrorRate?.toFixed(1)}%`);
        addIfHigh('api-p95', requestMetrics.p95Ms, settings.apiP95ThresholdMs, `API p95 response time is ${requestMetrics.p95Ms} ms`);
      }
      addIfHigh('gateway-packet-lag', requestMetrics.gatewayMaxPacketLagSeconds, settings.gatewayLagThresholdSeconds, `Gateway received a tracker packet ${requestMetrics.gatewayMaxPacketLagSeconds}s after its tracker timestamp`);
      const dbConnectionPercent = overview.database?.maxConnections
        ? overview.database.activeConnections / overview.database.maxConnections * 100 : null;
      addIfHigh('db-connections', dbConnectionPercent, settings.dbConnectionThresholdPercent,
        `Database connections are at ${dbConnectionPercent?.toFixed(0)}% of the configured limit`);
      addIfHigh('db-slow-query', overview.database?.longestActiveQuerySeconds ?? null,
        settings.dbSlowQueryThresholdSeconds,
        `A database query has been active for ${overview.database?.longestActiveQuerySeconds}s`);
      if (overview.backup.status === 'stale' || overview.backup.status === 'missing' || overview.backup.status === 'unavailable') {
        alertInputs.push({ key: 'database-backup', severity: overview.backup.status === 'missing' ? 'critical' : 'warning', message: `Database backup check is ${overview.backup.status}`, value: overview.backup.ageHours, threshold: settings.backupMaxAgeHours });
      }
      if (overview.services.available) {
        for (const service of overview.services.services) {
          if (service.status !== 'online') alertInputs.push({ key: `pm2-${service.name}`, severity: 'critical', message: `${service.name} process is ${service.status}`, value: null, threshold: null });
        }
      }

      const activeKeys = alertInputs.map(alert => alert.key);
      const shouldPrune = Date.now() - this.lastPruneAt >= 24 * 60 * 60_000;
      await this.dataSource.transaction(async manager => {
        await manager.query(`
        INSERT INTO server_metric_samples (
          sampled_at, cpu_cores, load_1m, load_5m, load_15m, memory_used_percent, disk_used_percent,
          api_request_count, api_5xx_count, api_p95_ms, gateway_ingest_count, gateway_ingest_failures,
          gateway_max_packet_lag_seconds, api_status, gateway_status, backup_status, backup_last_file_at, backup_size_bytes,
          db_active_connections, db_max_connections, db_longest_active_query_seconds, active_tracker_count
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
        ON CONFLICT (sampled_at) DO UPDATE SET
          cpu_cores = EXCLUDED.cpu_cores, load_1m = EXCLUDED.load_1m, load_5m = EXCLUDED.load_5m,
          load_15m = EXCLUDED.load_15m, memory_used_percent = EXCLUDED.memory_used_percent,
          disk_used_percent = EXCLUDED.disk_used_percent, api_request_count = EXCLUDED.api_request_count,
          api_5xx_count = EXCLUDED.api_5xx_count, api_p95_ms = EXCLUDED.api_p95_ms,
          gateway_ingest_count = EXCLUDED.gateway_ingest_count, gateway_ingest_failures = EXCLUDED.gateway_ingest_failures,
          gateway_max_packet_lag_seconds = EXCLUDED.gateway_max_packet_lag_seconds,
          api_status = EXCLUDED.api_status, gateway_status = EXCLUDED.gateway_status,
          backup_status = EXCLUDED.backup_status, backup_last_file_at = EXCLUDED.backup_last_file_at,
          backup_size_bytes = EXCLUDED.backup_size_bytes,
          db_active_connections = EXCLUDED.db_active_connections, db_max_connections = EXCLUDED.db_max_connections,
          db_longest_active_query_seconds = EXCLUDED.db_longest_active_query_seconds,
          active_tracker_count = EXCLUDED.active_tracker_count
      `, [sampledAt, overview.host.cpuCores, overview.host.loadAverage[0] ?? 0, overview.host.loadAverage[1] ?? 0,
        overview.host.loadAverage[2] ?? 0, overview.memory.usedPercent, overview.disk.usedPercent,
        requestMetrics.requestCount, requestMetrics.errorCount, requestMetrics.p95Ms,
        requestMetrics.gatewayIngestCount, requestMetrics.gatewayIngestFailures,
        requestMetrics.gatewayMaxPacketLagSeconds,
        overview.apiProcess.pid > 0 ? 'online' : 'offline',
        overview.services.services.find(service => service.name === 'trackvee-gateway')?.status ?? 'unknown',
        overview.backup.status, overview.backup.lastFileAt, overview.backup.sizeBytes,
        overview.database?.activeConnections ?? null, overview.database?.maxConnections ?? null,
        overview.database?.longestActiveQuerySeconds ?? null, overview.activeTrackerCount ?? null]);
        for (const alert of alertInputs) {
          await manager.query(`
          INSERT INTO server_monitor_alerts (alert_key, severity, message, current_value, threshold_value, status, first_seen_at, last_seen_at, resolved_at)
          VALUES ($1,$2,$3,$4,$5,'active',now(),now(),NULL)
          ON CONFLICT (alert_key) DO UPDATE SET severity = EXCLUDED.severity, message = EXCLUDED.message,
            current_value = EXCLUDED.current_value, threshold_value = EXCLUDED.threshold_value,
            first_seen_at = CASE WHEN server_monitor_alerts.status = 'resolved' THEN now() ELSE server_monitor_alerts.first_seen_at END,
            status = 'active', last_seen_at = now(), resolved_at = NULL
          `, [alert.key, alert.severity, alert.message, alert.value, alert.threshold]);
        }
        await manager.query(`UPDATE server_monitor_alerts SET status = 'resolved', resolved_at = now() WHERE status = 'active' AND NOT (alert_key = ANY($1::text[]))`, [activeKeys]);
        if (shouldPrune) {
          await manager.query(`DELETE FROM server_metric_samples WHERE sampled_at < now() - interval '30 days'`);
          await manager.query(`DELETE FROM server_monitor_alerts WHERE status = 'resolved' AND resolved_at < now() - interval '90 days'`);
        }
      });
      this.requestMetrics.resetSnapshot();
      drainedRequestMetrics = null;
      if (shouldPrune) this.lastPruneAt = Date.now();
    } catch (error) {
      if (drainedRequestMetrics) this.requestMetrics.restoreSnapshot(drainedRequestMetrics);
      if (Date.now() - this.lastSamplingErrorAt >= 5 * 60_000) {
        this.logger.warn(`Monitoring sample was skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
        this.lastSamplingErrorAt = Date.now();
      }
    } finally {
      this.sampling = false;
    }
  }

  async getDeployments() {
    const token = this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim();
    if (!token) return { configured: false, available: false, runs: [] };

    try {
      const response = await fetch(
        `https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/${DEPLOY_WORKFLOW}/runs?branch=main&per_page=8`,
        { headers: this.githubHeaders(token), signal: AbortSignal.timeout(8000) },
      );
      if (!response.ok) return { configured: true, available: false, runs: [] };
      const payload = await response.json() as { workflow_runs?: Array<Record<string, unknown>> };
      const runs = (payload.workflow_runs ?? []).map(run => ({
        id: Number(run.id),
        runNumber: Number(run.run_number),
        title: typeof run.display_title === 'string' ? run.display_title : 'API deployment',
        status: typeof run.status === 'string' ? run.status : 'unknown',
        conclusion: typeof run.conclusion === 'string' ? run.conclusion : null,
        commit: typeof run.head_sha === 'string' ? run.head_sha.slice(0, 8) : '',
        branch: typeof run.head_branch === 'string' ? run.head_branch : '',
        createdAt: typeof run.created_at === 'string' ? run.created_at : null,
        url: typeof run.html_url === 'string' ? run.html_url : null,
      }));
      return { configured: true, available: true, runs };
    } catch {
      return { configured: true, available: false, runs: [] };
    }
  }

  async dispatchApiDeploy() {
    const token = this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim();
    if (!token) throw new ServiceUnavailableException('Manual API deployment is not configured on the server');
    if (Date.now() - this.lastManualDispatchAt < 30_000) {
      throw new HttpException('A deployment was requested recently. Check deployment history before trying again.', HttpStatus.TOO_MANY_REQUESTS);
    }

    let response: Response;
    try {
      response = await fetch(
        `https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/${DEPLOY_WORKFLOW}/dispatches`,
        {
          method: 'POST',
          headers: { ...this.githubHeaders(token), 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: 'main' }),
          signal: AbortSignal.timeout(10000),
        },
      );
    } catch {
      throw new ServiceUnavailableException('GitHub Actions could not be reached. No deployment was confirmed.');
    }
    if (response.status !== 204) {
      throw new BadGatewayException('GitHub did not accept the API deployment request');
    }
    this.lastManualDispatchAt = Date.now();
    return { accepted: true, workflow: DEPLOY_WORKFLOW, ref: 'main' };
  }

  private githubHeaders(token: string): Record<string, string> {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  private async readPm2Processes() {
    try {
      const { stdout } = await execFile('pm2', ['jlist'], { timeout: 4000, maxBuffer: 1024 * 1024 });
      const parsed = JSON.parse(stdout) as Pm2Process[];
      const services = parsed
        .filter(item => item.name === 'trackvee-api' || item.name === 'trackvee-gateway')
        .map(item => ({
          name: item.name,
          status: item.pm2_env?.status ?? 'unknown',
          restarts: item.pm2_env?.restart_time ?? 0,
          uptimeSince: item.pm2_env?.pm_uptime ? new Date(item.pm2_env.pm_uptime).toISOString() : null,
          memoryBytes: item.monit?.memory ?? 0,
          cpuPercent: item.monit?.cpu ?? 0,
        }));
      return { available: true, services };
    } catch {
      return { available: false, services: [] };
    }
  }
}
