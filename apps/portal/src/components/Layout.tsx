import { useState, useRef, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { BellIcon as IconBell, MapTrifoldIcon as IconMap2, MapPinIcon as IconMapPin, ChartBarIcon as IconChartBar, SignOutIcon as IconLogout, CaretDownIcon as IconChevronDown, PulseIcon as IconActivity, UsersIcon as IconUsers, WrenchIcon as IconTool, CpuIcon as IconCpu, ShareNetworkIcon as IconShare, SquaresFourIcon as IconLayoutDashboard, MapTrifoldIcon as IconMap, LightningIcon as IconBolt, CarIcon as IconCar } from '@phosphor-icons/react';
import { useAuth } from '../contexts/AuthContext';
import { usePortalPanel } from '../contexts/PortalPanelContext';
import { usePortalPerms } from '../contexts/PortalPermsContext';
import api from '../api/client';

interface AlertBrowserNotification {
  id: string; triggeredAt: string; alertName: string; alertType: string;
  vehiclePlate: string | null; imei: string; webPush: boolean;
}

function PanelButton({
  label, icon: Icon, panelKey, badge,
}: {
  label: string; icon: React.ElementType;
  panelKey: 'alerts' | 'geofences' | 'pois' | 'reports' | 'behavior' | 'users' | 'maintenance' | 'device-health' | 'share-links' | 'command-center';
  badge?: number;
}) {
  const { activePanel, openPanel } = usePortalPanel();
  const navigate = useNavigate();
  const location = useLocation();
  const active = activePanel === panelKey;
  const open = () => {
    openPanel(panelKey);
    if (location.pathname !== '/map') navigate('/map');
  };
  return (
    <button
      onClick={open}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '5px 9px', borderRadius: 6, border: 'none',
        background: active ? 'rgba(220,38,38,0.08)' : 'transparent',
        color: active ? '#dc2626' : '#777',
        fontWeight: active ? 600 : 400,
        fontSize: 12.5, whiteSpace: 'nowrap', cursor: 'pointer',
        transition: 'color 0.13s, background 0.13s', position: 'relative',
      }}
      onMouseEnter={e => { if (!active) { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.background = 'rgba(220,38,38,0.06)'; } }}
      onMouseLeave={e => { if (!active) { e.currentTarget.style.color = ''; e.currentTarget.style.background = ''; } }}
    >
      <Icon size={14} strokeWidth={1.9} style={{ flexShrink: 0 }} />
      {label}
      {badge != null && badge > 0 && (
        <span style={{
          position: 'absolute', top: 1, right: 1,
          background: '#dc2626', color: '#fff', fontSize: 8.5, fontWeight: 700,
          padding: '1px 4px', borderRadius: 6, lineHeight: 1.4,
        }}>{badge > 99 ? '99+' : badge}</span>
      )}
    </button>
  );
}

function NavButton({ label, icon: Icon, to, active }: { label: string; icon: React.ElementType; to: string; active: boolean }) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(to)}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '5px 9px', borderRadius: 6, border: 'none',
        background: active ? 'rgba(220,38,38,0.08)' : 'transparent',
        color: active ? '#dc2626' : '#777',
        fontWeight: active ? 600 : 400,
        fontSize: 12.5, whiteSpace: 'nowrap', cursor: 'pointer',
        transition: 'color 0.13s, background 0.13s',
      }}
      onMouseEnter={e => { if (!active) { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.background = 'rgba(220,38,38,0.06)'; } }}
      onMouseLeave={e => { if (!active) { e.currentTarget.style.color = ''; e.currentTarget.style.background = ''; } }}
    >
      <Icon size={14} strokeWidth={1.9} style={{ flexShrink: 0 }} />
      {label}
    </button>
  );
}

