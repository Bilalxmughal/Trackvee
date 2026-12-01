import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { IconBellRinging, IconCalendarEvent, IconChevronDown, IconDownload, IconEye, IconRefresh, IconSend, IconUsers, IconX } from '@tabler/icons-react';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import TableCard from '../components/TableCard';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';

type Audience = { mode: 'filters'; cityIds: string[]; clientIds: string[]; userIds: string[]; organizationType?: 'b2b' | 'b2c' };
type AudienceOption = { id: string; name: string; cityId?: string | null; cityName?: string | null; organizationType?: string; organizationName?: string; email?: string; firstName?: string | null; lastName?: string | null; deviceCount?: number; userCount?: number };
type CampaignSummary = {
  id: string; subject: string; body: string; status: string; scheduledAt: string; completedAt: string | null; createdAt: string;
  recipientCount: number; pushRecipients: number; failedRecipients: number; noDeviceRecipients: number; targetDevices: number;
  acceptedDevices: number; failedDevices: number; openedCount: number; readCount: number;
};
type Recipient = { id: string; userName: string | null; userEmail: string | null; organizationName: string | null; organizationType: string | null; cityName: string | null; status: string; deviceCount: number; acceptedCount: number; failedCount: number; error: string | null; sentAt: string | null; openedAt: string | null; readAt: string | null };
type CampaignReport = { campaign: CampaignSummary; summary: CampaignSummary & { clickRate: number }; breakdown: { cities: Array<Record<string, unknown>>; clients: Array<Record<string, unknown>>; clientTypes: Array<Record<string, unknown>> }; recipients: Recipient[] };
type Preview = { recipientCount: number; registeredDevices: number; usersWithoutPush: number };

