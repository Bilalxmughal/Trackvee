import { useCallback, useEffect, useMemo, useState } from 'react';
import { PulseIcon as IconActivity, DeviceMobileIcon as IconDeviceMobile, ArrowClockwiseIcon as IconRefresh, MagnifyingGlassIcon as IconSearch, XIcon as IconX } from '@phosphor-icons/react';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import TableCard from '../components/TableCard';
import TablePagination from '../components/TablePagination';
import { fmtDateTime } from '../utils/date';

interface Summary {
  totalInstalls: number;
  activeLast7Days: number;
  android: number;
  ios: number;
  screenViews: number;
  foregroundSeconds: number;
  activeUsers: number;
}
interface Install {
  id: string;
  platform: 'ios' | 'android';
  manufacturer: string | null;
  model: string | null;
  osName: string | null;
  osVersion: string | null;
  appVersion: string | null;
  buildVersion: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  userName: string;
  email: string;
  userDisplayId: number;
  organizationName: string;
  organizationDisplayId: number;
  organizationType: string;
  clientContact: string | null;
  pushRegistered: boolean;
  screenViews: number;
  foregroundSeconds: number;
}
interface ScreenUsage {
  screenKey: string;
  visits: number;
  uniqueUsers: number;
  uniqueInstalls: number;
  foregroundSeconds: number;
  averageSeconds: number;
}
interface InstallDetail { install: Install; screens: Array<ScreenUsage & { lastVisitedAt: string | null }>; }
interface InstallPage { data: Install[]; total: number; page: number; limit: number; }

const SCREEN_LABELS: Record<string, string> = {
  map: 'Live Map', dashboard: 'Dashboard', vehicles: 'Vehicles', vehicle_detail: 'Vehicle Details',
  vehicle_history: 'Vehicle History', vehicle_replay: 'Trip Replay', vehicle_alerts: 'Vehicle Alerts',
  alerts: 'Alerts', reports: 'Reports', more: 'More', notifications: 'Notifications',
  notification_detail: 'Notification Details', users: 'Users', settings: 'Settings',
  device_health: 'Device Health', behavior: 'Driver Behavior', geofences: 'Geofences',
  pois: 'Points of Interest', support: 'Support', scan: 'Crew Scan', maintenance: 'Maintenance',
  offline_maps: 'Offline Maps', share_links: 'Share Links', alert_rule: 'Alert Rule',
  command_center: 'Command Center', other: 'Other App Page',
};

