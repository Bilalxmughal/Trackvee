import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon as IconArrowLeft, BellRingingIcon as IconBellRinging, CalendarDotsIcon as IconCalendarEvent, CaretDownIcon as IconChevronDown, DownloadSimpleIcon as IconDownload, EyeIcon as IconEye, FunnelIcon as IconFilter, ArrowClockwiseIcon as IconRefresh, MagnifyingGlassIcon as IconSearch, PaperPlaneTiltIcon as IconSend, UsersIcon as IconUsers, XIcon as IconX, CursorClickIcon as IconClick } from '@phosphor-icons/react';
import { endOfDay, isWithinInterval, startOfDay } from 'date-fns';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import TableCard from '../components/TableCard';
import TablePagination, { useTablePagination } from '../components/TablePagination';
import DateRangePicker, { type DateRange } from '../components/DateRangePicker';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import { fmtDate, fmtDateTime } from '../utils/date';

type Audience = { mode: 'filters'; cityIds: string[]; clientIds: string[]; userIds: string[]; organizationType?: 'b2b' | 'b2c' };
type AudienceListKey = 'cities' | 'clients' | 'users';
type AudienceOption = { id: string; name: string; cityId?: string | null; cityName?: string | null; organizationType?: string; organizationName?: string; email?: string; firstName?: string | null; lastName?: string | null; deviceCount?: number; userCount?: number };
type CampaignSummary = {
  id: string; displayId: number; subject: string; body: string; status: string; scheduledAt: string; completedAt: string | null; createdAt: string;
  target?: { organizationType?: 'b2b' | 'b2c' };
  recipientCount: number; pushRecipients: number; failedRecipients: number; noDeviceRecipients: number; targetDevices: number;
  acceptedDevices: number; failedDevices: number; openedCount: number; readCount: number;
};
type Recipient = { id: string; userName: string | null; userEmail: string | null; organizationName: string | null; organizationType: string | null; cityName: string | null; status: string; deviceCount: number; acceptedCount: number; failedCount: number; error: string | null; sentAt: string | null; openedAt: string | null; readAt: string | null };
type CampaignReport = { campaign: CampaignSummary; summary: CampaignSummary & { clickRate: number }; breakdown: { cities: Array<Record<string, unknown>>; clients: Array<Record<string, unknown>>; clientTypes: Array<Record<string, unknown>> }; recipients: Recipient[] };
type Preview = { recipientCount: number; registeredDevices: number; usersWithoutPush: number };