export default function Layout() {
  const { user, logout, isImpersonating, exitImpersonation } = useAuth();
  const { canDo } = usePortalPerms();
  const { openPanel, activePanel } = usePortalPanel();
  const activePanelRef = useRef(activePanel);
  activePanelRef.current = activePanel;
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const handler = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [profileOpen]);

  useEffect(() => {
    if (!user || !canDo('alerts', 'view') || typeof Notification === 'undefined') return;
    let initialized = false;
    let cursor = 0;
    const seen = new Set<string>();
    let stopped = false;
    const poll = async () => {
      try {
        const { data } = await api.get<AlertBrowserNotification[]>('/alerts/logs?limit=500');
        if (stopped) return;
        const rows = [...data].sort((a, b) => new Date(a.triggeredAt).getTime() - new Date(b.triggeredAt).getTime());
        if (!initialized) {
          initialized = true;
          cursor = rows.length ? Math.max(...rows.map(row => new Date(row.triggeredAt).getTime())) : Date.now();
          return;
        }
        for (const row of rows) {
          const at = new Date(row.triggeredAt).getTime();
          if (at < cursor || seen.has(row.id)) continue;
          seen.add(row.id);
          if (!row.webPush || Notification.permission !== 'granted') continue;
          const notice = new Notification(row.alertName, {
            body: `${row.vehiclePlate || row.imei} · ${row.alertType.replaceAll('_', ' ')}`,
            tag: row.id,
          });
          notice.onclick = () => {
            window.focus();
            if (activePanelRef.current !== 'alerts') openPanel('alerts');
            navigate('/map');
            notice.close();
          };
        }
        cursor = Math.max(cursor, ...rows.map(row => new Date(row.triggeredAt).getTime()));
        if (seen.size > 1000) seen.clear();
      } catch { /* The API enforces alert and vehicle access. Retry on the next poll. */ }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 15_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [user?.id, canDo, openPanel, navigate]);

  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };

  const firstName = user?.firstName || '';
  const lastName = user?.lastName || '';
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || user?.email || 'User';
  const initials = (firstName[0] || user?.email?.[0] || 'U').toUpperCase();
  const orgName = user?.organizationName || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {isImpersonating && (
        <div role="status" style={{
          minHeight: 38, boxSizing: 'border-box', padding: '7px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          background: '#fff5f5', borderBottom: '1px solid #fecaca', color: '#7f1d1d',
          fontSize: 12.5, flexShrink: 0,
        }}>
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Support session <span style={{ color: '#b91c1c' }}>·</span> Viewing as {displayName}{orgName ? ` · ${orgName}` : ''}
          </span>
          <button
            type="button"
            onClick={exitImpersonation}
            style={{ padding: '4px 10px', border: '1px solid #dc2626', borderRadius: 0, background: 'transparent', color: '#b91c1c', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
          >
            Exit view
          </button>
        </div>
      )}
      {/* Topbar */}
      <header style={{
        height: 46, background: '#fff', borderBottom: '1px solid #e8e8e8',
        display: 'flex', alignItems: 'center', padding: '0 14px',
        flexShrink: 0, zIndex: 1000, position: 'relative', gap: 0,
      }}>
        {/* Logo */}
        <img src="/logo.png" alt="Trackvee" style={{ height: 22, width: 'auto', marginRight: 14, flexShrink: 0 }} />

        {/* Divider */}
        <div style={{ width: 1, height: 16, background: '#ebebeb', marginRight: 12, flexShrink: 0 }} />

        {/* Nav + Panel trigger buttons */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {canDo('dashboard', 'view') && <NavButton label="Dashboard" icon={IconLayoutDashboard} to="/dashboard" active={location.pathname === '/dashboard'} />}
          {canDo('map', 'view') && <NavButton label="Map" icon={IconMap} to="/map" active={location.pathname === '/map'} />}
          {canDo('vehicles', 'view') && <NavButton label="Vehicles" icon={IconCar} to="/vehicles" active={location.pathname === '/vehicles'} />}
          {(canDo('dashboard', 'view') || canDo('map', 'view')) && <div style={{ width: 1, height: 16, background: '#ebebeb', margin: '0 4px', flexShrink: 0 }} />}
          {canDo('alerts',          'view') && <PanelButton panelKey="alerts"    icon={IconBell}     label="Alerts" />}
          {canDo('geofences',       'view') && <PanelButton panelKey="geofences" icon={IconMap2}     label="Geofences" />}
          {canDo('pois',            'view') && <PanelButton panelKey="pois"      icon={IconMapPin}   label="POIs" />}
          {canDo('driver-behavior', 'view') && <PanelButton panelKey="behavior"  icon={IconActivity} label="Behavior" />}
          {canDo('reports',         'view') && <PanelButton panelKey="reports"   icon={IconChartBar} label="Reports" />}
          {canDo('share-links',     'view') && <PanelButton panelKey="share-links" icon={IconShare} label="Share" />}
          {canDo('maintenance',     'view') && <PanelButton panelKey="maintenance" icon={IconTool} label="Maintenance" />}
          {canDo('device-health',   'view') && <PanelButton panelKey="device-health" icon={IconCpu} label="Device Health" />}
          {canDo('engine_cut',      'execute') && <PanelButton panelKey="command-center" icon={IconBolt} label="Commands" />}
          {canDo('users',           'view') && (
            <>
              <div style={{ width: 1, height: 16, background: '#ebebeb', margin: '0 6px', flexShrink: 0 }} />
              <PanelButton panelKey="users" icon={IconUsers} label="Users" />
            </>
          )}
        </nav>

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Right side: org name + user profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {orgName && (
            <span style={{ fontSize: 11.5, color: '#aaa', fontWeight: 500, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {orgName}
            </span>
          )}
          <div ref={profileRef} style={{ position: 'relative' }}>
            <button
              onClick={() => setProfileOpen(o => !o)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', cursor: 'pointer', padding: '4px 6px', borderRadius: 7 }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f5f5f5'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
            >
              <div style={{
                width: 26, height: 26, background: '#dc2626', borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 10, color: '#fff', fontWeight: 700, flexShrink: 0,
              }}>
                {initials}
              </div>
              <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#111', whiteSpace: 'nowrap' }}>{displayName}</div>
              </div>
              <IconChevronDown size={11} color="#ccc" />
            </button>
            {profileOpen && (
              <div style={{ position: 'absolute', right: 0, top: 38, background: '#fff', border: '1px solid #ebebeb', borderRadius: 9, minWidth: 140, zIndex: 600, boxShadow: '0 6px 20px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                <button
                  onClick={() => { setProfileOpen(false); handleLogout(); }}
                  style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 12.5, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
                >
                  <IconLogout size={13} /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Content area */}
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        <Outlet />
      </div>
    </div>
  );
}