const selectStyle: React.CSSProperties = { height: 38, border: '1px solid var(--input-border)', borderRadius: 6, padding: '0 10px', background: 'var(--input-bg)', color: 'var(--input-color)', fontSize: 12, outline: 'none' };
const inputStyle: React.CSSProperties = { ...selectStyle, width: '100%' };
const formatDate = (date?: string | null) => date ? new Date(date).toLocaleString() : '—';
const localDateTime = () => {
  const date = new Date(Date.now() + 60 * 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function PushNotificationsPage() {
  const { dark } = useTheme();
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = user?.role ?? 'viewer';
  const canCreate = can(role, 'push-notifications', 'add');
  const canCancel = can(role, 'push-notifications', 'edit');
  const surface = dark ? '#171717' : '#fff';
  const border = dark ? '#303030' : '#e5e7eb';
  const secondary = dark ? '#a3a3a3' : '#6b7280';
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [selectedReport, setSelectedReport] = useState<CampaignReport | null>(null);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>({ mode: 'filters', cityIds: [], clientIds: [], userIds: [] });
  const [options, setOptions] = useState<{ cities: AudienceOption[]; clients: AudienceOption[]; users: AudienceOption[]; truncated?: boolean }>({ cities: [], clients: [], users: [] });
  const [citySearch, setCitySearch] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sendMode, setSendMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledAt, setScheduledAt] = useState(localDateTime());
  const [saving, setSaving] = useState(false);

  const loadCampaigns = useCallback(async () => {
    try {
      const response = await api.get<CampaignSummary[]>('/push-notifications');
      setCampaigns(response.data);
    } catch { toast('Could not load push campaign history.', 'error'); }
    finally { setLoadingCampaigns(false); }
  }, [toast]);

  useEffect(() => { void loadCampaigns(); const timer = window.setInterval(() => { void loadCampaigns(); }, 15_000); return () => window.clearInterval(timer); }, [loadCampaigns]);

  useEffect(() => {
    let active = true;
    setOptionsLoading(true);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (citySearch) params.set('citySearch', citySearch);
      if (clientSearch) params.set('clientSearch', clientSearch);
      if (userSearch) params.set('userSearch', userSearch);
      if (audience.cityIds.length) params.set('cityIds', audience.cityIds.join(','));
      if (audience.clientIds.length) params.set('clientIds', audience.clientIds.join(','));
      if (audience.organizationType) params.set('organizationType', audience.organizationType);
      api.get<typeof options>(`/push-notifications/audience/options?${params.toString()}`)
        .then(response => { if (active) setOptions(response.data); })
        .catch(() => { if (active) toast('Could not load audience options.', 'error'); })
        .finally(() => { if (active) setOptionsLoading(false); });
    }, 220);
    return () => { active = false; window.clearTimeout(timer); };
  }, [citySearch, clientSearch, userSearch, audience.cityIds, audience.clientIds, audience.organizationType, toast]);

  const audienceKey = useMemo(() => JSON.stringify(audience), [audience]);
  useEffect(() => {
    let active = true;
    setPreview(null);
    setPreviewLoading(true);
    api.post<Preview>('/push-notifications/audience/preview', { target: audience })
      .then(response => { if (active) setPreview(response.data); })
      .catch(() => { if (active) toast('Could not calculate the audience size.', 'error'); })
      .finally(() => { if (active) setPreviewLoading(false); });
    return () => { active = false; };
  }, [audienceKey, audience, toast]);

  function toggleAudienceId(key: 'cityIds' | 'clientIds' | 'userIds', id: string) {
    const selected = audience[key];
    const next = selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id];
    setAudience(key === 'cityIds' ? { ...audience, cityIds: next, clientIds: [], userIds: [] }
      : key === 'clientIds' ? { ...audience, clientIds: next, userIds: [] }
        : { ...audience, userIds: next });
  }
  function changeOrganizationType(value: '' | 'b2b' | 'b2c') {
    setAudience({ ...audience, organizationType: value || undefined, clientIds: [], userIds: [] });
  }

  async function refreshReport(campaignId: string) {
    setReportLoading(true);
    try { const response = await api.get<CampaignReport>(`/push-notifications/${campaignId}/report`); setSelectedReport(response.data); }
    catch { toast('Could not load campaign report.', 'error'); }
    finally { setReportLoading(false); }
  }

  async function createCampaign(event: FormEvent) {
    event.preventDefault();
    if (!canCreate) return;
    if (!preview || preview.recipientCount < 1) { toast('Choose an audience with at least one active client user.', 'error'); return; }
    if (sendMode === 'now' && !window.confirm(`Send “${subject.trim()}” to ${preview.recipientCount.toLocaleString()} client users now?`)) return;
    if (sendMode === 'scheduled' && !window.confirm(`Schedule this notification for ${new Date(scheduledAt).toLocaleString()}?`)) return;
    setSaving(true);
    try {
      await api.post('/push-notifications', {
        subject: subject.trim(), body: body.trim(), target: audience,
        sendNow: sendMode === 'now', ...(sendMode === 'scheduled' ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
      });
      setSubject(''); setBody(''); setAudience({ mode: 'filters', cityIds: [], clientIds: [], userIds: [] }); setSendMode('now');
      toast(sendMode === 'now' ? 'Push campaign queued for sending.' : 'Push campaign scheduled.');
      await loadCampaigns();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast(typeof message === 'string' ? message : 'Could not create the push campaign.', 'error');
    } finally { setSaving(false); }
  }

  async function cancelCampaign(campaign: CampaignSummary) {
    if (!window.confirm(`Cancel the scheduled notification “${campaign.subject}”?`)) return;
    try { await api.patch(`/push-notifications/${campaign.id}/cancel`); toast('Scheduled campaign cancelled.'); await loadCampaigns(); }
    catch { toast('Could not cancel this campaign.', 'error'); }
  }

  function downloadReport() {
    if (!selectedReport) return;
    const rows = [
      ['User', 'Email', 'Client', 'Client type', 'City', 'Push status', 'Devices', 'Accepted', 'Failed', 'Clicked', 'Read', 'Error'],
      ...selectedReport.recipients.map(recipient => [recipient.userName, recipient.userEmail, recipient.organizationName, recipient.organizationType, recipient.cityName, recipient.status, recipient.deviceCount, recipient.acceptedCount, recipient.failedCount, recipient.openedAt ? 'Yes' : 'No', recipient.readAt ? 'Yes' : 'No', recipient.error]),
    ];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `push-campaign-${selectedReport.campaign.id}.csv` });
    link.click(); URL.revokeObjectURL(link.href);
  }

  const fieldStyle: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 11.5, color: secondary, fontWeight: 600 };
  const cardStyle: React.CSSProperties = { background: surface, border: `1px solid ${border}`, borderRadius: 9, padding: 18 };
  const actionButton: React.CSSProperties = { height: 36, padding: '0 13px', display: 'inline-flex', alignItems: 'center', gap: 7, border: 0, borderRadius: 6, color: '#fff', background: '#dc2626', fontSize: 12, fontWeight: 600, cursor: saving ? 'wait' : 'pointer' };
  return <div>
    <PageHeader title="Mobile Push Notifications" />
    <div style={{ padding: '0 24px 28px', display: 'grid', gridTemplateColumns: 'minmax(340px, 0.9fr) minmax(420px, 1.1fr)', gap: 18, alignItems: 'start' }}>
      <form onSubmit={createCampaign} style={{ ...cardStyle, display: 'grid', gap: 15 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, paddingBottom: 10, borderBottom: `1px solid ${border}` }}><IconBellRinging size={18} color="#dc2626" /><strong style={{ color: dark ? '#f5f5f5' : '#111', fontSize: 13 }}>Compose notification</strong></div>
        <label style={fieldStyle}>Subject<input value={subject} onChange={event => setSubject(event.target.value)} maxLength={120} required placeholder="Notification subject" style={inputStyle} /></label>
        <label style={fieldStyle}>Message<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={5000} required rows={5} placeholder="Write the message that will appear in the app and push notification." style={{ ...inputStyle, height: 'auto', minHeight: 110, padding: 10, resize: 'vertical', lineHeight: 1.5 }} /><span style={{ textAlign: 'right', fontWeight: 400 }}>{body.length}/5,000</span></label>

        <div style={{ display: 'grid', gap: 9 }}>
          <div style={{ fontSize: 11.5, color: secondary, fontWeight: 600 }}>Audience</div>
          <label style={fieldStyle}>Client type<select aria-label="Client type" value={audience.organizationType ?? ''} onChange={event => changeOrganizationType(event.target.value as '' | 'b2b' | 'b2c')} style={inputStyle}><option value="">All client types</option><option value="b2b">B2B clients</option><option value="b2c">B2C clients</option></select></label>
          <SearchableMultiSelect title="Cities" options={options.cities} selectedIds={audience.cityIds} search={citySearch} onSearch={setCitySearch} onToggle={id => toggleAudienceId('cityIds', id)} getLabel={option => option.name} getDetail={option => option.cityName ?? ''} loading={optionsLoading} dark={dark} border={border} secondary={secondary} />
          <SearchableMultiSelect title="Clients" options={options.clients} selectedIds={audience.clientIds} search={clientSearch} onSearch={setClientSearch} onToggle={id => toggleAudienceId('clientIds', id)} getLabel={option => option.name} getDetail={option => `${option.organizationType?.toUpperCase() ?? 'Client'} · ${option.cityName ?? 'No city'} · ${option.userCount ?? 0} users`} loading={optionsLoading} dark={dark} border={border} secondary={secondary} />
          <SearchableMultiSelect title="Users" options={options.users} selectedIds={audience.userIds} search={userSearch} onSearch={setUserSearch} onToggle={id => toggleAudienceId('userIds', id)} getLabel={option => [option.firstName, option.lastName].filter(Boolean).join(' ') || option.email || 'Client user'} getDetail={option => `${option.email ?? ''} · ${option.organizationName ?? 'Client'} · ${option.cityName ?? 'No city'}`} loading={optionsLoading} truncated={options.truncated} dark={dark} border={border} secondary={secondary} />
          <div style={{ fontSize: 10.5, color: secondary }}>City filters clients and users; client filters narrow the user list. Leave filters empty to include all clients.</div>
          <div aria-live="polite" style={{ padding: '9px 11px', borderRadius: 6, background: dark ? '#202020' : '#f8fafc', color: dark ? '#eee' : '#222', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconUsers size={15} color="#dc2626" />{previewLoading ? 'Calculating audience…' : preview ? <><b>{preview.recipientCount.toLocaleString()}</b> users · <b>{preview.registeredDevices.toLocaleString()}</b> registered devices{preview.usersWithoutPush > 0 ? ` · ${preview.usersWithoutPush} users will see it in the app inbox when they next sign in` : ''}</> : 'Select audience members to see the recipient estimate.'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => setSendMode('now')} style={{ ...selectStyle, borderColor: sendMode === 'now' ? '#dc2626' : 'var(--input-border)', color: sendMode === 'now' ? '#dc2626' : 'var(--input-color)', display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}><IconSend size={14} />Send now</button>
          <button type="button" onClick={() => setSendMode('scheduled')} style={{ ...selectStyle, borderColor: sendMode === 'scheduled' ? '#dc2626' : 'var(--input-border)', color: sendMode === 'scheduled' ? '#dc2626' : 'var(--input-color)', display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}><IconCalendarEvent size={14} />Schedule</button>
        </div>
        {sendMode === 'scheduled' && <label style={fieldStyle}>Send date and time<input type="datetime-local" required min={localDateTime()} value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} style={inputStyle} /></label>}
        <button type="submit" disabled={!canCreate || saving || previewLoading || !preview?.recipientCount || !subject.trim() || !body.trim()} style={{ ...actionButton, justifyContent: 'center', opacity: !canCreate || saving || previewLoading || !preview?.recipientCount ? 0.55 : 1 }}><IconSend size={15} />{saving ? 'Saving…' : sendMode === 'now' ? 'Send push notification' : 'Schedule notification'}</button>
        {!canCreate && <div style={{ color: secondary, fontSize: 11 }}>You have read-only access to campaigns.</div>}
      </form>

      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${border}` }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, color: dark ? '#f5f5f5' : '#111', fontSize: 13, fontWeight: 600 }}><IconCalendarEvent size={16} color="#dc2626" />Campaign history</div><button type="button" onClick={() => void loadCampaigns()} aria-label="Refresh campaign history" style={{ border: 0, background: 'transparent', color: secondary, cursor: 'pointer' }}><IconRefresh size={16} /></button></div>
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            {loadingCampaigns ? <div style={{ padding: 18, color: secondary, fontSize: 12 }}>Loading campaigns…</div> : campaigns.length ? campaigns.map(campaign => <div key={campaign.id} style={{ padding: '11px 15px', borderBottom: `1px solid ${border}`, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 9, alignItems: 'center' }}>
              <button type="button" onClick={() => void refreshReport(campaign.id)} style={{ minWidth: 0, border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', color: dark ? '#eee' : '#222' }}><div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{campaign.subject}</div><div style={{ color: secondary, fontSize: 10.5, marginTop: 3 }}>{statusLabel(campaign.status)} · {campaign.recipientCount ?? 0} users · {campaign.openedCount ?? 0} clicked · {formatDate(campaign.completedAt ?? campaign.scheduledAt)}</div></button>
              <div style={{ display: 'flex', gap: 5 }}><button type="button" title="View report" onClick={() => void refreshReport(campaign.id)} style={iconAction}><IconEye size={15} /></button>{campaign.status === 'scheduled' && canCancel && <button type="button" title="Cancel scheduled notification" onClick={() => void cancelCampaign(campaign)} style={{ ...iconAction, color: '#dc2626' }}><IconX size={15} /></button>}</div>
            </div>) : <div style={{ padding: 20, color: secondary, fontSize: 12 }}>No push campaigns yet.</div>}
          </div>
        </div>

        {selectedReport && <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, borderBottom: `1px solid ${border}` }}><div><div style={{ color: dark ? '#f5f5f5' : '#111', fontSize: 13, fontWeight: 600 }}>{selectedReport.campaign.subject}</div><div style={{ color: secondary, fontSize: 10.5, marginTop: 4 }}>Campaign performance · {statusLabel(selectedReport.campaign.status)}</div></div><button type="button" onClick={downloadReport} style={{ ...iconAction, width: 'auto', padding: '0 9px', gap: 5 }}><IconDownload size={14} />CSV</button></div>
          {reportLoading ? <div style={{ padding: 18, color: secondary, fontSize: 12 }}>Loading report…</div> : <>
            <div style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
              <Metric label="Recipients" value={selectedReport.summary.recipientCount} secondary={secondary} border={border} />
              <Metric label="Push accepted" value={`${selectedReport.summary.pushRecipients} / ${selectedReport.summary.targetDevices}`} secondary={secondary} border={border} />
              <Metric label="Failed / no device" value={`${selectedReport.summary.failedRecipients} / ${selectedReport.summary.noDeviceRecipients}`} secondary={secondary} border={border} />
              <Metric label="Clicked" value={`${selectedReport.summary.openedCount} (${selectedReport.summary.clickRate}%)`} secondary={secondary} border={border} />
              <Metric label="Read" value={selectedReport.summary.readCount} secondary={secondary} border={border} />
              <Metric label="Device errors" value={selectedReport.summary.failedDevices} secondary={secondary} border={border} />
            </div>
            <div style={{ padding: '0 12px 12px', display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>{[['Cities', selectedReport.breakdown.cities], ['Clients', selectedReport.breakdown.clients], ['B2B / B2C', selectedReport.breakdown.clientTypes]].map(([title, rawRows]) => <Breakdown key={String(title)} title={String(title)} rows={rawRows as Array<Record<string, unknown>>} secondary={secondary} />)}</div>
            <TableCard style={{ padding: 0 }} maxHeight="330px"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}><thead><tr style={{ position: 'sticky', top: 0, background: dark ? '#202020' : '#f8fafc', color: secondary, zIndex: 1 }}><th style={th}>User</th><th style={th}>Client / city</th><th style={th}>Push</th><th style={th}>Clicked</th><th style={th}>Read</th></tr></thead><tbody>{selectedReport.recipients.map(recipient => <tr key={recipient.id} style={{ borderTop: `1px solid ${border}`, color: dark ? '#eee' : '#222' }}><td style={td}><b>{recipient.userName ?? 'Client user'}</b><div style={{ color: secondary, fontSize: 10 }}>{recipient.userEmail}</div></td><td style={td}>{recipient.organizationName ?? '—'}<div style={{ color: secondary, fontSize: 10 }}>{recipient.organizationType?.toUpperCase() ?? '—'} · {recipient.cityName ?? 'No city'}</div></td><td style={td}>{statusLabel(recipient.status)}<div style={{ color: secondary, fontSize: 10 }}>{recipient.acceptedCount}/{recipient.deviceCount} devices</div></td><td style={td}>{recipient.openedAt ? formatDate(recipient.openedAt) : 'No'}</td><td style={td}>{recipient.readAt ? formatDate(recipient.readAt) : 'No'}</td></tr>)}</tbody></table></TableCard>
          </>}
        </div>}
      </div>
    </div>
  </div>;
}

const iconAction: React.CSSProperties = { height: 29, width: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text2)', background: 'transparent', cursor: 'pointer', fontSize: 11 };
const th: React.CSSProperties = { padding: '9px 10px', textAlign: 'left', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '9px 10px', verticalAlign: 'top' };
function statusLabel(status: string) { return ({ scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', partial: 'Partially sent', failed: 'Failed', cancelled: 'Cancelled', queued: 'Queued', no_device: 'No app device' } as Record<string, string>)[status] ?? status; }
function Metric({ label, value, secondary, border }: { label: string; value: string | number; secondary: string; border: string }) { return <div style={{ padding: '9px 10px', border: `1px solid ${border}`, borderRadius: 6, minWidth: 0 }}><div style={{ color: secondary, fontSize: 9.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div><div style={{ color: 'var(--text)', fontSize: 14, fontWeight: 700, marginTop: 4 }}>{value}</div></div>; }
function Breakdown({ title, rows, secondary }: { title: string; rows: Array<Record<string, unknown>>; secondary: string }) { return <div style={{ padding: 9, border: '1px solid var(--border)', borderRadius: 6, minWidth: 0 }}><div style={{ color: secondary, fontSize: 10, fontWeight: 700, marginBottom: 6 }}>{title}</div>{rows.slice(0, 4).map((row, index) => <div key={`${String(row['name'])}-${index}`} style={{ color: 'var(--text)', fontSize: 10, display: 'flex', justifyContent: 'space-between', gap: 4, marginTop: 4 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(row['name'])}</span><span style={{ color: secondary, flexShrink: 0 }}>{String(row['sent'] ?? 0)}/{String(row['recipients'] ?? 0)} · {String(row['opened'] ?? 0)} click</span></div>)}{!rows.length && <div style={{ color: secondary, fontSize: 10 }}>No data</div>}</div>; }

function SearchableMultiSelect({ title, options, selectedIds, search, onSearch, onToggle, getLabel, getDetail, loading, truncated, dark, border, secondary }: {
  title: string; options: AudienceOption[]; selectedIds: string[]; search: string; onSearch: (value: string) => void; onToggle: (id: string) => void;
  getLabel: (option: AudienceOption) => string; getDetail: (option: AudienceOption) => string; loading: boolean; truncated?: boolean;
  dark: boolean; border: string; secondary: string;
}) {
  return <details style={{ position: 'relative', color: 'var(--input-color)' }}>
    <summary style={{ ...selectStyle, listStyle: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: 'pointer' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: selectedIds.length ? '#dc2626' : secondary, flexShrink: 0 }}>
        {selectedIds.length ? `${selectedIds.length} selected` : 'All'} <IconChevronDown size={14} />
      </span>
    </summary>
    <div style={{ position: 'absolute', zIndex: 20, top: 42, left: 0, right: 0, minWidth: 260, padding: 8, display: 'grid', gap: 7, border: `1px solid ${border}`, borderRadius: 7, background: dark ? '#1c1c1c' : '#fff', boxShadow: '0 12px 28px rgba(0,0,0,0.16)' }}>
      <input autoComplete="off" value={search} onChange={event => onSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} style={inputStyle} />
      <div style={{ maxHeight: 220, overflowY: 'auto' }}>
        {options.map(option => <label key={option.id} style={{ minHeight: 40, padding: '6px 7px', display: 'flex', gap: 8, alignItems: 'center', borderBottom: `1px solid ${border}`, cursor: 'pointer' }}>
          <input type="checkbox" checked={selectedIds.includes(option.id)} onChange={() => onToggle(option.id)} />
          <span style={{ minWidth: 0, display: 'grid', gap: 2, flex: 1 }}>
            <span style={{ color: dark ? '#eee' : '#222', fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getLabel(option)}</span>
            <span style={{ color: secondary, fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getDetail(option)}</span>
          </span>
        </label>)}
        {loading && <div style={{ padding: 9, color: secondary, fontSize: 11 }}>Searching…</div>}
        {!loading && !options.length && <div style={{ padding: 9, color: secondary, fontSize: 11 }}>No matches found.</div>}
        {truncated && <div style={{ padding: 8, color: secondary, fontSize: 10 }}>Showing up to 500 matches. Search to narrow the list.</div>}
      </div>
    </div>
  </details>;
}