const selectStyle: React.CSSProperties = { height: 38, border: '1px solid var(--input-border)', borderRadius: 6, padding: '0 10px', background: 'var(--input-bg)', color: 'var(--input-color)', fontSize: 12, outline: 'none' };
const inputStyle: React.CSSProperties = { ...selectStyle, width: '100%' };
const formatDate = (date?: string | null) => fmtDateTime(date);
const localDateTime = () => {
  const date = new Date(Date.now() + 60 * 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function PushNotificationsPage() {
  const navigate = useNavigate();
  const { campaignId } = useParams<{ campaignId?: string }>();
  const { dark } = useTheme();
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = user?.role ?? 'viewer';
  const canCreate = can(role, 'push-notifications', 'add');
  const canCancel = can(role, 'push-notifications', 'edit');
  const canExport = can(role, 'push-notifications', 'export');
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
  const [openAudienceDropdown, setOpenAudienceDropdown] = useState<AudienceListKey | null>(null);
  const audienceDropdownsRef = useRef<HTMLDivElement>(null);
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
  const [exportingHistory, setExportingHistory] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [clientTypeFilter, setClientTypeFilter] = useState('all');
  const [engagementFilter, setEngagementFilter] = useState('all');
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const loadCampaigns = useCallback(async () => {
    try {
      const response = await api.get<CampaignSummary[]>('/push-notifications');
      setCampaigns(response.data);
    } catch { toast('Could not load push campaign history.', 'error'); }
    finally { setLoadingCampaigns(false); }
  }, [toast]);

  useEffect(() => { void loadCampaigns(); const timer = window.setInterval(() => { void loadCampaigns(); }, 15_000); return () => window.clearInterval(timer); }, [loadCampaigns]);

  useEffect(() => {
    if (!campaignId) { setSelectedReport(null); return; }
    let active = true;
    setSelectedReport(null);
    setReportLoading(true);
    api.get<CampaignReport>(`/push-notifications/${campaignId}/report`)
      .then(response => { if (active) setSelectedReport(response.data); })
      .catch(() => { if (active) toast('Could not load campaign report.', 'error'); })
      .finally(() => { if (active) setReportLoading(false); });
    return () => { active = false; };
  }, [campaignId, toast]);

  useEffect(() => {
    if (!composeOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) setComposeOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [composeOpen, saving]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!audienceDropdownsRef.current?.contains(event.target as Node) && !target?.closest('[data-audience-dropdown]')) setOpenAudienceDropdown(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenAudienceDropdown(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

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
  function toggleAllAudienceIds(key: 'cityIds' | 'clientIds' | 'userIds', visibleIds: string[], select: boolean) {
    const next = select ? [...new Set([...audience[key], ...visibleIds])] : [];
    setAudience(key === 'cityIds' ? { ...audience, cityIds: next, clientIds: [], userIds: [] }
      : key === 'clientIds' ? { ...audience, clientIds: next, userIds: [] }
        : { ...audience, userIds: next });
  }
  function changeOrganizationType(value: '' | 'b2b' | 'b2c') {
    setAudience({ ...audience, organizationType: value || undefined, clientIds: [], userIds: [] });
  }

  function refreshReport(displayId: number) {
    navigate(`/push-notifications/campaigns/${displayId}`);
  }

  async function createCampaign(event: FormEvent) {
    event.preventDefault();
    if (!canCreate) return;
    if (!preview || preview.recipientCount < 1) { toast('Choose an audience with at least one active client user.', 'error'); return; }
    if (sendMode === 'now' && !window.confirm(`Send “${subject.trim()}” to ${preview.recipientCount.toLocaleString()} client users now?`)) return;
    if (sendMode === 'scheduled' && !window.confirm(`Schedule this notification for ${fmtDateTime(new Date(scheduledAt))}?`)) return;
    setSaving(true);
    try {
      await api.post('/push-notifications', {
        subject: subject.trim(), body: body.trim(), target: audience,
        sendNow: sendMode === 'now', ...(sendMode === 'scheduled' ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
      });
      setSubject(''); setBody(''); setAudience({ mode: 'filters', cityIds: [], clientIds: [], userIds: [] }); setSendMode('now');
      toast(sendMode === 'now' ? 'Push campaign queued for sending.' : 'Push campaign scheduled.');
      setComposeOpen(false);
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

  async function exportCampaignHistory() {
    if (exportingHistory) return;
    setExportingHistory(true);
    try {
      const { data: exportCampaigns } = await api.get<CampaignSummary[]>('/push-notifications/export');
      const filteredIds = new Set(filteredCampaigns.map(campaign => campaign.id));
      const campaignsToExport = exportCampaigns.filter(campaign => filteredIds.has(campaign.id));
      if (!campaignsToExport.length) return;
      const rows: unknown[][] = [
        ['Campaign ID', 'Date', 'Time', 'Subject', 'Message', 'Status', 'Recipients', 'Push accepted recipients', 'No-device recipients', 'Failed recipients', 'Target devices', 'Accepted devices', 'Failed devices', 'Clicked', 'Read', 'Client type'],
        ...campaignsToExport.map(campaign => {
          const timestamp = campaign.completedAt ?? campaign.scheduledAt ?? campaign.createdAt;
          return [campaign.displayId, fmtDate(timestamp, 'Asia/Karachi'), formatTime(timestamp), campaign.subject, campaign.body, statusLabel(campaign.status), campaign.recipientCount, campaign.pushRecipients, campaign.noDeviceRecipients, campaign.failedRecipients, campaign.targetDevices, campaign.acceptedDevices, campaign.failedDevices, campaign.openedCount, campaign.readCount, campaign.target?.organizationType?.toUpperCase() ?? 'All'];
        }),
      ];
      downloadCsv(rows, `push-campaign-history-${fmtDate(new Date(), 'Asia/Karachi')}.csv`);
    } catch { toast('Could not export campaign history.', 'error'); }
    finally { setExportingHistory(false); }
  }

  async function downloadReport() {
    if (!selectedReport || exportingReport) return;
    setExportingReport(true);
    try {
      const response = await api.get<CampaignReport>(`/push-notifications/${selectedReport.campaign.displayId}/report/export`);
      const report = response.data;
      const campaign = report.campaign;
      const summary = report.summary;
      const rows = [
        ['Campaign summary'],
        ['Campaign ID', campaign.displayId], ['Subject', campaign.subject], ['Message', campaign.body], ['Status', statusLabel(campaign.status)],
        ['Campaign date', fmtDate(campaign.completedAt ?? campaign.scheduledAt ?? campaign.createdAt, 'Asia/Karachi')],
        ['Campaign time', formatTime(campaign.completedAt ?? campaign.scheduledAt ?? campaign.createdAt)],
        ['Recipients', summary.recipientCount], ['Push-accepted recipients', summary.pushRecipients], ['No-device recipients', summary.noDeviceRecipients],
        ['Failed recipients', summary.failedRecipients], ['Target devices', summary.targetDevices], ['Accepted devices', summary.acceptedDevices],
        ['Failed devices', summary.failedDevices], ['Clicked', summary.openedCount], ['Click rate', `${summary.clickRate}%`], ['Read', summary.readCount],
        [], ['Audience breakdown'], ['Dimension', 'Name', 'Recipients', 'Push accepted', 'Clicked', 'Read'],
        ...(['cities', 'clients', 'clientTypes'] as const).flatMap(key => report.breakdown[key].map(row => [row['label'] ?? key, row['name'] ?? 'Unassigned', row['recipients'] ?? 0, row['sent'] ?? 0, row['opened'] ?? 0, row['read'] ?? 0])),
        [], ['Recipient details'],
        ['User name', 'Email', 'Client', 'City', 'Client type', 'Push status', 'Devices', 'Accepted devices', 'Failed devices', 'Sent at', 'Clicked at', 'Read at', 'Error'],
        ...report.recipients.map(recipient => [recipient.userName ?? 'Client user', recipient.userEmail ?? '', recipient.organizationName ?? '', recipient.cityName ?? '', recipient.organizationType?.toUpperCase() ?? '', statusLabel(recipient.status), recipient.deviceCount, recipient.acceptedCount, recipient.failedCount, recipient.sentAt ? fmtDateTime(recipient.sentAt, 'Asia/Karachi') : '', recipient.openedAt ? fmtDateTime(recipient.openedAt, 'Asia/Karachi') : '', recipient.readAt ? fmtDateTime(recipient.readAt, 'Asia/Karachi') : '', recipient.error ?? '']),
      ];
      downloadCsv(rows, `push-campaign-${campaign.displayId}-report.csv`);
    } catch { toast('Could not export the full campaign report.', 'error'); }
    finally { setExportingReport(false); }
  }

  const fieldStyle: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 11.5, color: secondary, fontWeight: 600 };
  const cardStyle: React.CSSProperties = { background: surface, border: `1px solid ${border}`, borderRadius: 9, padding: 18 };
  const actionButton: React.CSSProperties = { height: 36, padding: '0 13px', display: 'inline-flex', alignItems: 'center', gap: 7, border: 0, borderRadius: 6, color: '#fff', background: '#dc2626', fontSize: 12, fontWeight: 600, cursor: saving ? 'wait' : 'pointer' };
  const filteredCampaigns = useMemo(() => campaigns.filter(campaign => {
    const searchable = `${campaign.subject} ${campaign.body}`.toLowerCase();
    if (searchText.trim() && !searchable.includes(searchText.trim().toLowerCase())) return false;
    if (statusFilter !== 'all' && campaign.status !== statusFilter) return false;
    if (clientTypeFilter !== 'all' && campaign.target?.organizationType !== clientTypeFilter) return false;
    if (engagementFilter === 'clicked' && !(campaign.openedCount > 0)) return false;
    if (engagementFilter === 'not_clicked' && campaign.openedCount > 0) return false;
    if (deliveryFilter === 'failed' && !(campaign.failedRecipients > 0 || campaign.failedDevices > 0)) return false;
    if (deliveryFilter === 'no_failed' && (campaign.failedRecipients > 0 || campaign.failedDevices > 0)) return false;
    if (dateRange?.from) {
      const eventDate = new Date(campaign.completedAt ?? campaign.scheduledAt ?? campaign.createdAt);
      if (Number.isNaN(eventDate.getTime()) || !isWithinInterval(eventDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to ?? dateRange.from) })) return false;
    }
    return true;
  }), [campaigns, searchText, statusFilter, clientTypeFilter, engagementFilter, deliveryFilter, dateRange]);
  const pagination = useTablePagination(filteredCampaigns, JSON.stringify([
    searchText, statusFilter, clientTypeFilter, engagementFilter, deliveryFilter,
    dateRange?.from?.getTime(), dateRange?.to?.getTime(),
  ]));
  const sentCampaigns = filteredCampaigns.filter(campaign => ['sent', 'partial'].includes(campaign.status)).length;
  const scheduledCampaigns = filteredCampaigns.filter(campaign => campaign.status === 'scheduled').length;
  const totalRecipients = filteredCampaigns.reduce((sum, campaign) => sum + (campaign.recipientCount ?? 0), 0);
  const totalClicks = filteredCampaigns.reduce((sum, campaign) => sum + (campaign.openedCount ?? 0), 0);
  const campaignClickRate = totalRecipients ? Math.round(totalClicks / totalRecipients * 100) : 0;
  const activeFilterCount = [statusFilter !== 'all', clientTypeFilter !== 'all', engagementFilter !== 'all', deliveryFilter !== 'all'].filter(Boolean).length;
  const clearFilters = () => { setDateRange(undefined); setSearchText(''); setStatusFilter('all'); setClientTypeFilter('all'); setEngagementFilter('all'); setDeliveryFilter('all'); };
  return <div>
    <style>{`@keyframes campaignBackdropIn{from{opacity:0}to{opacity:1}}@keyframes campaignComposeIn{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}.campaign-row:hover{background:${dark ? '#202020' : '#fafafa'}}`}</style>
    {campaignId
      ? <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '20px 24px 16px' }}><button type="button" aria-label="Back to campaigns" title="Back to campaigns" onClick={() => navigate('/push-notifications')} style={{ ...iconAction, height: 30, width: 30 }}><IconArrowLeft size={16} /></button><h1 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', margin: 0 }}>Campaign details</h1></div>
      : <PageHeader title="Mobile Push Notifications" action={canCreate ? <button type="button" onClick={() => setComposeOpen(true)} style={actionButton}><IconBellRinging size={15} />Compose notification</button> : undefined} />}
    <div style={{ padding: '0 24px 28px', display: 'grid', gap: 16 }}>
      {!campaignId && <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <MetricCard label="Total campaigns" value={filteredCampaigns.length} accent="#2563eb" icon={<IconBellRinging size={20} />} />
        <MetricCard label="Sent / partial" value={sentCampaigns} accent="#16a34a" icon={<IconSend size={20} />} />
        <MetricCard label="Scheduled" value={scheduledCampaigns} accent="#d97706" icon={<IconCalendarEvent size={20} />} />
        <MetricCard label="Recipients" value={totalRecipients.toLocaleString()} accent="#7c3aed" icon={<IconUsers size={20} />} />
        <MetricCard label="Clicks · rate" value={`${totalClicks.toLocaleString()} · ${campaignClickRate}%`} accent="#dc2626" icon={<IconClick size={20} />} />
      </div>
      {composeOpen && <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 9998, padding: 18, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.62)', animation: 'campaignBackdropIn .18s ease-out' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="compose-campaign-title" style={{ width: 'min(780px, 97vw)', maxHeight: 'min(900px, 94vh)', overflow: 'hidden', display: 'flex', flexDirection: 'column', border: `1px solid ${border}`, borderRadius: 12, background: surface, boxShadow: '0 24px 80px rgba(0,0,0,.32)', animation: 'campaignComposeIn .22s cubic-bezier(.2,.75,.25,1)' }}>
      <form onSubmit={createCampaign} style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flexShrink: 0, padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${border}` }}><div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><IconBellRinging size={18} color="#dc2626" /><strong id="compose-campaign-title" style={{ color: dark ? '#f5f5f5' : '#111', fontSize: 14 }}>Compose notification</strong></div><button type="button" aria-label="Close compose notification" onClick={() => setComposeOpen(false)} style={iconAction}><IconX size={16} /></button></div>
        <div style={{ overflowY: 'auto', padding: 18, display: 'grid', gap: 15 }}>
        <label style={fieldStyle}>Subject<input value={subject} onChange={event => setSubject(event.target.value)} maxLength={120} required placeholder="Notification subject" style={inputStyle} /></label>
        <label style={fieldStyle}>Message<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={5000} required rows={5} placeholder="Write the message that will appear in the app and push notification." style={{ ...inputStyle, height: 'auto', minHeight: 110, padding: 10, resize: 'vertical', lineHeight: 1.5 }} /><span style={{ textAlign: 'right', fontWeight: 400 }}>{body.length}/5,000</span></label>

        <div style={{ display: 'grid', gap: 9 }}>
          <div style={{ fontSize: 11.5, color: secondary, fontWeight: 600 }}>Audience</div>
          <label style={fieldStyle}>Client type<select aria-label="Client type" value={audience.organizationType ?? ''} onChange={event => changeOrganizationType(event.target.value as '' | 'b2b' | 'b2c')} style={inputStyle}><option value="">All client types</option><option value="b2b">B2B clients</option><option value="b2c">B2C clients</option></select></label>
          <div ref={audienceDropdownsRef} style={{ display: 'grid', gap: 8 }}>
            <SearchableMultiSelect id="cities" title="Cities" options={options.cities} selectedIds={audience.cityIds} search={citySearch} onSearch={setCitySearch} onToggle={id => toggleAudienceId('cityIds', id)} onToggleAll={(ids, select) => toggleAllAudienceIds('cityIds', ids, select)} open={openAudienceDropdown === 'cities'} onOpenChange={isOpen => setOpenAudienceDropdown(isOpen ? 'cities' : null)} getLabel={option => option.name} getDetail={option => option.cityName ?? ''} loading={optionsLoading} dark={dark} border={border} secondary={secondary} />
            <SearchableMultiSelect id="clients" title="Clients" options={options.clients} selectedIds={audience.clientIds} search={clientSearch} onSearch={setClientSearch} onToggle={id => toggleAudienceId('clientIds', id)} onToggleAll={(ids, select) => toggleAllAudienceIds('clientIds', ids, select)} open={openAudienceDropdown === 'clients'} onOpenChange={isOpen => setOpenAudienceDropdown(isOpen ? 'clients' : null)} getLabel={option => option.name} getDetail={option => `${option.organizationType?.toUpperCase() ?? 'Client'} · ${option.cityName ?? 'No city'} · ${option.userCount ?? 0} users`} loading={optionsLoading} dark={dark} border={border} secondary={secondary} />
            <SearchableMultiSelect id="users" title="Users" options={options.users} selectedIds={audience.userIds} search={userSearch} onSearch={setUserSearch} onToggle={id => toggleAudienceId('userIds', id)} onToggleAll={(ids, select) => toggleAllAudienceIds('userIds', ids, select)} open={openAudienceDropdown === 'users'} onOpenChange={isOpen => setOpenAudienceDropdown(isOpen ? 'users' : null)} getLabel={option => [option.firstName, option.lastName].filter(Boolean).join(' ') || option.email || 'Client user'} getDetail={option => `${option.email ?? ''} · ${option.organizationName ?? 'Client'} · ${option.cityName ?? 'No city'}`} loading={optionsLoading} truncated={options.truncated} dark={dark} border={border} secondary={secondary} />
          </div>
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
        {!canCreate && <div style={{ color: secondary, fontSize: 11 }}>You have read-only access to campaigns.</div>}
        </div>
        <div style={{ flexShrink: 0, padding: '12px 18px', borderTop: `1px solid ${border}`, display: 'flex', justifyContent: 'flex-end' }}><button type="submit" disabled={!canCreate || saving || previewLoading || !preview?.recipientCount || !subject.trim() || !body.trim()} style={{ ...actionButton, justifyContent: 'center', opacity: !canCreate || saving || previewLoading || !preview?.recipientCount ? 0.55 : 1 }}><IconSend size={15} />{saving ? 'Saving…' : sendMode === 'now' ? 'Send push notification' : 'Schedule notification'}</button></div>
      </form>
      </div>
      </div>}

      <div style={{ ...cardStyle, padding: 0, overflow: 'visible' }}>
        <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${border}` }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, color: dark ? '#f5f5f5' : '#111', fontSize: 13, fontWeight: 600 }}><IconCalendarEvent size={16} color="#dc2626" />Campaign history</div><div style={{ display: 'flex', gap: 6 }}>{canExport && <button type="button" onClick={() => void exportCampaignHistory()} disabled={!filteredCampaigns.length || exportingHistory} title="Export filtered campaign history" aria-label="Export campaign history CSV" style={{ ...iconAction, width: 'auto', padding: '0 8px', gap: 5, opacity: filteredCampaigns.length && !exportingHistory ? 1 : 0.5 }}><IconDownload size={14} />{exportingHistory ? 'Exporting…' : 'CSV'}</button>}<button type="button" onClick={() => void loadCampaigns()} aria-label="Refresh campaign history" style={iconAction}><IconRefresh size={15} /></button></div></div>
        <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, borderBottom: `1px solid ${border}` }}>
          <label style={{ position: 'relative', flex: '1 1 220px', maxWidth: 360 }}><IconSearch size={15} style={{ position: 'absolute', left: 9, top: 10, color: secondary }} /><input aria-label="Search campaigns" value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Search subject or message" style={{ ...inputStyle, paddingLeft: 30 }} /></label>
          <DateRangePicker value={dateRange} onChange={setDateRange} placeholder="Campaign date" />
          <button type="button" onClick={() => setShowAdvancedFilters(value => !value)} style={{ ...selectStyle, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}><IconFilter size={14} />Advanced filters{activeFilterCount ? ` · ${activeFilterCount}` : ''}<IconChevronDown size={13} /></button>
          {(dateRange?.from || searchText || activeFilterCount > 0) && <button type="button" onClick={clearFilters} style={{ ...iconAction, width: 'auto', padding: '0 9px' }}>Clear filters</button>}
        </div>
        {showAdvancedFilters && <div style={{ padding: '0 14px 13px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 8 }}>
          <label style={filterLabel}>Status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} style={filterSelect}><option value="all">All statuses</option>{['scheduled','queued','sending','sent','partial','failed','cancelled'].map(status => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>
          <label style={filterLabel}>Client type<select value={clientTypeFilter} onChange={event => setClientTypeFilter(event.target.value)} style={filterSelect}><option value="all">All client types</option><option value="b2b">B2B</option><option value="b2c">B2C</option></select></label>
          <label style={filterLabel}>Engagement<select value={engagementFilter} onChange={event => setEngagementFilter(event.target.value)} style={filterSelect}><option value="all">All campaigns</option><option value="clicked">With clicks</option><option value="not_clicked">No clicks</option></select></label>
          <label style={filterLabel}>Delivery<select value={deliveryFilter} onChange={event => setDeliveryFilter(event.target.value)} style={filterSelect}><option value="all">All outcomes</option><option value="failed">Has failures</option><option value="no_failed">No failures</option></select></label>
        </div>}
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 1160, borderCollapse: 'collapse', fontSize: 11.5 }}><thead><tr style={{ background: dark ? '#202020' : '#f8fafc', color: secondary, textAlign: 'left' }}>{['Campaign ID', 'Date', 'Time', 'Subject', 'Message', 'Status', 'Recipients', 'Clicked', ''].map(title => <th key={title || 'actions'} style={compactTh}>{title}</th>)}</tr></thead><tbody>
          {loadingCampaigns ? <tr><td colSpan={9} style={{ padding: 22, color: secondary }}>Loading campaigns…</td></tr> : filteredCampaigns.length ? pagination.pagedItems.map(campaign => { const campaignTime = campaign.completedAt ?? campaign.scheduledAt ?? campaign.createdAt; return <tr className="campaign-row" key={campaign.id} style={{ borderTop: `1px solid ${border}`, color: dark ? '#eee' : '#222' }}>
            <td style={{ ...compactTd, whiteSpace: 'nowrap', fontWeight: 650 }}>{campaign.displayId}</td><td style={{ ...compactTd, whiteSpace: 'nowrap' }}>{fmtDate(campaignTime, 'Asia/Karachi')}</td><td style={{ ...compactTd, whiteSpace: 'nowrap' }}>{formatTime(campaignTime)}</td><td title={campaign.subject} style={{ ...compactTd, minWidth: 160, maxWidth: 220, fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{campaign.subject}</td><td title={campaign.body} style={{ ...compactTd, minWidth: 220, maxWidth: 360, color: secondary }}><div style={{ overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical' }}>{campaign.body}</div></td><td style={compactTd}><StatusLabel status={campaign.status} title={campaignStatusDetail(campaign)} /></td><td style={compactTd}>{(campaign.recipientCount ?? 0).toLocaleString()}</td><td style={compactTd}>{(campaign.openedCount ?? 0).toLocaleString()}</td>
            <td style={{ ...compactTd, whiteSpace: 'nowrap' }}><button type="button" title="View campaign details" onClick={() => refreshReport(campaign.displayId)} style={iconAction}><IconEye size={15} /></button>{campaign.status === 'scheduled' && canCancel && <button type="button" title="Cancel scheduled notification" onClick={() => void cancelCampaign(campaign)} style={{ ...iconAction, marginLeft: 5, color: '#dc2626' }}><IconX size={15} /></button>}</td>
          </tr>; }) : <tr><td colSpan={9} style={{ padding: 25, textAlign: 'center', color: secondary }}>No campaigns match these filters.</td></tr>}
        </tbody></table></div>
        {!loadingCampaigns && <TablePagination page={pagination.page} pageSize={pagination.pageSize} total={filteredCampaigns.length} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} />}
      </div>

      </>}
      {campaignId && (reportLoading ? <div style={{ ...cardStyle, color: secondary }}>Loading campaign details…</div> : selectedReport ? <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, borderBottom: `1px solid ${border}` }}><div style={{ minWidth: 0 }}><div style={{ color: dark ? '#f5f5f5' : '#111', fontSize: 14, fontWeight: 650 }}>{selectedReport.campaign.subject}</div><div style={{ marginTop: 5 }}><StatusLabel status={selectedReport.campaign.status} title={campaignStatusDetail(selectedReport.campaign)} /></div><div style={{ color: dark ? '#ddd' : '#444', fontSize: 12, lineHeight: 1.5, marginTop: 10, whiteSpace: 'pre-wrap' }}>{selectedReport.campaign.body}</div><div style={{ color: secondary, fontSize: 10.5, marginTop: 8 }}>Campaign details · {formatDate(selectedReport.campaign.completedAt ?? selectedReport.campaign.scheduledAt ?? selectedReport.campaign.createdAt)}</div></div>{canExport && <button type="button" disabled={exportingReport} onClick={() => void downloadReport()} style={{ ...iconAction, width: 'auto', padding: '0 9px', gap: 5, flexShrink: 0, opacity: exportingReport ? 0.6 : 1 }}><IconDownload size={14} />{exportingReport ? 'Exporting…' : 'Export full report'}</button>}</div>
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
            <TableCard style={{ padding: 0 }} maxHeight="330px"><table style={{ width: '100%', minWidth: 1120, borderCollapse: 'collapse', fontSize: 11 }}><thead><tr style={{ position: 'sticky', top: 0, background: dark ? '#202020' : '#f8fafc', color: secondary, zIndex: 1 }}><th style={th}>User name</th><th style={th}>Email</th><th style={th}>Client</th><th style={th}>City</th><th style={th}>Client type</th><th style={th}>Push status</th><th style={th}>Devices</th><th style={th}>Accepted</th><th style={th}>Failed</th><th style={th}>Clicked</th><th style={th}>Read</th><th style={th}>Error</th></tr></thead><tbody>{selectedReport.recipients.map(recipient => <tr key={recipient.id} style={{ borderTop: `1px solid ${border}`, color: dark ? '#eee' : '#222' }}><td style={td}>{recipient.userName ?? 'Client user'}</td><td style={td}>{recipient.userEmail ?? '—'}</td><td style={td}>{recipient.organizationName ?? '—'}</td><td style={td}>{recipient.cityName ?? '—'}</td><td style={td}>{recipient.organizationType?.toUpperCase() ?? '—'}</td><td style={td}>{statusLabel(recipient.status)}</td><td style={td}>{recipient.deviceCount}</td><td style={td}>{recipient.acceptedCount}</td><td style={td}>{recipient.failedCount}</td><td style={td}>{recipient.openedAt ? formatDate(recipient.openedAt) : 'No'}</td><td style={td}>{recipient.readAt ? formatDate(recipient.readAt) : 'No'}</td><td style={{ ...td, minWidth: 180 }}>{recipient.error ?? '—'}</td></tr>)}</tbody></table></TableCard>
          </>}
        </div> : <div style={{ ...cardStyle, color: secondary }}>Campaign details are unavailable.</div>)}
    </div>
  </div>;
}

