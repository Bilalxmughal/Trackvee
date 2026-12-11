import { useCallback, useEffect, useState } from 'react';
import { PulseIcon as IconActivity, WarningIcon as IconAlertTriangle, CheckIcon as IconCheck, ClockIcon as IconClock, CpuIcon as IconCpu, DatabaseIcon as IconDatabase, ArrowSquareOutIcon as IconExternalLink, ArrowClockwiseIcon as IconRefresh, RocketLaunchIcon as IconRocket, HardDrivesIcon as IconServer, XIcon as IconX, BellRingingIcon as IconBellRinging, GaugeIcon as IconGauge, GearIcon as IconSettings, WifiHighIcon as IconWifi, UsersIcon as IconUsers } from '@phosphor-icons/react';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime } from '../utils/date';

interface ServiceInfo {
  name: string; status: string; restarts: number; uptimeSince: string | null;
  memoryBytes: number; cpuPercent: number;
}
interface Overview {
  checkedAt: string;
  host: { hostname: string; platform: string; release: string; architecture: string; nodeVersion: string; uptimeSeconds: number; cpuCores: number; loadAverage: number[] };
  memory: { totalBytes: number; availableBytes: number; usedPercent: number | null };
  disk: { totalBytes: number | null; freeBytes: number | null; usedPercent: number | null };
  apiProcess: { pid: number; uptimeSeconds: number; memoryBytes: number };
  services: { available: boolean; services: ServiceInfo[] };
  database: { activeConnections: number; maxConnections: number; longestActiveQuerySeconds: number | null } | null;
  activeTrackerCount: number | null;
  backup: { status: 'not_configured' | 'missing' | 'stale' | 'fresh' | 'unavailable'; lastFileAt: string | null; sizeBytes: number | null; ageHours: number | null };
  manualDeployConfigured: boolean;
}
interface DeployRun {
  id: number; runNumber: number; title: string; status: string; conclusion: string | null;
  commit: string; branch: string; createdAt: string | null; url: string | null;
}
interface Deployments { configured: boolean; available: boolean; runs: DeployRun[]; }
interface MetricSample {
  sampled_at: string; cpu_cores: number; load_1m: number; load_5m: number; load_15m: number;
  memory_used_percent: number | null; disk_used_percent: number | null; api_request_count: number;
  api_5xx_count: number; api_p95_ms: number | null; gateway_ingest_count: number;
  gateway_ingest_failures: number; gateway_max_packet_lag_seconds: number | null;
  api_status: string; gateway_status: string; backup_status: string;
  backup_last_file_at: string | null; backup_size_bytes: number | string | null;
  db_active_connections: number | null; db_max_connections: number | null;
  db_longest_active_query_seconds: number | null; active_tracker_count: number | null;
}
interface MonitorSettings {
  memoryThresholdPercent: number; diskThresholdPercent: number; loadThresholdPercent: number;
  apiErrorThresholdPercent: number; apiP95ThresholdMs: number; gatewayLagThresholdSeconds: number; backupMaxAgeHours: number;
  dbConnectionThresholdPercent: number; dbSlowQueryThresholdSeconds: number;
}
interface MonitorAlert {
  id: string; key: string; severity: 'warning' | 'critical'; message: string; value: number | null;
  threshold: number | null; status: 'active' | 'resolved'; first_seen_at: string; last_seen_at: string; resolved_at: string | null;
}

const cardStyle: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 18, boxShadow: '0 1px 2px rgba(15,23,42,0.03)' };
const labelStyle: React.CSSProperties = { fontSize: 11, color: 'var(--text2)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em' };