function secondsLabel(value: number): string {
  const seconds = Math.max(0, Math.round(Number(value) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${remaining}s`;
  return `${remaining}s`;
}

function useRange() {
  const today = new Date();
  const to = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const start = new Date(today);
  start.setDate(start.getDate() - 29);
  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  return { from, to };
}

function dateParams(from: string, to: string) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return params.toString();
}

export default function AppTrackingPage() {
  const initialRange = useMemo(useRange, []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [platform, setPlatform] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [installs, setInstalls] = useState<InstallPage>({ data: [], total: 0, page: 1, limit: 25 });
  const [screens, setScreens] = useState<ScreenUsage[]>([]);
  const [selected, setSelected] = useState<InstallDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async (refresh = false) => {
    if (from && to && from > to) { setError('Start date must be before end date.'); setLoading(false); return; }
    setError('');
    refresh ? setRefreshing(true) : setLoading(true);
    const range = dateParams(from, to);
    const installParams = new URLSearchParams(range);
    installParams.set('page', String(page));
    installParams.set('limit', String(pageSize));
    if (platform !== 'all') installParams.set('platform', platform);
    if (debouncedSearch) installParams.set('q', debouncedSearch);
    try {
      const [summaryResponse, installResponse, screenResponse] = await Promise.all([
        api.get<Summary>(`/mobile-app-tracking/admin/summary?${range}`),
        api.get<InstallPage>(`/mobile-app-tracking/admin/installs?${installParams}`),
        api.get<ScreenUsage[]>(`/mobile-app-tracking/admin/screens?${range}`),
      ]);
      setSummary(summaryResponse.data);
      setInstalls(installResponse.data);
      setScreens(screenResponse.data);
    } catch {
      setError('Unable to load app tracking data. Refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [from, to, page, pageSize, platform, debouncedSearch]);

  useEffect(() => { void load(); }, [load]);

  const openInstall = async (install: Install) => {
    try {
      const params = dateParams(from, to);
      const response = await api.get<InstallDetail>(`/mobile-app-tracking/admin/installs/${install.id}?${params}`);
      setSelected(response.data);
    } catch {
      setError('Unable to load the selected installation details.');
    }
  };

  const cardStyle: React.CSSProperties = { padding: '14px 16px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg)' };
  const muted: React.CSSProperties = { color: 'var(--muted)', fontSize: 11 };
  const tableCell: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid var(--border2)', color: 'var(--text2)', verticalAlign: 'top' };
  const pageCount = Math.max(1, Math.ceil(installs.total / installs.limit));
  const totalMinutes = Math.round((Number(summary?.foregroundSeconds) || 0) / 60);

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <PageHeader title="App Tracking" subtitle="Mobile installations and foreground app usage" action={
        <button onClick={() => void load(true)} disabled={refreshing} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid var(--border)', borderRadius: 5, padding: '7px 10px', background: 'var(--bg)', color: 'var(--text)', cursor: refreshing ? 'wait' : 'pointer', fontSize: 12 }}>
          <IconRefresh size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      } />
      <div style={{ padding: '0 24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'end', gap: 9, flexWrap: 'wrap', marginBottom: 14 }}>
          <label style={{ ...muted, display: 'grid', gap: 4 }}>From<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} style={inputStyle} /></label>
          <label style={{ ...muted, display: 'grid', gap: 4 }}>To<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} style={inputStyle} /></label>
          <label style={{ ...muted, display: 'grid', gap: 4 }}>Platform<select value={platform} onChange={event => { setPlatform(event.target.value); setPage(1); }} style={inputStyle}><option value="all">All platforms</option><option value="android">Android</option><option value="ios">iOS</option></select></label>
          <div style={{ position: 'relative' }}>
            <IconSearch size={14} style={{ position: 'absolute', left: 9, top: 9, color: '#9ca3af' }} />
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search user, client or model" style={{ ...inputStyle, width: 250, paddingLeft: 30 }} />
          </div>
          <span style={{ ...muted, marginLeft: 'auto' }}>Page names and foreground time are collected while signed-in client users use the app.</span>
        </div>

        {error && <div role="alert" style={{ padding: 11, marginBottom: 12, borderLeft: '3px solid #dc2626', background: 'rgba(220,38,38,.06)', color: '#b91c1c', fontSize: 12 }}>{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10, marginBottom: 18 }}>
          {[
            { label: 'Registered installs', value: summary?.totalInstalls, icon: <IconDeviceMobile size={17} />, color: '#2563eb' },
            { label: 'Active in last 7 days', value: summary?.activeLast7Days, icon: <IconActivity size={17} />, color: '#16a34a' },
            { label: 'Page views', value: summary?.screenViews, icon: <IconActivity size={17} />, color: '#dc2626' },
            { label: 'Foreground time', value: summary ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m` : '—', icon: <IconActivity size={17} />, color: '#7c3aed' },
          ].map(item => <div key={item.label} style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: item.color }}>{item.icon}<span style={{ fontSize: 22, fontWeight: 700, color: item.color }}>{loading ? '—' : item.value ?? 0}</span></div>
            <div style={{ ...muted, marginTop: 8 }}>{item.label}</div>
          </div>)}
        </div>

        <section style={{ marginBottom: 18 }}>
          <div style={sectionHeading}>Most used pages <span style={muted}>· {screens.length} pages</span></div>
          <TableCard style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>{['App page', 'Visits', 'Users', 'Installs', 'Total foreground time', 'Average visit'].map(label => <th key={label} style={thStyle}>{label}</th>)}</tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={6} style={{ ...tableCell, textAlign: 'center', padding: 22 }}>Loading app usage…</td></tr>
                  : screens.length === 0 ? <tr><td colSpan={6} style={{ ...tableCell, textAlign: 'center', padding: 22, color: 'var(--muted)' }}>No app usage in this date range.</td></tr>
                    : screens.map(row => <tr key={row.screenKey} className="table-row-hover">
                      <td style={{ ...tableCell, fontWeight: 600, color: 'var(--text)' }}>{SCREEN_LABELS[row.screenKey] ?? 'Other App Page'}</td>
                      <td style={tableCell}>{Number(row.visits).toLocaleString()}</td>
                      <td style={tableCell}>{Number(row.uniqueUsers).toLocaleString()}</td>
                      <td style={tableCell}>{Number(row.uniqueInstalls).toLocaleString()}</td>
                      <td style={tableCell}>{secondsLabel(row.foregroundSeconds)}</td>
                      <td style={tableCell}>{secondsLabel(row.averageSeconds)}</td>
                    </tr>)}
              </tbody>
            </table>
          </TableCard>
        </section>

        <section>
          <div style={sectionHeading}>App installations <span style={muted}>· {installs.total.toLocaleString()} records</span></div>
          <TableCard style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 980 }}>
              <thead><tr>{['Account / Client', 'Client contact', 'Phone model', 'OS version', 'App version', 'Push', 'Last active'].map(label => <th key={label} style={thStyle}>{label}</th>)}</tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={7} style={{ ...tableCell, textAlign: 'center', padding: 22 }}>Loading installations…</td></tr>
                  : installs.data.length === 0 ? <tr><td colSpan={7} style={{ ...tableCell, textAlign: 'center', padding: 28, color: 'var(--muted)' }}>No app installations found. Install details appear after a signed-in client user opens Trackvee.</td></tr>
                    : installs.data.map(row => <tr key={row.id} className="table-row-hover" onClick={() => void openInstall(row)} style={{ cursor: 'pointer' }}>
                      <td style={tableCell}><div style={{ color: 'var(--text)', fontWeight: 600 }}>{row.userName || row.email}</div><div style={{ ...muted, marginTop: 3 }}>{row.email} · {row.organizationName}</div></td>
                      <td style={tableCell}>{row.clientContact || 'Not provided'}</td>
                      <td style={tableCell}><div style={{ color: 'var(--text)' }}>{[row.manufacturer, row.model].filter(Boolean).join(' ') || 'Unknown device'}</div><div style={{ ...muted, marginTop: 3 }}>{row.platform.toUpperCase()} · {row.organizationType.toUpperCase()}</div></td>
                      <td style={tableCell}>{row.osName || row.platform} {row.osVersion || '—'}</td>
                      <td style={tableCell}>{row.appVersion || '—'}{row.buildVersion ? <span style={muted}> · {row.buildVersion}</span> : null}</td>
                      <td style={{ ...tableCell, color: row.pushRegistered ? '#15803d' : 'var(--muted)' }}>{row.pushRegistered ? 'Registered' : 'Off / unknown'}</td>
                      <td style={tableCell}>{fmtDateTime(row.lastSeenAt, 'Asia/Karachi')}</td>
                    </tr>)}
              </tbody>
            </table>
          </TableCard>
          <TablePagination page={page} pageSize={installs.limit} total={installs.total} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
          {pageCount > 1 && <div style={{ ...muted, textAlign: 'right', marginTop: -22 }}>Page {page} of {pageCount}</div>}
        </section>
        <p style={{ ...muted, marginTop: 14 }}>IMEI and SIM phone numbers are not collected. Client contact is the organization contact saved in Trackvee.</p>
      </div>

      {selected && <div role="presentation" onClick={() => setSelected(null)} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.3)', display: 'flex', justifyContent: 'flex-end' }}>
        <aside role="dialog" aria-modal="true" aria-label="App installation details" onClick={event => event.stopPropagation()} style={{ width: 'min(540px, 96vw)', height: '100%', overflow: 'auto', background: 'var(--bg)', borderLeft: '1px solid var(--border)', padding: 20, boxShadow: '-12px 0 32px rgba(0,0,0,.14)' }}>
          <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 12, paddingBottom: 15, borderBottom: '1px solid var(--border)' }}>
            <div><div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 15 }}>Installation details</div><div style={{ ...muted, marginTop: 4 }}>{selected.install.userName || selected.install.email} · {selected.install.organizationName}</div></div>
            <button type="button" aria-label="Close details" onClick={() => setSelected(null)} style={iconButton}><IconX size={18} /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '14px 0' }}>
            {[
              ['Platform', selected.install.platform.toUpperCase()], ['Model', [selected.install.manufacturer, selected.install.model].filter(Boolean).join(' ') || 'Unknown'],
              ['Operating system', `${selected.install.osName || selected.install.platform} ${selected.install.osVersion || ''}`], ['App version', `${selected.install.appVersion || '—'}${selected.install.buildVersion ? ` · ${selected.install.buildVersion}` : ''}`],
              ['First seen', fmtDateTime(selected.install.firstSeenAt, 'Asia/Karachi')], ['Last active', fmtDateTime(selected.install.lastSeenAt, 'Asia/Karachi')],
              ['Client contact', selected.install.clientContact || 'Not provided'],
            ].map(([label, value]) => <div key={label} style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 6 }}><div style={muted}>{label}</div><div style={{ color: 'var(--text)', fontSize: 12, marginTop: 4 }}>{value}</div></div>)}
          </div>
          <div style={{ ...sectionHeading, marginTop: 8 }}>Page usage in selected period</div>
          <TableCard style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>{['Page', 'Visits', 'Time', 'Average', 'Last visited'].map(label => <th key={label} style={thStyle}>{label}</th>)}</tr></thead>
              <tbody>{selected.screens.length ? selected.screens.map(row => <tr key={row.screenKey}>
                <td style={tableCell}>{SCREEN_LABELS[row.screenKey] ?? 'Other App Page'}</td><td style={tableCell}>{row.visits}</td><td style={tableCell}>{secondsLabel(row.foregroundSeconds)}</td><td style={tableCell}>{secondsLabel(row.averageSeconds)}</td><td style={tableCell}>{fmtDateTime(row.lastVisitedAt, 'Asia/Karachi')}</td>
              </tr>) : <tr><td colSpan={5} style={{ ...tableCell, textAlign: 'center', color: 'var(--muted)' }}>No usage records for this installation in this period.</td></tr>}</tbody>
            </table>
          </TableCard>
        </aside>
      </div>}
    </div>
  );
}

const inputStyle: React.CSSProperties = { height: 32, minWidth: 120, padding: '0 9px', border: '1px solid var(--input-border)', borderRadius: 5, background: 'var(--input-bg)', color: 'var(--input-color)', outline: 'none', fontSize: 12 };
const thStyle: React.CSSProperties = { padding: '9px 12px', background: 'var(--bg2)', color: 'var(--muted)', textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap', borderBottom: '1px solid var(--border)' };
const sectionHeading: React.CSSProperties = { marginBottom: 9, color: 'var(--text)', fontSize: 13, fontWeight: 650 };
const iconButton: React.CSSProperties = { border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text)', background: 'var(--bg)', padding: 6, cursor: 'pointer' };