const iconAction: React.CSSProperties = { height: 29, width: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text2)', background: 'transparent', cursor: 'pointer', fontSize: 11 };
const th: React.CSSProperties = { padding: '9px 10px', textAlign: 'left', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '9px 10px', verticalAlign: 'top' };
const compactTh: React.CSSProperties = { ...th, padding: '7px 8px' };
const compactTd: React.CSSProperties = { ...td, padding: '5px 8px', verticalAlign: 'middle' };
const filterLabel: React.CSSProperties = { display: 'grid', gap: 5, color: 'var(--text2)', fontSize: 10.5, fontWeight: 600 };
const filterSelect: React.CSSProperties = { ...selectStyle, width: '100%', height: 34 };
function formatTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true }).format(date);
}
function statusLabel(status: string) { return ({ scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', partial: 'Partially sent', failed: 'Failed', cancelled: 'Cancelled', queued: 'Queued', no_device: 'No app device' } as Record<string, string>)[status] ?? status; }
function campaignStatusDetail(campaign: CampaignSummary) {
  if (campaign.status !== 'partial') return undefined;
  const reasons = [
    campaign.noDeviceRecipients ? `${campaign.noDeviceRecipients} recipient(s) had no registered push device` : '',
    campaign.failedDevices ? `${campaign.failedDevices} device push(es) were not accepted` : '',
  ].filter(Boolean).join('; ');
  return `At least one push was accepted, but not every target device accepted it${reasons ? `: ${reasons}` : ''}. Expo acceptance does not confirm that a push reached the handset. In-app inbox notifications remain available.`;
}
function downloadCsv(rows: unknown[][], filename: string) {
  const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function StatusLabel({ status, title }: { status: string; title?: string }) {
  const color = status === 'sent' ? '#16a34a' : status === 'partial' ? '#d97706' : status === 'failed' || status === 'cancelled' ? '#dc2626' : '#6b7280';
  return <span title={title} style={{ display: 'inline-block', paddingLeft: 7, borderLeft: `2px solid ${color}`, color, whiteSpace: 'nowrap' }}>{statusLabel(status)}</span>;
}
function Metric({ label, value, secondary, border }: { label: string; value: string | number; secondary: string; border: string }) { return <div style={{ padding: '9px 10px', border: `1px solid ${border}`, borderRadius: 6, minWidth: 0 }}><div style={{ color: secondary, fontSize: 9.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div><div style={{ color: 'var(--text)', fontSize: 14, fontWeight: 700, marginTop: 4 }}>{value}</div></div>; }
function Breakdown({ title, rows, secondary }: { title: string; rows: Array<Record<string, unknown>>; secondary: string }) { return <div style={{ padding: 9, border: '1px solid var(--border)', borderRadius: 6, minWidth: 0 }}><div style={{ color: secondary, fontSize: 10, fontWeight: 700, marginBottom: 6 }}>{title}</div>{rows.slice(0, 4).map((row, index) => <div key={`${String(row['name'])}-${index}`} style={{ color: 'var(--text)', fontSize: 10, display: 'flex', justifyContent: 'space-between', gap: 4, marginTop: 4 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(row['name'])}</span><span style={{ color: secondary, flexShrink: 0 }}>{String(row['sent'] ?? 0)}/{String(row['recipients'] ?? 0)} · {String(row['opened'] ?? 0)} click</span></div>)}{!rows.length && <div style={{ color: secondary, fontSize: 10 }}>No data</div>}</div>; }

function SearchableMultiSelect({ id, title, options, selectedIds, search, onSearch, onToggle, onToggleAll, open, onOpenChange, getLabel, getDetail, loading, truncated, dark, border, secondary }: {
  id: AudienceListKey; title: string; options: AudienceOption[]; selectedIds: string[]; search: string; onSearch: (value: string) => void; onToggle: (id: string) => void;
  onToggleAll: (ids: string[], select: boolean) => void; open: boolean; onOpenChange: (open: boolean) => void;
  getLabel: (option: AudienceOption) => string; getDetail: (option: AudienceOption) => string; loading: boolean; truncated?: boolean;
  dark: boolean; border: string; secondary: string;
}) {
  const visibleIds = options.map(option => option.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(optionId => selectedIds.includes(optionId));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [panelPosition, setPanelPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const positionPanel = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = Math.max(180, Math.min(340, window.innerHeight - 24));
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - Math.max(260, rect.width) - 12));
      const width = Math.min(Math.max(260, rect.width), window.innerWidth - 24);
      const top = rect.bottom + maxHeight + 8 > window.innerHeight ? Math.max(12, rect.top - maxHeight - 6) : rect.bottom + 6;
      setPanelPosition({ top, left, width, maxHeight });
    };
    positionPanel();
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    return () => {
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
    };
  }, [open]);
  return <div style={{ position: 'relative', color: 'var(--input-color)' }}>
    <button ref={triggerRef} type="button" data-audience-dropdown={id} aria-expanded={open} aria-controls={`audience-${id}-options`} onClick={() => onOpenChange(!open)} style={{ ...selectStyle, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: 'pointer' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: selectedIds.length ? '#dc2626' : secondary, flexShrink: 0 }}>
        {selectedIds.length ? `${selectedIds.length} selected` : 'All'} <IconChevronDown size={14} />
      </span>
    </button>
    {open && panelPosition && createPortal(<div data-audience-dropdown={id} id={`audience-${id}-options`} style={{ position: 'fixed', zIndex: 10001, top: panelPosition.top, left: panelPosition.left, width: panelPosition.width, maxHeight: panelPosition.maxHeight, padding: 8, display: 'grid', gridTemplateRows: 'auto auto minmax(0,1fr)', gap: 7, border: `1px solid ${border}`, borderRadius: 7, background: dark ? '#1c1c1c' : '#fff', boxShadow: '0 12px 28px rgba(0,0,0,0.16)' }}>
      <input autoComplete="off" value={search} onChange={event => onSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} style={inputStyle} />
      <button type="button" disabled={!options.length || loading} onClick={() => onToggleAll(visibleIds, !allVisibleSelected)} style={{ justifySelf: 'start', padding: '4px 2px', border: 0, background: 'transparent', color: '#dc2626', fontSize: 11, fontWeight: 600, cursor: !options.length || loading ? 'not-allowed' : 'pointer', opacity: !options.length || loading ? 0.55 : 1 }}>
        {allVisibleSelected ? 'Deselect all' : 'Select all shown'}
      </button>
      <div style={{ maxHeight: Math.max(90, panelPosition.maxHeight - 105), overflowY: 'auto' }}>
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
    </div>, document.body)}
  </div>;
}