function bytes(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'Unavailable';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let amount = value; let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit++; }
  return `${amount.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function duration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days ? `${days}d` : '', hours || days ? `${hours}h` : '', `${minutes}m`].filter(Boolean).join(' ');
}

function runState(run: DeployRun): { label: string; color: string; icon: typeof IconCheck } {
  if (run.status !== 'completed') return { label: run.status === 'in_progress' ? 'Running' : run.status, color: '#2563eb', icon: IconActivity };
  if (run.conclusion === 'success') return { label: 'Succeeded', color: '#16a34a', icon: IconCheck };
  return { label: run.conclusion ?? 'Failed', color: '#dc2626', icon: IconX };
}

export default function ServerPage() {
  const { dark } = useTheme();
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = user?.role ?? 'viewer';
  const canDeploy = can(role, 'server-operations', 'execute');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [metricSamples, setMetricSamples] = useState<MetricSample[]>([]);
  const [metricRange, setMetricRange] = useState<'24h' | '7d'>('24h');
  const [chartMetric, setChartMetric] = useState<'load' | 'memory' | 'disk' | 'api-latency' | 'gateway-ingest' | 'packet-lag' | 'db-connections' | 'active-trackers'>('load');
  const [monitorSettings, setMonitorSettings] = useState<MonitorSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<MonitorSettings | null>(null);
  const [monitorAlerts, setMonitorAlerts] = useState<MonitorAlert[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [deployments, setDeployments] = useState<Deployments>({ configured: false, available: false, runs: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeploy, setConfirmDeploy] = useState(false);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [status, runs, metrics, settings, alerts] = await Promise.all([
        api.get<Overview>('/server-operations/overview'),
        api.get<Deployments>('/server-operations/deployments'),
        api.get<{ samples: MetricSample[] }>(`/server-operations/metrics?range=${metricRange}`),
        api.get<MonitorSettings>('/server-operations/monitoring-settings'),
        api.get<MonitorAlert[]>('/server-operations/alerts'),
      ]);
      setOverview(status.data);
      setDeployments(runs.data);
      setMetricSamples(metrics.data.samples ?? []);
      setMonitorSettings(settings.data);
      setMonitorAlerts(alerts.data ?? []);
      setError('');
    } catch {
      setError('Server information could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [metricRange]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load, metricRange]);

  const requestDeploy = async () => {
    setDeploying(true);
    try {
      await api.post('/server-operations/deploy-api');
      toast('API deployment queued. Follow its status in Deployment history.', 'success');
      setConfirmDeploy(false);
      await load(true);
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast(typeof message === 'string' ? message : 'The API deployment could not be started.', 'error');
    } finally {
      setDeploying(false);
    }
  };

  const surface = dark ? '#171717' : '#fff';
  const border = dark ? '#303030' : '#e5e7eb';
  const muted = dark ? '#a3a3a3' : '#6b7280';
  const services = overview?.services.services ?? [];
  const latestSample = metricSamples[metricSamples.length - 1];
  const activeAlerts = monitorAlerts.filter(alert => alert.status === 'active');

  const saveMonitoringSettings = async () => {
    if (!settingsDraft || !canDeploy || savingSettings) return;
    setSavingSettings(true);
    try {
      const { data } = await api.patch<MonitorSettings>('/server-operations/monitoring-settings', settingsDraft);
      setMonitorSettings(data);
      setSettingsDraft(data);
      setSettingsOpen(false);
      toast('Monitoring thresholds saved.', 'success');
      await load(true);
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast(typeof message === 'string' ? message : 'Monitoring thresholds could not be saved.', 'error');
    } finally { setSavingSettings(false); }
  };

  return (
    <div style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <PageHeader
        title="Hetzner VM"
        action={<div style={{ display: 'flex', gap: 8 }}>
          {canDeploy && <button onClick={() => { setSettingsDraft(monitorSettings); setSettingsOpen(true); }} disabled={!monitorSettings} style={{ height: 34, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 7, border: `1px solid ${border}`, borderRadius: 7, background: surface, color: 'var(--text)', cursor: monitorSettings ? 'pointer' : 'not-allowed', fontSize: 12 }}><IconSettings size={15} />Thresholds</button>}
          <button onClick={() => void load(true)} disabled={refreshing} style={{ height: 34, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 7, border: `1px solid ${border}`, borderRadius: 7, background: surface, color: 'var(--text)', cursor: refreshing ? 'default' : 'pointer', fontSize: 12 }}><IconRefresh size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : undefined }} />Refresh</button>
        </div>}
      />

      <div style={{ padding: '0 24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <div role="alert" style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 9, color: '#dc2626', fontSize: 13 }}><IconAlertTriangle size={17} />{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          <Metric icon={IconClock} label="Server uptime" value={overview ? duration(overview.host.uptimeSeconds) : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${overview.host.hostname} · ${overview.host.platform} ${overview.host.release}` : 'Hetzner VM'} />
          <Metric icon={IconCpu} label="Memory" value={overview ? `${overview.memory.usedPercent ?? '—'}% used` : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${bytes(overview.memory.totalBytes)} total · ${bytes(overview.memory.availableBytes)} available` : 'Host memory'} progress={overview?.memory.usedPercent} />
          <Metric icon={IconDatabase} label="Root disk" value={overview ? `${overview.disk.usedPercent ?? '—'}% used` : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${bytes(overview.disk.totalBytes)} total · ${bytes(overview.disk.freeBytes)} free` : 'Filesystem capacity'} progress={overview?.disk.usedPercent} />
          <Metric icon={IconActivity} label="Load average" value={overview ? (overview.host.loadAverage.map(value => value.toFixed(2)).join(' / ') || '—') : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${overview.host.cpuCores} CPU cores · ${overview.host.architecture}` : '1m / 5m / 15m'} progress={overview && overview.host.cpuCores > 0 ? (overview.host.loadAverage[0] / overview.host.cpuCores) * 100 : undefined} />
        </div>

        <div className="server-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(290px, .8fr)', gap: 14, alignItems: 'stretch' }}>
        <section style={{ ...cardStyle, height: '100%', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div><div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Services</div><div style={{ fontSize: 11, color: muted, marginTop: 3 }}>PM2 processes running on Hetzner</div></div>
            <span style={{ fontSize: 11, color: overview?.services.available ? '#16a34a' : '#d97706', display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: overview?.services.available ? '#16a34a' : '#d97706' }} />{overview?.services.available ? 'PM2 connected' : loading ? 'Checking…' : 'PM2 unavailable'}</span>
          </div>
          {services.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {services.map(service => {
              const online = service.status === 'online';
              return <div key={service.name} style={{ minHeight: 112, boxSizing: 'border-box', border: `1px solid ${border}`, borderRadius: 9, padding: 16, background: dark ? '#1e1e1e' : '#fafafa' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text)', fontSize: 12, fontWeight: 700 }}><IconServer size={16} />{service.name}</span><StatusPill label={service.status} color={online ? '#16a34a' : '#dc2626'} /></div>
                <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 10, rowGap: 12, fontSize: 11, color: muted }}><span>CPU <b style={{ color: 'var(--text)' }}>{service.cpuPercent}%</b></span><span>RAM <b style={{ color: 'var(--text)' }}>{bytes(service.memoryBytes)}</b></span><span>Restarts <b style={{ color: 'var(--text)' }}>{service.restarts}</b></span><span>Started <b style={{ color: 'var(--text)' }}>{service.uptimeSince ? fmtDateTime(service.uptimeSince) : '—'}</b></span></div>
              </div>;
            })}
          </div> : <EmptyState text={loading ? 'Reading PM2 status…' : 'PM2 process information is unavailable from this API process.'} />}
          {overview && <div style={{ marginTop: 12, fontSize: 11, color: muted }}>API process PID {overview.apiProcess.pid} · running {duration(overview.apiProcess.uptimeSeconds)} · {bytes(overview.apiProcess.memoryBytes)} RSS · Node {overview.host.nodeVersion}</div>}
        </section>
        <section style={{ ...cardStyle, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--text)', fontSize: 14, fontWeight: 700 }}><span style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', borderRadius: 8, background: dark ? '#3b2020' : '#fef2f2' }}><IconRocket size={17} color="#dc2626" /></span>Approved actions</div>
          <p style={{ margin: '10px 0 12px', color: muted, fontSize: 12, lineHeight: 1.55 }}>Run an approved API deployment through GitHub Actions. Pushes to <code>main</code> will continue to deploy automatically.</p>
          <button onClick={() => setConfirmDeploy(true)} disabled={!canDeploy || !deployments.configured || deploying} style={{ width: '100%', minHeight: 39, border: 0, borderRadius: 8, padding: '9px 12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: !canDeploy || !deployments.configured ? (dark ? '#3b2020' : '#fee2e2') : '#dc2626', color: !canDeploy || !deployments.configured ? '#b91c1c' : '#fff', cursor: !canDeploy || !deployments.configured || deploying ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 700 }}><IconRocket size={16} />Deploy API + run pending migrations</button>
          {!canDeploy && <div style={{ marginTop: 8, fontSize: 11, color: muted }}>Your Server permission does not include Execute.</div>}
          {canDeploy && overview && !overview.manualDeployConfigured && <div style={{ marginTop: 9, fontSize: 11, color: '#b45309', lineHeight: 1.45 }}>Manual deploy needs a repository-scoped GitHub Actions token in the server environment. Automatic push deployments remain enabled.</div>}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 'auto', padding: 10, borderRadius: 8, background: dark ? '#202020' : '#f8fafc', color: muted, fontSize: 11, lineHeight: 1.5 }}><IconAlertTriangle size={15} style={{ flexShrink: 0, color: '#d97706', marginTop: 1 }} />Deployment runs build, regression checks, pending database migrations, API restart and health check through the current workflow.</div>
          {overview?.checkedAt && <div style={{ marginTop: 10, fontSize: 10, color: muted }}>Last status refresh: {fmtDateTime(overview.checkedAt)}</div>}
        </section>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          <Metric icon={IconGauge} label="API p95 response" value={latestSample?.api_p95_ms == null ? '—' : `${latestSample.api_p95_ms} ms`} note={`${latestSample?.api_request_count ?? 0} requests in latest bucket`} progress={latestSample?.api_p95_ms != null && monitorSettings ? latestSample.api_p95_ms / monitorSettings.apiP95ThresholdMs * 100 : undefined} />
          <Metric icon={IconAlertTriangle} label="API 5xx rate" value={latestSample?.api_request_count ? `${(latestSample.api_5xx_count / latestSample.api_request_count * 100).toFixed(1)}%` : '—'} note={`${latestSample?.api_5xx_count ?? 0} server errors · sampled interval`} progress={latestSample?.api_request_count && monitorSettings ? latestSample.api_5xx_count / latestSample.api_request_count * 100 / monitorSettings.apiErrorThresholdPercent : undefined} />
          <Metric icon={IconServer} label="Gateway packets / minute" value={latestSample ? String(latestSample.gateway_ingest_count) : '—'} note={`${latestSample?.gateway_ingest_failures ?? 0} failed ingests · average for latest bucket`} />
          <Metric icon={IconWifi} label="Tracker packet lag" value={latestSample?.gateway_max_packet_lag_seconds == null ? '—' : `${latestSample.gateway_max_packet_lag_seconds}s`} note="Slowest tracker-to-server packet in last sample" progress={latestSample?.gateway_max_packet_lag_seconds != null && monitorSettings ? latestSample.gateway_max_packet_lag_seconds / monitorSettings.gatewayLagThresholdSeconds * 100 : undefined} />
          <Metric icon={IconDatabase} label="Database backup" value={overview?.backup.status.replace('_', ' ') ?? 'Checking…'} note={overview?.backup.status === 'not_configured' ? 'Set SERVER_BACKUP_DIR to monitor backup files' : overview?.backup.lastFileAt ? `Latest file ${fmtDateTime(overview.backup.lastFileAt)} · ${bytes(Number(overview.backup.sizeBytes))}` : 'Looking for a recent non-empty backup file'} />
          <Metric icon={IconDatabase} label="DB connections" value={overview?.database ? `${overview.database.activeConnections} / ${overview.database.maxConnections}` : 'Unavailable'} note={overview?.database ? `Longest active query ${overview.database.longestActiveQuerySeconds ?? 0}s` : 'PostgreSQL connection pressure'} progress={overview?.database ? overview.database.activeConnections / overview.database.maxConnections * 100 : undefined} />
          <Metric icon={IconUsers} label="Active trackers" value={latestSample?.active_tracker_count == null ? '—' : String(latestSample.active_tracker_count)} note="Assigned devices seen in the last 5 minutes" />
        </div>

        <section style={{ ...cardStyle, width: '100%', minWidth: 0, boxSizing: 'border-box', alignSelf: 'stretch' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
            <div><div style={{ color: 'var(--text)', fontSize: 14, fontWeight: 700 }}>Server performance history</div><div style={{ marginTop: 3, color: 'var(--text2)', fontSize: 11 }}>Background samples · retained for 30 days</div></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <select aria-label="Chart metric" value={chartMetric} onChange={event => setChartMetric(event.target.value as typeof chartMetric)} style={{ height: 31, border: `1px solid ${border}`, borderRadius: 6, padding: '0 8px', background: surface, color: 'var(--text)', fontSize: 11 }}>
                <option value="load">System load</option><option value="memory">Memory usage</option><option value="disk">Root disk usage</option><option value="api-latency">API p95 latency</option><option value="gateway-ingest">Gateway packets / minute</option><option value="packet-lag">Tracker packet lag</option><option value="db-connections">DB connections</option><option value="active-trackers">Active trackers</option>
              </select>
              {(['24h', '7d'] as const).map(range => <button key={range} type="button" onClick={() => setMetricRange(range)} style={{ height: 31, minWidth: 42, border: `1px solid ${range === metricRange ? '#dc2626' : border}`, borderRadius: 6, padding: '0 8px', background: range === metricRange ? (dark ? '#3b2020' : '#fef2f2') : surface, color: range === metricRange ? '#dc2626' : 'var(--text2)', fontSize: 11, cursor: 'pointer' }}>{range}</button>)}
            </div>
          </div>
          <LoadTrendChart samples={metricSamples} metric={chartMetric} range={metricRange} dark={dark} threshold={chartMetric === 'load' ? overview && monitorSettings ? overview.host.cpuCores * monitorSettings.loadThresholdPercent / 100 : undefined : chartMetric === 'memory' ? monitorSettings?.memoryThresholdPercent : chartMetric === 'disk' ? monitorSettings?.diskThresholdPercent : chartMetric === 'api-latency' ? monitorSettings?.apiP95ThresholdMs : chartMetric === 'packet-lag' ? monitorSettings?.gatewayLagThresholdSeconds : chartMetric === 'db-connections' ? monitorSettings?.dbConnectionThresholdPercent : undefined} />
        </section>

        <section style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}><div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text)', fontSize: 14, fontWeight: 700 }}><IconBellRinging size={16} color={activeAlerts.length ? '#dc2626' : '#16a34a'} />Monitoring alerts</div><span style={{ color: activeAlerts.length ? '#dc2626' : '#16a34a', fontSize: 11, fontWeight: 700 }}>{activeAlerts.length} active</span></div>
          {activeAlerts.length ? <div style={{ display: 'grid', gap: 7 }}>{activeAlerts.map(alert => <div key={alert.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 11px', borderRadius: 7, border: `1px solid ${alert.severity === 'critical' ? '#fecaca' : '#fde68a'}`, background: dark ? '#241d1d' : alert.severity === 'critical' ? '#fef2f2' : '#fffbeb', color: alert.severity === 'critical' ? '#dc2626' : '#b45309', fontSize: 11.5 }}><IconAlertTriangle size={15} />{alert.message}<span style={{ marginLeft: 'auto', flexShrink: 0, color: muted }}>{fmtDateTime(alert.last_seen_at)}</span></div>)}</div> : <div style={{ color: muted, fontSize: 12 }}>No active monitoring alerts.</div>}
          <div style={{ marginTop: 8, color: muted, fontSize: 10.5 }}>Alerts update with the server's one-minute monitor. An external uptime monitor is still needed to detect a fully unreachable VM.</div>
        </section>

        {monitorSettings && <Modal open={settingsOpen} title="Monitoring thresholds" onClose={() => !savingSettings && setSettingsOpen(false)} width={540}>
          <div style={{ color: 'var(--text2)', fontSize: 12, lineHeight: 1.5, marginBottom: 14 }}>An alert opens after a metric crosses its threshold in a server sample. API thresholds are evaluated only when at least 10 requests were seen in that sample.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 11 }}>
            {([
              ['memoryThresholdPercent', 'Memory used', '%', 50, 99],
              ['diskThresholdPercent', 'Root disk used', '%', 50, 99],
              ['loadThresholdPercent', 'Load vs CPU cores', '% of cores', 50, 300],
              ['apiErrorThresholdPercent', 'API 5xx error rate', '%', 1, 50],
              ['apiP95ThresholdMs', 'API p95 response', 'ms', 100, 60000],
              ['gatewayLagThresholdSeconds', 'Tracker packet lag', 'seconds', 10, 3600],
              ['backupMaxAgeHours', 'Backup max age', 'hours', 1, 720],
              ['dbConnectionThresholdPercent', 'DB connection pressure', '% of limit', 50, 99],
              ['dbSlowQueryThresholdSeconds', 'Longest active query', 'seconds', 1, 3600],
            ] as const).map(([key, label, unit, min, max]) => <label key={key} style={{ display: 'grid', gap: 5, color: 'var(--text2)', fontSize: 11, fontWeight: 600 }}>{label} · {unit}<input type="number" min={min} max={max} step={1} value={settingsDraft?.[key] ?? monitorSettings[key]} onChange={event => setSettingsDraft(current => current ? { ...current, [key]: Number(event.target.value) } : current)} style={{ width: '100%', height: 36, boxSizing: 'border-box', border: '1px solid var(--input-border)', borderRadius: 6, padding: '0 9px', background: 'var(--input-bg)', color: 'var(--input-color)', fontSize: 12 }} /></label>)}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}><button type="button" onClick={() => setSettingsOpen(false)} disabled={savingSettings} style={{ padding: '8px 13px', border: `1px solid ${border}`, borderRadius: 7, background: surface, color: 'var(--text)', cursor: 'pointer', fontSize: 12 }}>Cancel</button><button type="button" onClick={() => void saveMonitoringSettings()} disabled={savingSettings || !settingsDraft} style={{ padding: '8px 14px', border: 0, borderRadius: 7, background: '#dc2626', color: '#fff', cursor: savingSettings ? 'wait' : 'pointer', fontSize: 12, fontWeight: 700 }}>{savingSettings ? 'Saving…' : 'Save thresholds'}</button></div>
        </Modal>}

        <section style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '15px 18px', borderBottom: `1px solid ${border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><div><div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Deployment history</div><div style={{ fontSize: 11, color: muted, marginTop: 3 }}>Recent API workflow runs for main</div></div><span style={{ color: deployments.available ? '#16a34a' : '#d97706', fontSize: 11 }}>{deployments.available ? `${deployments.runs.length} recent runs` : deployments.configured ? 'GitHub history unavailable' : 'Token setup required'}</span></div>
          {!deployments.configured ? <EmptyState text="Add the GitHub Actions dispatch token to the server environment to enable deployment history and the manual deploy button." /> : !deployments.available ? <EmptyState text="GitHub deployment history could not be reached. Refresh to retry." /> : deployments.runs.length === 0 ? <EmptyState text="No API deployment runs were found for main." /> : <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr style={{ background: dark ? '#202020' : '#f9fafb', color: muted, textAlign: 'left' }}>{['Run', 'Status', 'Commit', 'Started', 'Workflow'].map(label => <th key={label} style={{ padding: '10px 14px', fontSize: 10, textTransform: 'uppercase', letterSpacing: '.05em', fontWeight: 700 }}>{label}</th>)}</tr></thead>
              <tbody>{deployments.runs.map(run => {
                const state = runState(run); const StateIcon = state.icon;
                return <tr key={run.id} style={{ borderTop: `1px solid ${border}` }}>
                  <td style={{ padding: '11px 14px', color: 'var(--text)', fontWeight: 600 }}>#{run.runNumber} · {run.title}</td>
                  <td style={{ padding: '11px 14px' }}><StatusPill label={state.label} color={state.color} icon={<StateIcon size={12} />} /></td>
                  <td style={{ padding: '11px 14px', color: muted, fontFamily: 'monospace' }}>{run.commit || '—'}</td>
                  <td style={{ padding: '11px 14px', color: muted, whiteSpace: 'nowrap' }}>{run.createdAt ? fmtDateTime(run.createdAt) : '—'}</td>
                  <td style={{ padding: '11px 14px' }}>{run.url ? <a href={run.url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#dc2626', textDecoration: 'none', fontWeight: 600 }}>View logs <IconExternalLink size={13} /></a> : '—'}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
        </section>
      </div>

      <Modal open={confirmDeploy} title="Deploy API from main?" onClose={() => !deploying && setConfirmDeploy(false)} width={440}>
        <div style={{ color: 'var(--text2)', fontSize: 13, lineHeight: 1.6 }}>This starts the existing production workflow. It builds the API, runs its regression checks, applies pending database migrations, restarts the API, and checks health. Automatic deployments on code push will continue to work.</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button onClick={() => setConfirmDeploy(false)} disabled={deploying} style={{ padding: '8px 14px', background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--input-border)', borderRadius: 7, cursor: 'pointer', fontSize: 12 }}>Cancel</button>
          <button onClick={() => void requestDeploy()} disabled={deploying} style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 7, background: '#dc2626', color: '#fff', border: 0, borderRadius: 7, cursor: deploying ? 'wait' : 'pointer', fontSize: 12, fontWeight: 700 }}><IconRocket size={14} />{deploying ? 'Starting…' : 'Start deployment'}</button>
        </div>
      </Modal>
      <style>{`@media(max-width: 900px){.server-grid{grid-template-columns:1fr!important}} @keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

function LoadTrendChart({ samples, metric, range, dark, threshold }: { samples: MetricSample[]; metric: 'load' | 'memory' | 'disk' | 'api-latency' | 'gateway-ingest' | 'packet-lag' | 'db-connections' | 'active-trackers'; range: '24h' | '7d'; dark: boolean; threshold?: number }) {
  const width = 1200; const height = 220; const left = 44; const right = 18; const top = 18; const bottom = 30;
  const plotWidth = width - left - right; const plotHeight = height - top - bottom;
  const title = ({ load: '1-minute system load', memory: 'Memory used', disk: 'Root disk used', 'api-latency': 'API p95 response time', 'gateway-ingest': 'Gateway packets per minute', 'packet-lag': 'Tracker packet lag', 'db-connections': 'Database connection usage', 'active-trackers': 'Active trackers' } as const)[metric];
  const unit = metric === 'memory' || metric === 'disk' || metric === 'db-connections' ? '%' : metric === 'api-latency' ? ' ms' : metric === 'packet-lag' ? ' s' : '';
  const valueOf = (sample: MetricSample): number | null => {
    if (metric === 'load') return sample.load_1m;
    if (metric === 'memory') return sample.memory_used_percent;
    if (metric === 'disk') return sample.disk_used_percent;
    if (metric === 'api-latency') return sample.api_p95_ms;
    if (metric === 'gateway-ingest') return sample.gateway_ingest_count;
    if (metric === 'packet-lag') return sample.gateway_max_packet_lag_seconds;
    if (metric === 'db-connections') return sample.db_active_connections != null && sample.db_max_connections ? sample.db_active_connections / sample.db_max_connections * 100 : null;
    return sample.active_tracker_count;
  };
  const values = samples.map(valueOf);
  const numericValues = values.filter((value): value is number => value != null && Number.isFinite(value));
  const maxValue = Math.max(1, threshold ?? 0, ...numericValues) * 1.12;
  const xAt = (index: number) => samples.length < 2 ? left + plotWidth / 2 : left + (index / (samples.length - 1)) * plotWidth;
  const yAt = (value: number) => top + plotHeight - Math.max(0, Math.min(maxValue, value)) / maxValue * plotHeight;
  let path = '';
  values.forEach((value, index) => { if (value == null || !Number.isFinite(value)) return; path += `${path.endsWith('') && path.length === 0 ? 'M' : values[index - 1] == null ? ' M' : ' L'}${xAt(index)},${yAt(value)}`; });
  let lastIndex = -1;
  values.forEach((value, index) => { if (value != null && Number.isFinite(value)) lastIndex = index; });
  const lastValue = lastIndex >= 0 ? values[lastIndex] : null;
  const color = threshold != null && lastValue != null && lastValue >= threshold ? '#dc2626' : threshold != null && lastValue != null && lastValue >= threshold * .7 ? '#d97706' : '#16a34a';
  const textColor = dark ? '#a3a3a3' : '#6b7280';
  const gridColor = dark ? '#303030' : '#e5e7eb';
  const timeLabel = (sample: MetricSample) => new Intl.DateTimeFormat('en-PK', range === '7d' ? { day: '2-digit', month: 'short', hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' }).format(new Date(sample.sampled_at));
  const tickIndexes = samples.length > 2 ? [0, Math.floor((samples.length - 1) / 2), samples.length - 1] : samples.map((_, index) => index);
  const hasData = numericValues.length > 0;
  const fillPath = hasData && path ? `${path} L${xAt(lastIndex)},${top + plotHeight} L${xAt(values.findIndex(value => value != null && Number.isFinite(value)))},${top + plotHeight} Z` : '';

  return <div style={{ width: '100%', minWidth: 0, overflow: 'hidden' }} aria-label={`${title} chart`}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 5, color: 'var(--text2)', fontSize: 10.5 }}><span>{title}{threshold != null ? ` · threshold ${threshold}${unit}` : ''}</span><span style={{ color, fontWeight: 700, whiteSpace: 'nowrap' }}>{lastValue == null ? 'No recent value' : `${lastValue.toFixed(metric === 'load' ? 2 : 0)}${unit}`}</span></div>
    {hasData ? <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${title} across ${range}`} style={{ display: 'block', width: '100%', maxWidth: 'none', minWidth: 0, height: 220 }}>
      {[0, .5, 1].map(fraction => { const y = top + plotHeight * fraction; const value = maxValue * (1 - fraction); return <g key={fraction}><line x1={left} x2={width - right} y1={y} y2={y} stroke={gridColor} strokeDasharray={fraction === 1 ? undefined : '3 5'} /><text x={left - 8} y={y + 4} textAnchor="end" fill={textColor} fontSize="10">{value.toFixed(metric === 'load' ? 1 : 0)}</text></g>; })}
      {threshold != null && <g><line x1={left} x2={width - right} y1={yAt(threshold)} y2={yAt(threshold)} stroke="#d97706" strokeDasharray="6 5" opacity=".8" /><text x={width - right} y={yAt(threshold) - 5} textAnchor="end" fill="#d97706" fontSize="10">Threshold</text></g>}
      {fillPath && <path d={fillPath} fill={`${color}12`} stroke="none" />}
      {path && <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {samples.map((sample, index) => { const value = values[index]; return value == null || !Number.isFinite(value) ? null : <circle key={sample.sampled_at} cx={xAt(index)} cy={yAt(value)} r={index === lastIndex ? 4 : 1.5} fill={color}><title>{`${timeLabel(sample)} · ${value.toFixed(2)}${unit}`}</title></circle>; })}
      {tickIndexes.map(index => <text key={index} x={xAt(index)} y={height - 5} textAnchor={index === 0 ? 'start' : index === samples.length - 1 ? 'end' : 'middle'} fill={textColor} fontSize="10">{timeLabel(samples[index])}</text>)}
    </svg> : <div style={{ height: 220, display: 'grid', placeItems: 'center', color: 'var(--text2)', fontSize: 12 }}>Monitoring history will appear after the first background samples are saved.</div>}
    <div style={{ marginTop: 4, color: 'var(--text2)', fontSize: 10.5, lineHeight: 1.45 }}>The API samples host and service health every minute in the background. History is saved for 30 days; periods before monitoring was enabled cannot be reconstructed.</div>
  </div>;
}

function Metric({ icon: Icon, label, value, note, progress }: { icon: typeof IconServer; label: string; value: string; note: string; progress?: number | null }) {
  const percent = progress == null || !Number.isFinite(progress) ? null : Math.max(0, Math.min(100, progress));
  const color = percent != null && percent >= 85 ? '#dc2626' : percent != null && percent >= 70 ? '#d97706' : '#16a34a';
  return <div style={cardStyle}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span style={labelStyle}>{label}</span><Icon size={17} color="#dc2626" /></div>
    <div style={{ marginTop: 9, fontSize: 20, fontWeight: 750, letterSpacing: '-.02em', color: 'var(--text)' }}>{value}</div>
    <div style={{ marginTop: 5, fontSize: 11, lineHeight: 1.4, color: 'var(--text2)' }}>{note}</div>
    {percent != null && <div role="progressbar" aria-label={`${label} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} style={{ height: 4, marginTop: 12, overflow: 'hidden', borderRadius: 99, background: 'var(--border)' }}><div style={{ width: `${percent}%`, height: '100%', borderRadius: 99, background: color, transition: 'width .25s ease' }} /></div>}
  </div>;
}

function StatusPill({ label, color, icon }: { label: string; color: string; icon?: React.ReactNode }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 20, padding: '3px 8px', background: `${color}14`, color, fontSize: 10, fontWeight: 700, textTransform: 'capitalize' }}>{icon}{label.replace(/_/g, ' ')}</span>;
}

function EmptyState({ text }: { text: string }) {
  return <div style={{ padding: 18, color: 'var(--text2)', fontSize: 12 }}>{text}</div>;
}
