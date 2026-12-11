import { useEffect, useState, FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { PlusIcon as IconPlus, PencilSimpleIcon as IconEdit, TrashIcon as IconTrash, MapPinIcon as IconMapPin, BellRingingIcon as IconBellRinging, GlobeHemisphereWestIcon as IconWorld, DeviceMobileIcon as IconDeviceMobile } from '@phosphor-icons/react';
import TableCard from '../components/TableCard';
import type { UserRole } from '@yotrack/types';
import api from '../api/client';
import { fmtDate } from '../utils/date';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import SkeletonTable from '../components/SkeletonTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormField, { inputStyle, selectStyle, FormActions } from '../components/FormField';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import NotificationSoundsPage from './NotificationSoundsPage';
import WebsiteSettingsPanel from './WebsiteSettingsPanel';
import AppSettingsPanel from './AppSettingsPanel';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import { readAdminAlertNotifications, writeAdminAlertNotifications } from '../utils/admin-alert-notifications';

interface City { id: string; displayId: number; name: string; province: string | null; isActive: boolean; createdAt: string; }

type Tab = 'cities' | 'notifications' | 'website' | 'app-launch';

const empty = { name: '', province: '', isActive: true };

export default function SettingsPage() {
  const { dark } = useTheme();
  const { user } = useAuth();
  const location = useLocation();
  const role = (user?.role ?? 'viewer') as UserRole;
  const { can } = useInternalRolePerms();
  const canViewCities = can(role, 'settings.cities', 'view');
  const canViewSounds = can(role, 'notification-sounds', 'view');
  const canViewWebsite = can(role, 'settings.website', 'view');
  const canViewApp = can(role, 'settings.app', 'view');
  const canAddCity = can(role, 'settings.cities', 'add');
  const canEditCity = can(role, 'settings.cities', 'edit');
  const canDeleteCity = can(role, 'settings.cities', 'delete');
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (location.pathname.endsWith('/notifications') && canViewSounds) return 'notifications';
    if (canViewCities) return 'cities';
    if (canViewSounds) return 'notifications';
    if (canViewWebsite) return 'website';
    return 'app-launch';
  });

  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<City | null>(null);
  const [form, setForm] = useState<{ name: string; province: string; isActive: boolean }>(empty);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<City | null>(null);
  const [deletingId, setDeletingId] = useState(false);
  const [adminBrowserAlerts, setAdminBrowserAlerts] = useState(() => readAdminAlertNotifications(user?.id));
  const [confirmAdminBrowserAlerts, setConfirmAdminBrowserAlerts] = useState(false);
  const [browserAlertsError, setBrowserAlertsError] = useState('');

  useEffect(() => setAdminBrowserAlerts(readAdminAlertNotifications(user?.id)), [user?.id]);

  const enableAdminBrowserAlerts = async () => {
    setBrowserAlertsError('');
    if (typeof Notification === 'undefined') {
      setBrowserAlertsError('This browser does not support notifications.');
      setConfirmAdminBrowserAlerts(false);
      return;
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') {
      setBrowserAlertsError('Browser notification permission was not granted. The setting remains off.');
      setConfirmAdminBrowserAlerts(false);
      return;
    }
    if (!user?.id) return;
    writeAdminAlertNotifications(user.id, true);
    setAdminBrowserAlerts(true);
    setConfirmAdminBrowserAlerts(false);
  };

  const disableAdminBrowserAlerts = () => {
    if (!user?.id) return;
    writeAdminAlertNotifications(user.id, false);
    setAdminBrowserAlerts(false);
  };

  const load = () => api.get<City[]>('/cities').then(r => setCities(r.data)).catch(() => {}).finally(() => setLoading(false));
  useEffect(() => {
    if (!canViewCities) { setLoading(false); return; }
    void api.get<City[]>('/cities').then(r => setCities(r.data)).catch(() => {}).finally(() => setLoading(false));
  }, [canViewCities]);

  const openAdd = () => { setEditing(null); setForm(empty); setModal(true); };
  const openEdit = (c: City) => { setEditing(c); setForm({ name: c.name, province: c.province ?? '', isActive: c.isActive }); setModal(true); };
  const closeModal = () => { setModal(false); setEditing(null); };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, province: form.province || null };
      if (editing) await api.patch(`/cities/${editing.id}`, payload);
      else await api.post('/cities', payload);
      await load(); closeModal();
    } catch {} finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleting) return; setDeletingId(true);
    try {
      await api.delete(`/cities/${deleting.id}`);
      setCities(c => c.filter(x => x.id !== deleting.id)); setDeleting(null);
    } catch {} finally { setDeletingId(false); }
  };

  const TABS = [
    ...(canViewCities ? [{ key: 'cities' as const, label: 'Cities', icon: IconMapPin }] : []),
    ...(canViewSounds ? [{ key: 'notifications' as const, label: 'Alert Notifications', icon: IconBellRinging }] : []),
    ...(canViewWebsite ? [{ key: 'website' as const, label: 'Website Settings', icon: IconWorld }] : []),
    ...(canViewApp ? [{ key: 'app-launch' as const, label: 'App Settings', icon: IconDeviceMobile }] : []),
  ];
  useEffect(() => {
    if (!TABS.some(tab => tab.key === activeTab)) setActiveTab(TABS[0]?.key ?? 'cities');
  }, [activeTab, canViewCities, canViewSounds, canViewWebsite, canViewApp]);

  const activeTabLabel = TABS.find(t => t.key === activeTab)?.label ?? '';

  return (
    <div>
      <PageHeader title="Settings" action={
        activeTab === 'cities' && canAddCity ? (
          <button onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 12.5, fontWeight: 500, cursor: 'pointer' }}>
            <IconPlus size={13} /> Add City
          </button>
        ) : undefined
      } />

      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 20px', fontSize: 12, color: 'var(--text-muted)' }}>
        <span style={{ color: 'var(--muted)' }}>Settings</span>
        <span style={{ color: 'var(--muted)', fontSize: 14 }}>›</span>
        <span style={{ color: '#dc2626', fontWeight: 500 }}>{activeTabLabel}</span>
      </div>

      <div style={{ display: 'flex', height: 'calc(100vh - 130px)' }}>
        {/* Left panel */}
        <div style={{ width: 220, flexShrink: 0, borderRight: `1px solid ${dark ? '#2a2a2a' : 'var(--border)'}`, overflowY: 'auto' }}>
          <div style={{ padding: '10px 16px 6px', fontSize: 10, fontWeight: 700, color: '#bbb', textTransform: 'uppercase', letterSpacing: 1 }}>
            Configuration
          </div>
          {TABS.map(tab => {
            const on = activeTab === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                role="tab"
                aria-selected={on}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 16px', border: 0, textAlign: 'left', cursor: 'pointer',
                  background: on ? 'rgba(220,38,38,0.06)' : 'transparent',
                  borderLeft: `3px solid ${on ? '#dc2626' : 'transparent'}`,
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => { if (!on) e.currentTarget.style.background = dark ? 'rgba(255,255,255,0.04)' : 'var(--bg2)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = on ? 'rgba(220,38,38,0.06)' : 'transparent'; }}
              >
                <Icon size={15} color={on ? '#dc2626' : '#bbb'} />
                <div style={{ fontSize: 13, fontWeight: on ? 600 : 400, color: on ? '#dc2626' : 'var(--text)' }}>{tab.label}</div>
              </button>
            );
          })}
        </div>

        {/* Right panel */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {activeTab === 'notifications' && canViewSounds && <>
            <div style={{ margin: '20px 24px 0', padding: 16, border: `1px solid ${dark ? '#2a2a2a' : '#e5e7eb'}`, borderRadius: 8, background: dark ? '#1a1a1a' : '#fff', maxWidth: 1052 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>Client Alert Notifications</div>
                  <div style={{ marginTop: 4, color: 'var(--text2)', fontSize: 12, lineHeight: 1.5 }}>When enabled, show browser popups for client alerts that have browser notifications enabled. This preference is saved for your account on this browser.</div>
                  {browserAlertsError && <div role="alert" style={{ marginTop: 7, color: '#dc2626', fontSize: 11.5 }}>{browserAlertsError}</div>}
                </div>
                <button type="button" role="switch" aria-checked={adminBrowserAlerts} onClick={() => adminBrowserAlerts ? disableAdminBrowserAlerts() : setConfirmAdminBrowserAlerts(true)} style={{ flexShrink: 0, width: 98, height: 34, border: 0, borderRadius: 18, background: adminBrowserAlerts ? '#dc2626' : (dark ? '#3a3a3a' : '#d1d5db'), color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  {adminBrowserAlerts ? 'On' : 'Off'}
                </button>
              </div>
            </div>
            <NotificationSoundsPage embedded />
          </>}
          {activeTab === 'website' && canViewWebsite && <WebsiteSettingsPanel />}
          {activeTab === 'app-launch' && canViewApp && <AppSettingsPanel />}
          {activeTab === 'cities' && (
            loading ? <SkeletonTable cols={6} /> : (
              <TableCard>
                <table>
                  <thead>
                    <tr>
                      {['ID', 'City Name', 'Province', 'Status', 'Created', ''].map(h => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cities.map(c => (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--border2)' }}>
                        <td style={{ color: 'var(--muted)' }}>{c.displayId}</td>
                        <td style={{ fontWeight: 500 }}>{c.name}</td>
                        <td style={{ color: 'var(--text2)' }}>{c.province ?? '—'}</td>
                        <td style={{ color: c.isActive ? '#16a34a' : 'var(--muted)' }}>{c.isActive ? 'Active' : 'Inactive'}</td>
                        <td style={{ color: 'var(--muted)' }}>{fmtDate(c.createdAt)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            {canEditCity && <button onClick={() => openEdit(c)} className="tbl-action"><IconEdit size={14} /></button>}
                            {canDeleteCity && <button onClick={() => setDeleting(c)} className="tbl-action danger"><IconTrash size={14} /></button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!cities.length && <tr><td colSpan={6} style={{ padding: '40px 16px', textAlign: 'center', color: '#ccc' }}>No cities added yet</td></tr>}
                  </tbody>
                </table>
              </TableCard>
            )
          )}
        </div>
      </div>

      <Modal open={modal} title={editing ? 'Edit City' : 'Add City'} onClose={closeModal}>
        <form onSubmit={handleSubmit}>
          <FormField label="City Name *">
            <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Lahore" style={inputStyle}
              onFocus={e => { e.currentTarget.style.borderColor = '#dc2626'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(220,38,38,0.1)'; }}
              onBlur={e => { e.currentTarget.style.borderColor = '#e8e8e8'; e.currentTarget.style.boxShadow = 'none'; }} />
          </FormField>
          <FormField label="Province">
            <input value={form.province} onChange={e => setForm(f => ({ ...f, province: e.target.value }))}
              placeholder="e.g. Punjab" style={inputStyle}
              onFocus={e => { e.currentTarget.style.borderColor = '#dc2626'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(220,38,38,0.1)'; }}
              onBlur={e => { e.currentTarget.style.borderColor = '#e8e8e8'; e.currentTarget.style.boxShadow = 'none'; }} />
          </FormField>
          <FormField label="Status">
            <select value={String(form.isActive)} onChange={e => setForm(f => ({ ...f, isActive: e.target.value === 'true' }))} style={selectStyle}>
              <option value="true">Active</option><option value="false">Inactive</option>
            </select>
          </FormField>
          <FormActions onClose={closeModal} loading={saving} submitLabel={editing ? 'Update' : 'Create'} />
        </form>
      </Modal>

      <Modal open={confirmAdminBrowserAlerts} title="Enable Client Alert Notifications" onClose={() => setConfirmAdminBrowserAlerts(false)} width={440}>
        <p style={{ margin: '0 0 20px', color: 'var(--text2)', fontSize: 13, lineHeight: 1.6 }}>
          You will receive browser popups for client alerts with browser notifications enabled. These alerts may include repeated events from active client vehicles. You can turn notifications off here at any time.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={() => setConfirmAdminBrowserAlerts(false)} style={{ padding: '7px 14px', border: '1px solid var(--input-border)', borderRadius: 7, background: 'var(--input-bg)', color: 'var(--text2)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={() => void enableAdminBrowserAlerts()} style={{ padding: '7px 14px', border: 0, borderRadius: 7, background: '#dc2626', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Turn On Notifications</button>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleting} title="Delete City"
        message={`Delete city "${deleting?.name}"? This cannot be undone.`}
        onConfirm={handleDelete} onClose={() => setDeleting(null)} loading={deletingId} />
    </div>
  );
}

