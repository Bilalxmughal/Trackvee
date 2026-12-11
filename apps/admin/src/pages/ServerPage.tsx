import { useCallback, useEffect, useState } from 'react';
import { IconActivity, IconAlertTriangle, IconCheck, IconClock, IconCpu, IconDatabase, IconExternalLink, IconRefresh, IconRocket, IconServer, IconX } from '@tabler/icons-react';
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
  memory: { totalBytes: number; freeBytes: number; usedPercent: number | null };
  disk: { totalBytes: number | null; freeBytes: number | null; usedPercent: number | null };
  apiProcess: { pid: number; uptimeSeconds: number; memoryBytes: number };
  services: { available: boolean; services: ServiceInfo[] };
  manualDeployConfigured: boolean;
}
interface DeployRun {
  id: number; runNumber: number; title: string; status: string; conclusion: string | null;
  commit: string; branch: string; createdAt: string | null; url: string | null;
}
interface Deployments { configured: boolean; available: boolean; runs: DeployRun[]; }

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
  const [deployments, setDeployments] = useState<Deployments>({ configured: false, available: false, runs: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeploy, setConfirmDeploy] = useState(false);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [status, runs] = await Promise.all([
        api.get<Overview>('/server-operations/overview'),
        api.get<Deployments>('/server-operations/deployments'),
      ]);
      setOverview(status.data);
      setDeployments(runs.data);
      setError('');
    } catch {
      setError('Server information could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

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

  return (
    <div style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <PageHeader
        title="Hetzner VM"
        subtitle="Hetzner server status and approved deployment actions"
        action={<button onClick={() => void load(true)} disabled={refreshing} style={{ height: 34, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 7, border: `1px solid ${border}`, borderRadius: 7, background: surface, color: 'var(--text)', cursor: refreshing ? 'default' : 'pointer', fontSize: 12 }}><IconRefresh size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : undefined }} />Refresh</button>}
      />

      <div style={{ padding: '0 24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <div role="alert" style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 9, color: '#dc2626', fontSize: 13 }}><IconAlertTriangle size={17} />{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          <Metric icon={IconClock} label="Server uptime" value={overview ? duration(overview.host.uptimeSeconds) : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${overview.host.hostname} · ${overview.host.platform} ${overview.host.release}` : 'Hetzner VM'} />
          <Metric icon={IconCpu} label="Memory" value={overview ? `${overview.memory.usedPercent ?? '—'}% used` : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${bytes(overview.memory.totalBytes)} total · ${bytes(overview.memory.freeBytes)} free` : 'Host memory'} />
          <Metric icon={IconDatabase} label="Root disk" value={overview ? `${overview.disk.usedPercent ?? '—'}% used` : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${bytes(overview.disk.totalBytes)} total · ${bytes(overview.disk.freeBytes)} free` : 'Filesystem capacity'} />
          <Metric icon={IconActivity} label="Load average" value={overview ? (overview.host.loadAverage.map(value => value.toFixed(2)).join(' / ') || '—') : loading ? 'Loading…' : 'Unavailable'} note={overview ? `${overview.host.cpuCores} CPU cores · ${overview.host.architecture}` : '1m / 5m / 15m'} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(290px, .8fr)', gap: 14, alignItems: 'start' }}>
          <section style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <div><div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Services</div><div style={{ fontSize: 11, color: muted, marginTop: 3 }}>PM2 processes running on Hetzner</div></div>
              <span style={{ fontSize: 11, color: overview?.services.available ? '#16a34a' : '#d97706', display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: overview?.services.available ? '#16a34a' : '#d97706' }} />{overview?.services.available ? 'PM2 connected' : loading ? 'Checking…' : 'PM2 unavailable'}</span>
            </div>
            {services.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              {services.map(service => {
                const online = service.status === 'online';
                return <div key={service.name} style={{ border: `1px solid ${border}`, borderRadius: 9, padding: 13, background: dark ? '#1e1e1e' : '#fafafa' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text)', fontSize: 12, fontWeight: 700 }}><IconServer size={16} />{service.name}</span><StatusPill label={service.status} color={online ? '#16a34a' : '#dc2626'} /></div>
                  <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, color: muted }}><span>CPU <b style={{ color: 'var(--text)' }}>{service.cpuPercent}%</b></span><span>RAM <b style={{ color: 'var(--text)' }}>{bytes(service.memoryBytes)}</b></span><span>Restarts <b style={{ color: 'var(--text)' }}>{service.restarts}</b></span><span>Started <b style={{ color: 'var(--text)' }}>{service.uptimeSince ? fmtDateTime(service.uptimeSince) : '—'}</b></span></div>
                </div>;
              })}
            </div> : <EmptyState text={loading ? 'Reading PM2 status…' : 'PM2 process information is unavailable from this API process.'} />}
            {overview && <div style={{ marginTop: 12, borderTop: `1px solid ${border}`, paddingTop: 10, fontSize: 11, color: muted }}>API process PID {overview.apiProcess.pid} · running {duration(overview.apiProcess.uptimeSeconds)} · {bytes(overview.apiProcess.memoryBytes)} RSS · Node {overview.host.nodeVersion}</div>}
          </section>

          <section style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text)', fontSize: 14, fontWeight: 700 }}><IconRocket size={17} color="#dc2626" />Approved actions</div>
            <p style={{ margin: '8px 0 14px', color: muted, fontSize: 12, lineHeight: 1.55 }}>These actions run the existing GitHub Actions workflow. Code pushes to <code>main</code> continue to deploy automatically as before.</p>
            <button onClick={() => setConfirmDeploy(true)} disabled={!canDeploy || !deployments.configured || deploying} style={{ width: '100%', minHeight: 39, border: 0, borderRadius: 8, padding: '9px 12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: !canDeploy || !deployments.configured ? (dark ? '#3b2020' : '#fee2e2') : '#dc2626', color: !canDeploy || !deployments.configured ? '#b91c1c' : '#fff', cursor: !canDeploy || !deployments.configured || deploying ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 700 }}><IconRocket size={16} />Deploy API + run pending migrations</button>
            {!canDeploy && <div style={{ marginTop: 8, fontSize: 11, color: muted }}>Your Server permission does not include Execute.</div>}
            {canDeploy && overview && !overview.manualDeployConfigured && <div style={{ marginTop: 9, fontSize: 11, color: '#b45309', lineHeight: 1.45 }}>Manual deploy needs a repository-scoped GitHub Actions token in the server environment. Automatic push deployments remain enabled.</div>}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 13, padding: 10, borderRadius: 8, background: dark ? '#202020' : '#f8fafc', color: muted, fontSize: 11, lineHeight: 1.5 }}><IconAlertTriangle size={15} style={{ flexShrink: 0, color: '#d97706', marginTop: 1 }} />Deployment runs build, regression checks, pending database migrations, API restart and health check through the current workflow.</div>
            {overview?.checkedAt && <div style={{ marginTop: 10, fontSize: 10, color: muted }}>Last status refresh: {fmtDateTime(overview.checkedAt)}</div>}
          </section>
        </div>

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

function Metric({ icon: Icon, label, value, note }: { icon: typeof IconServer; label: string; value: string; note: string }) {
  return <div style={cardStyle}><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span style={labelStyle}>{label}</span><Icon size={17} color="#dc2626" /></div><div style={{ marginTop: 9, fontSize: 20, fontWeight: 750, letterSpacing: '-.02em', color: 'var(--text)' }}>{value}</div><div style={{ marginTop: 5, fontSize: 11, lineHeight: 1.4, color: 'var(--text2)' }}>{note}</div></div>;
}

function StatusPill({ label, color, icon }: { label: string; color: string; icon?: React.ReactNode }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 20, padding: '3px 8px', background: `${color}14`, color, fontSize: 10, fontWeight: 700, textTransform: 'capitalize' }}>{icon}{label.replace(/_/g, ' ')}</span>;
}

function EmptyState({ text }: { text: string }) {
  return <div style={{ padding: 18, color: 'var(--text2)', fontSize: 12 }}>{text}</div>;
}
