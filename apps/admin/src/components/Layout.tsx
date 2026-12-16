import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { SquaresFourIcon as IconLayoutDashboard, BuildingsIcon as IconBuilding, UsersIcon as IconUsers, CarIcon as IconCar, CpuIcon as IconCpu, MapTrifoldIcon as IconMap, SignOutIcon as IconLogout, MagnifyingGlassIcon as IconSearch, CaretDownIcon as IconChevronDown, ShieldIcon as IconShield, CaretLeftIcon as IconChevronLeft, CaretRightIcon as IconChevronRight, ListIcon as IconMenu2, XIcon as IconX, SunIcon as IconSun, MoonIcon as IconMoon, BookIcon as IconBook, DatabaseIcon as IconDatabase, GearIcon as IconSettings, BellIcon as IconBell, UsersThreeIcon as IconUsersGroup, UserFocusIcon as IconUserScan, ChartBarIcon as IconChartBar, ListBulletsIcon as IconList, WrenchIcon as IconTool, CurrencyDollarIcon as IconCurrencyDollar, ReceiptIcon as IconFileInvoice, ChartPieSliceIcon as IconChartPie, LightningIcon as IconBolt, AirplaneIcon as IconPlane, BellRingingIcon as IconBellRinging, HardDrivesIcon as IconServer, ClockCounterClockwiseIcon as IconHistory, FilePdfIcon as IconFilePdf } from '@phosphor-icons/react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { ROLE_LABEL, ORG_ROLES, ORG_NAV_TO_FEATURE } from '../config/roles';
import { useOrgRolePerms } from '../contexts/OrgRolePermsContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import { CityFilterProvider, useCityFilter } from '../contexts/CityFilterContext';
import { AlertProvider, useAlert } from '../contexts/AlertContext';
import { GeofenceProvider, useGeofence } from '../contexts/GeofenceContext';
import { POIProvider, usePOI } from '../contexts/POIContext';
import { DriverBehaviorPanelProvider, useDriverBehaviorPanel } from '../contexts/DriverBehaviorContext';
import { SpeedZoneProvider, useSpeedZone } from '../contexts/SpeedZoneContext';
import api from '../api/client';
import { readAdminAlertNotifications } from '../utils/admin-alert-notifications';

interface AlertBrowserNotification {
  id: string; triggeredAt: string; alertName: string; alertType: string;
  vehiclePlate: string | null; imei: string; webPush: boolean;
}

interface NavChildDef { to: string; label: string; permission: string; icon: React.ElementType; }
interface NavItemDef { to: string; icon: React.ElementType; label: string; children?: NavChildDef[]; }
interface Section { label: string | null; items: NavItemDef[]; }

const NAV_SECTIONS: Section[] = [
  {
    label: null,
    items: [{ to: '/dashboard', icon: IconLayoutDashboard, label: 'Dashboard' }],
  },
  {
    label: 'Corporate',
    items: [
      { to: '/clients',       icon: IconBuilding,    label: 'Clients' },
      { to: '/client-users',  icon: IconUsersGroup,  label: 'Client Users' },
    ],
  },
  {
    label: 'Fleet Management',
    items: [
      { to: '/vehicles',        icon: IconCar,      label: 'Vehicles' },
      { to: '/maintenance',     icon: IconTool,     label: 'Maintenance' },
      { to: '/driver-behavior', icon: IconChartBar, label: 'Driver Behavior' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/map', icon: IconMap, label: 'Live Map' },
      { to: '/command-center', icon: IconBolt, label: 'Command Center' },
      { to: '/telemetry', icon: IconDatabase, label: 'Telemetry' },
      { to: '/devices', icon: IconCpu, label: 'Devices' },
      { to: '/device-health', icon: IconCpu, label: 'Device Health' },
    ],
  },
  {
    label: 'Financial',
    items: [
      { to: '/financial/pricing',    icon: IconCurrencyDollar, label: 'Pricing' },
      { to: '/financial/statements', icon: IconFileInvoice,    label: 'Client Statements' },
      { to: '/financial/billing',    icon: IconChartPie,       label: 'Billing Dashboard' },
    ],
  },
  {
    label: 'Services',
    items: [
      {
        to: '/airlines', icon: IconPlane, label: 'Airline Client', children: [
          { to: '/airlines/dashboard', icon: IconLayoutDashboard, label: 'Dashboard', permission: 'airlines.dashboard' },
          { to: '/airlines/clients', icon: IconPlane, label: 'Clients', permission: 'airlines.clients' },
          { to: '/airlines/crew', icon: IconUsers, label: 'Crew', permission: 'airlines.crew' },
          { to: '/airlines/duty-sheets', icon: IconFilePdf, label: 'Duty Sheets', permission: 'airlines.duty-sheets' },
          { to: '/airlines/flights', icon: IconPlane, label: 'Flights', permission: 'airlines.flights' },
          { to: '/airlines/vehicles', icon: IconCar, label: 'Vehicles', permission: 'airlines.vehicles' },
          { to: '/airlines/trips', icon: IconHistory, label: 'Trips', permission: 'airlines.trips' },
          { to: '/airlines/settings', icon: IconSettings, label: 'Settings', permission: 'airlines.settings' },
        ],
      },
    ],
  },
  {
    label: 'Server',
    items: [
      { to: '/server-operations', icon: IconServer, label: 'Hetzner VM' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/users',      icon: IconUsers,    label: 'User Management' },
      { to: '/roles',      icon: IconShield,   label: 'Role Access' },
      { to: '/audit-logs', icon: IconList,     label: 'Audit Logs' },
      { to: '/push-notifications', icon: IconBellRinging, label: 'Mobile Push' },
      { to: '/app-tracking', icon: IconChartBar, label: 'App Tracking' },
      { to: '/reports',    icon: IconChartBar, label: 'Reports' },
      { to: '/settings',   icon: IconSettings, label: 'Settings' },
      { to: '/setup',      icon: IconBook,     label: 'Setup Guide' },
    ],
  },
];

interface SearchResult {
  type: string; id: string; label: string; sub: string; to: string;
}

function NavItem({ to, icon: Icon, label, collapsed, children }: NavItemDef & { collapsed: boolean }) {
  const [hovered, setHovered] = useState(false);
  const [tooltipY, setTooltipY] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { dark } = useTheme();
  const location = useLocation();
  const activeChild = children?.some(child => location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)) ?? false;
  const [childrenOpen, setChildrenOpen] = useState(activeChild);

  useEffect(() => { if (activeChild) setChildrenOpen(true); }, [activeChild]);

  const handleMouseEnter = () => {
    if (wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      setTooltipY(rect.top + rect.height / 2);
    }
    setHovered(true);
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <NavLink
          to={to}
          style={({ isActive }) => {
            const active = isActive || activeChild;
            return ({
            display: 'flex', alignItems: 'center', flex: children?.length && !collapsed ? 1 : undefined,
            gap: collapsed ? 0 : 10,
            padding: collapsed ? '8px 0' : '7px 14px 7px 16px',
            justifyContent: collapsed ? 'center' : 'flex-start',
            textDecoration: 'none',
            color: active ? '#dc2626' : hovered ? (dark ? '#e5e5e5' : '#333') : (dark ? '#888' : '#666'),
            background: active ? 'rgba(220,38,38,0.09)' : hovered ? (dark ? 'rgba(255,255,255,0.05)' : '#f5f5f5') : 'transparent',
            borderLeft: collapsed ? 'none' : `3px solid ${active ? '#dc2626' : 'transparent'}`,
            fontSize: 13, fontWeight: active ? 600 : 400,
            transition: 'color 0.15s, background 0.15s',
            borderRadius: collapsed ? 8 : 0,
            margin: collapsed ? '1px 8px' : 0,
            width: collapsed ? 40 : 'auto',
            height: collapsed ? 40 : 'auto',
          });
          }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={() => setHovered(false)}
        >
          <Icon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
          {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>}
        </NavLink>
        {!collapsed && children?.length ? (
          <button type="button" aria-label={`${childrenOpen ? 'Collapse' : 'Expand'} ${label} menu`} aria-expanded={childrenOpen}
            onClick={() => setChildrenOpen(open => !open)}
            style={{ width: 30, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', border: 0, background: activeChild ? 'rgba(220,38,38,0.09)' : 'transparent', color: dark ? '#666' : '#aaa', cursor: 'pointer' }}>
            <IconChevronDown size={13} style={{ transform: childrenOpen ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.15s' }} />
          </button>
        ) : null}
      </div>
      {!collapsed && childrenOpen && children?.length ? (
        <div style={{ padding: '2px 0 5px 18px' }}>
          {children.map(child => {
            const ChildIcon = child.icon;
            return (
              <NavLink key={child.to} to={child.to} style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 9, minHeight: 32,
                padding: '6px 12px 6px 16px', textDecoration: 'none',
                color: isActive ? '#dc2626' : (dark ? '#888' : '#777'),
                background: isActive ? (dark ? 'rgba(220,38,38,0.1)' : 'rgba(220,38,38,0.06)') : 'transparent',
                borderLeft: `2px solid ${isActive ? '#dc2626' : 'transparent'}`,
                fontSize: 12.5, fontWeight: isActive ? 600 : 400,
                transition: 'color 0.15s, background 0.15s',
              })}>
                <ChildIcon size={15} weight="regular" style={{ flexShrink: 0 }} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{child.label}</span>
              </NavLink>
            );
          })}
        </div>
      ) : null}
      {collapsed && hovered && (
        <div style={{
          position: 'fixed', left: 62, top: tooltipY, transform: 'translateY(-50%)',
          background: dark ? '#1f1f1f' : '#1a1a1a', color: '#fff', fontSize: 11.5, fontWeight: 500,
          padding: '5px 11px', borderRadius: 7, whiteSpace: 'nowrap', zIndex: 9999,
          pointerEvents: 'none', boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
          letterSpacing: 0.1,
        }}>
          <div style={{
            position: 'absolute', left: -5, top: '50%', transform: 'translateY(-50%)',
            width: 0, height: 0,
            borderTop: '5px solid transparent', borderBottom: '5px solid transparent',
            borderRight: `5px solid ${dark ? '#1f1f1f' : '#1a1a1a'}`,
          }} />
          {label}
        </div>
      )}
    </div>
  );
}

// ── LayoutInner ───────────────────────────────────────────────────────────────

function LayoutInner() {
  const { user, logout } = useAuth();
  const { canOrgDo } = useOrgRolePerms();
  const { can: canInternalDo, loading: internalPermsLoading } = useInternalRolePerms();
  const { dark, toggle: toggleTheme } = useTheme();
  const { cities, selectedCityId, setSelectedCityId } = useCityFilter();
  const { activeAlertCount, alertPanelOpen, openAlertPanel, closeAlertPanel } = useAlert();
  const { gfPanelOpen, openGfPanel, closeGfPanel, gfCount } = useGeofence();
  const { poiPanelOpen, openPoiPanel, closePoiPanel, poiCount } = usePOI();
  const { dbPanelOpen, openDbPanel, closeDbPanel } = useDriverBehaviorPanel();
  const { szPanelOpen, openSzPanel, closeSzPanel } = useSpeedZone();
  const navigate = useNavigate();
  const location = useLocation();
  const isMap = location.pathname === '/map';
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('yt_sidebar') === '1'; } catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLDivElement>(null);
  const [cityDropOpen, setCityDropOpen] = useState(false);
  const [adminAlertNotificationsEnabled, setAdminAlertNotificationsEnabled] = useState(false);

  const sidebarW = collapsed ? 56 : 220;

  const toggleCollapsed = () => {
    setCollapsed(c => {
      const next = !c;
      try { localStorage.setItem('yt_sidebar', next ? '1' : '0'); } catch {}
      return next;
    });
  };

  const displayName = user?.firstName
    ? `${user.firstName}${user.lastName ? ' ' + user.lastName : ''}`
    : user?.email?.split('@')[0] ?? '';

  const role = user?.role ?? 'client_user';
  const isOrgRole = ORG_ROLES.includes(role as (typeof ORG_ROLES)[number]);
  const orgDisplayName = isOrgRole && user?.organizationType === 'b2b' ? (user.organizationName ?? null) : null;
  const isPortalHost = typeof window !== 'undefined' && window.location.hostname === 'login.trackvee.com';

  useEffect(() => {
    const sync = () => setAdminAlertNotificationsEnabled(readAdminAlertNotifications(user?.id));
    sync();
    window.addEventListener('yt-admin-alert-notification-preference', sync);
    return () => window.removeEventListener('yt-admin-alert-notification-preference', sync);
  }, [user?.id]);

  useEffect(() => {
    if (!isOrgRole && !adminAlertNotificationsEnabled) return;
    const allowed = isOrgRole ? canOrgDo(role, 'alerts', 'view') : canInternalDo(role, 'alerts', 'view');
    if (!user || internalPermsLoading || !allowed || typeof Notification === 'undefined') return;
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
            openAlertPanel();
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
  }, [user?.id, role, isOrgRole, adminAlertNotificationsEnabled, internalPermsLoading, canOrgDo, canInternalDo, openAlertPanel, navigate]);
  const visibleSections: Section[] = NAV_SECTIONS
    .map(s => ({
      ...s,
      items: s.items
        .flatMap(i => {
          const pageKey = i.to.replace(/^\//, '').replace(/\//g, '-');
          if (isOrgRole) {
            const feature = ORG_NAV_TO_FEATURE[pageKey];
            return feature && canOrgDo(role, feature, 'view') ? [i] : [];
          }
          if (internalPermsLoading) return [];
          if (pageKey === 'airlines') {
            const children = i.children?.filter(child => canInternalDo(role, child.permission, 'view')) ?? [];
            return children.length ? [{ ...i, to: children[0].to, children }] : [];
          }
          if (pageKey === 'settings') {
            const allowed = canInternalDo(role, 'settings', 'view')
              || canInternalDo(role, 'notification-sounds', 'view')
              || ['cities', 'notifications', 'website', 'app'].some(key => canInternalDo(role, `settings.${key}`, 'view'));
            return allowed ? [i] : [];
          }
          return canInternalDo(role, pageKey, 'view') ? [i] : [];
        })
        .map(i => (isOrgRole && i.to === '/client-users') ? { ...i, label: 'Users' } : i),
    }))
    .filter(s => s.items.length > 0);

  // global search
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false); setSearchQ(''); setSearchResults([]);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [searchOpen]);

  useEffect(() => {
    if (!cityDropOpen) return;
    const handler = (e: MouseEvent) => {
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) setCityDropOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [cityDropOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setTimeout(() => searchInput.current?.focus(), 50);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchQ.trim()) { setSearchResults([]); return; }
    const q = searchQ.trim();
    setSearchLoading(true);
    const timerId = setTimeout(async () => {
      try {
        const [clients, users, vehicles, devices] = await Promise.allSettled([
          api.get<{ id: string; displayId: number; name: string }[]>(`/organizations?q=${encodeURIComponent(q)}`),
          api.get<{ id: string; displayId: number; email: string; firstName: string | null }[]>(`/users?q=${encodeURIComponent(q)}`),
          api.get<{ id: string; displayId: number; licensePlate: string | null; make: string | null }[]>(`/vehicles?q=${encodeURIComponent(q)}`),
          api.get<{ id: string; displayId: number; imei: string; name: string | null }[]>(`/devices?q=${encodeURIComponent(q)}`),
        ]);
        const results: SearchResult[] = [];
        if (clients.status === 'fulfilled') {
          clients.value.data.slice(0, 4).forEach(c => results.push({ type: 'Client', id: c.id, label: c.name, sub: `#${c.displayId}`, to: '/clients' }));
        }
        if (users.status === 'fulfilled') {
          users.value.data.slice(0, 4).forEach(u => results.push({ type: 'User', id: u.id, label: u.firstName ?? u.email, sub: u.email, to: '/users' }));
        }
        if (vehicles.status === 'fulfilled') {
          vehicles.value.data.slice(0, 4).forEach(v => results.push({ type: 'Vehicle', id: v.id, label: v.licensePlate ?? `#${v.displayId}`, sub: v.make ?? '', to: '/vehicles' }));
        }
        if (devices.status === 'fulfilled') {
          devices.value.data.slice(0, 4).forEach(d => results.push({ type: 'Device', id: d.id, label: d.imei, sub: d.name ?? '', to: '/devices' }));
        }
        setSearchResults(results);
      } catch {}
      finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(timerId);
  }, [searchQ]);

  const typeColor: Record<string, string> = { Client: '#3b82f6', User: '#8b5cf6', Vehicle: '#16a34a', Device: '#f59e0b' };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Mobile overlay */}
      <div
        className={`sidebar-overlay${mobileOpen ? ' open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Sidebar */}
      <aside
        className={`yt-sidebar${mobileOpen ? ' mobile-open' : ''}`}
        style={{
          width: sidebarW, flexShrink: 0,
          borderRight: `1px solid ${dark ? '#2a2a2a' : '#eeeeee'}`,
          display: 'flex', flexDirection: 'column',
          background: dark ? '#111' : '#fff',
          transition: 'width 0.22s ease',
          overflow: 'hidden',
        }}
      >
        {/* Logo + toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', padding: collapsed ? '14px 0' : '14px 14px 14px 18px', flexShrink: 0 }}>
          {!collapsed && (
            isPortalHost
              ? <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img src="/logo.png" alt="Trackvee" style={{ height: 24, width: 'auto', display: 'block' }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', letterSpacing: 0.5, textTransform: 'uppercase', paddingLeft: 2, borderLeft: '1px solid #dc262640' }}>Portal</span>
                </div>
              : <img src="/logo.png" alt="Trackvee" style={{ height: 28, width: 'auto', display: 'block' }} />
          )}
          <button
            onClick={toggleCollapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: dark ? '#555' : '#ccc', padding: 4, borderRadius: 6, display: 'flex', transition: 'color 0.15s' }}
            onMouseEnter={e => (e.currentTarget.style.color = dark ? '#aaa' : '#555')}
            onMouseLeave={e => (e.currentTarget.style.color = dark ? '#555' : '#ccc')}
          >
            {collapsed ? <IconChevronRight size={15} /> : <IconChevronLeft size={15} />}
          </button>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '8px 0' }}>
          {visibleSections.map((section, si) => (
            <div key={si} style={{ marginTop: si === 0 ? 4 : 14 }}>
              {section.label && !collapsed && (
                <div style={{ padding: '0 18px 6px', fontSize: 10, fontWeight: 700, color: dark ? '#444' : '#ccc', textTransform: 'uppercase', letterSpacing: 1.2 }}>
                  {section.label}
                </div>
              )}
              {section.label && collapsed && (
                <div style={{ height: 1, background: dark ? '#222' : '#f0f0f0', margin: '6px 10px 8px' }} />
              )}
              {section.items.map(item => (
                <NavItem key={item.to} {...item} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>

        {/* Profile + logout */}
        <div style={{ padding: collapsed ? '10px 0' : '10px 12px', borderTop: `1px solid ${dark ? '#222' : '#f5f5f5'}`, flexShrink: 0 }}>
          {collapsed ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
                {displayName.charAt(0).toUpperCase()}
              </div>
              <button onClick={() => { logout(); navigate('/login'); }} style={{ border: 'none', background: 'none', cursor: 'pointer', color: dark ? '#555' : '#ccc', padding: 4, display: 'flex', borderRadius: 6 }}
                onMouseEnter={e => (e.currentTarget.style.color = '#dc2626')}
                onMouseLeave={e => (e.currentTarget.style.color = dark ? '#555' : '#ccc')}>
                <IconLogout size={15} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 6px' }}>
              <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: dark ? '#e5e5e5' : '#1a1a1a', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{orgDisplayName ?? displayName}</div>
                <div style={{ fontSize: 10.5, color: dark ? '#555' : '#aaa', lineHeight: 1.3 }}>
                  {orgDisplayName ? displayName : (ROLE_LABEL[user?.role ?? ''] ?? user?.role)}
                </div>
              </div>
              <button onClick={() => { logout(); navigate('/login'); }} title="Sign out"
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: dark ? '#555' : '#ccc', padding: 4, borderRadius: 6, display: 'flex', flexShrink: 0 }}
                onMouseEnter={e => (e.currentTarget.style.color = '#dc2626')}
                onMouseLeave={e => (e.currentTarget.style.color = dark ? '#555' : '#ccc')}>
                <IconLogout size={14} strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Right panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        {/* Topbar */}
        <header style={{ height: 50, display: 'flex', alignItems: 'center', paddingLeft: 16, paddingRight: 16, paddingTop: 8, flexShrink: 0, background: dark ? '#111' : '#fff', gap: 10 }}>
          {/* Mobile hamburger */}
          <button
            className="yt-topbar-hamburger"
            onClick={() => setMobileOpen(true)}
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#666', padding: 4, borderRadius: 6, alignItems: 'center', display: 'none' }}
          >
            <IconMenu2 size={20} />
          </button>

          {/* Topbar nav: Alerts + Geofences + POIs + Driver Behavior */}
          {[
            {
              key: 'alerts',
              active: alertPanelOpen,
              onClick: () => { if (!isMap) navigate('/map'); closeGfPanel(); closePoiPanel(); closeDbPanel(); closeSzPanel(); openAlertPanel(); },
              icon: <IconBell size={15}/>,
              label: 'Alerts',
              badge: activeAlertCount > 0 ? activeAlertCount : null,
            },
            {
              key: 'geofences',
              active: gfPanelOpen && !alertPanelOpen,
              onClick: () => { if (!isMap) navigate('/map'); closeAlertPanel(); closePoiPanel(); closeDbPanel(); closeSzPanel(); openGfPanel(); },
              icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>,
              label: 'Geofences',
              badge: null,
            },
            {
              key: 'pois',
              active: poiPanelOpen && !alertPanelOpen && !gfPanelOpen,
              onClick: () => { if (!isMap) navigate('/map'); closeAlertPanel(); closeGfPanel(); closeDbPanel(); closeSzPanel(); openPoiPanel(); },
              icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0-6 0M17.657 16.657L13.414 20.9a2 2 0 0 1-2.827 0l-4.244-4.243a8 8 0 1 1 11.314 0z"/></svg>,
              label: 'POIs',
              badge: null,
            },
            {
              key: 'driver-behavior',
              active: dbPanelOpen && !alertPanelOpen && !gfPanelOpen && !poiPanelOpen,
              onClick: () => { if (!isMap) navigate('/map'); closeAlertPanel(); closeGfPanel(); closePoiPanel(); closeSzPanel(); openDbPanel(); },
              icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>,
              label: 'Behavior',
              badge: null,
            },
            {
              key: 'speed-zones',
              active: szPanelOpen && !alertPanelOpen && !gfPanelOpen && !poiPanelOpen && !dbPanelOpen,
              onClick: () => { if (!isMap) navigate('/map'); closeAlertPanel(); closeGfPanel(); closePoiPanel(); closeDbPanel(); openSzPanel(); },
              icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/><path d="M16 6l-4 6"/></svg>,
              label: 'Speed Zones',
              badge: null,
            },
          ].filter(item => isOrgRole
              ? canOrgDo(role, item.key, 'view')
              : canInternalDo(role, item.key === 'engine_cut' ? 'command-center.engine-cut' : item.key === 'driver-behavior' ? 'driver-behavior.settings' : item.key, 'view')
            ).map(item => (
            <button
              key={item.key}
              onClick={item.onClick}
              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 5, color: item.active ? '#dc2626' : (dark ? '#888' : '#aaa'), fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', transition: 'color 0.15s' }}
              onMouseEnter={e => { e.currentTarget.style.color = '#dc2626'; }}
              onMouseLeave={e => { e.currentTarget.style.color = item.active ? '#dc2626' : (dark ? '#888' : '#aaa'); }}
            >
              {item.icon}
              {item.label}
              {item.badge !== null && (
                <span style={{ background: '#dc2626', color: '#fff', fontSize: 9.5, fontWeight: 700, minWidth: 15, height: 15, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px', lineHeight: 1 }}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}

          <div style={{ flex: 1 }} />

          {/* City filter — hidden for org portal users */}
          {!isOrgRole && cities.length > 0 && (
            <div ref={cityRef} style={{ position: 'relative' }}>
              <button
                onClick={() => setCityDropOpen(o => !o)}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 7, border: `1px solid ${dark ? '#333' : '#ddd'}`, background: dark ? '#1e1e1e' : '#fff', color: selectedCityId ? '#dc2626' : (dark ? '#888' : '#555'), fontSize: 12, fontWeight: 600, cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', whiteSpace: 'nowrap', maxWidth: 160 }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 120 }}>
                  {selectedCityId ? (cities.find(c => c.id === selectedCityId)?.name ?? 'All Cities') : 'All Cities'}
                </span>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="6,9 12,15 18,9"/></svg>
              </button>
              {cityDropOpen && (
                <div style={{ position: 'absolute', right: 0, top: 36, background: dark ? '#1e1e1e' : '#fff', border: `1px solid ${dark ? '#2a2a2a' : '#e5e7eb'}`, borderRadius: 8, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.15)', minWidth: 150, zIndex: 2000 }}>
                  {[{ id: '', name: 'All Cities' }, ...cities].map(c => {
                    const active = c.id === selectedCityId;
                    return (
                      <button key={c.id} onClick={() => { setSelectedCityId(c.id); setCityDropOpen(false); }}
                        style={{ display: 'block', width: '100%', padding: '8px 14px', border: 'none', background: active ? (dark ? '#2a1010' : '#fff5f5') : 'transparent', color: active ? '#dc2626' : (dark ? '#e5e5e5' : '#333'), fontSize: 12.5, fontWeight: active ? 700 : 400, cursor: 'pointer', textAlign: 'left', whiteSpace: 'nowrap' }}
                        onMouseEnter={e => { if (!active) e.currentTarget.style.background = dark ? '#222' : '#f5f5f5'; }}
                        onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
                      >
                        {c.name}
                        {active && <span style={{ marginLeft: 8, fontSize: 10 }}>✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Global search — hidden for org portal users */}
          {!isOrgRole && <div ref={searchRef} style={{ position: 'relative' }}>
            {searchOpen ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ position: 'relative' }}>
                  <IconSearch size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#ccc', pointerEvents: 'none' }} />
                  <input
                    ref={searchInput}
                    value={searchQ}
                    onChange={e => setSearchQ(e.target.value)}
                    placeholder="Search clients, users, vehicles…"
                    className="yt-search-input"
                    style={{ width: 280, height: 34, padding: '0 12px 0 30px', border: '1px solid #dc2626', borderRadius: 8, fontSize: 12.5, color: dark ? '#e5e5e5' : '#111', background: dark ? '#1e1e1e' : '#fff', outline: 'none', boxShadow: '0 0 0 3px rgba(220,38,38,0.1)' }}
                  />
                </div>
                <button onClick={() => { setSearchOpen(false); setSearchQ(''); setSearchResults([]); }}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#aaa', padding: 4, borderRadius: 6, display: 'flex' }}
                  onMouseEnter={e => (e.currentTarget.style.color = '#555')}
                  onMouseLeave={e => (e.currentTarget.style.color = '#aaa')}>
                  <IconX size={15} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setSearchOpen(true)}
                title="Search"
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#aaa', padding: 6, borderRadius: 8, display: 'flex', transition: 'color 0.15s, background 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.background = 'rgba(220,38,38,0.07)'; }}
                onMouseLeave={e => { e.currentTarget.style.color = '#aaa'; e.currentTarget.style.background = 'none'; }}
              >
                <IconSearch size={16} />
              </button>
            )}

            {/* Search results dropdown */}
            {searchOpen && (
              <div style={{ position: 'absolute', right: 0, top: 42, width: 340, background: dark ? '#1a1a1a' : '#fff', border: `1px solid ${dark ? '#2a2a2a' : '#ebebeb'}`, borderRadius: 10, boxShadow: dark ? '0 6px 24px rgba(0,0,0,0.5)' : '0 6px 24px rgba(0,0,0,0.1)', zIndex: 300, overflow: 'hidden' }}>
                {searchQ.trim() === '' ? (
                  <div style={{ padding: '14px 16px', fontSize: 12, color: dark ? '#555' : '#bbb', textAlign: 'center' }}>Type to search across all pages</div>
                ) : searchLoading ? (
                  <div style={{ padding: '14px 16px', fontSize: 12, color: dark ? '#555' : '#bbb', textAlign: 'center' }}>Searching…</div>
                ) : searchResults.length === 0 ? (
                  <div style={{ padding: '14px 16px', fontSize: 12, color: dark ? '#555' : '#bbb', textAlign: 'center' }}>No results for "{searchQ}"</div>
                ) : (
                  searchResults.map((r, i) => (
                    <button
                      key={`${r.type}-${r.id}`}
                      onClick={() => { navigate(r.to); setSearchOpen(false); setSearchQ(''); setSearchResults([]); }}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', borderBottom: i < searchResults.length - 1 ? `1px solid ${dark ? '#222' : '#f5f5f5'}` : 'none', color: dark ? '#e5e5e5' : '#1a1a1a' }}
                      onMouseEnter={e => (e.currentTarget.style.background = dark ? '#222' : '#f8f8f8')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                    >
                      <span style={{ fontSize: 10, fontWeight: 700, color: typeColor[r.type] ?? '#888', textTransform: 'uppercase', letterSpacing: 0.5, minWidth: 44, padding: '2px 6px', background: `${typeColor[r.type]}22`, borderRadius: 4, textAlign: 'center' }}>{r.type}</span>
                      <div>
                        <div style={{ fontSize: 13, color: dark ? '#e5e5e5' : '#1a1a1a', fontWeight: 500 }}>{r.label}</div>
                        {r.sub && <div style={{ fontSize: 11, color: dark ? '#555' : '#aaa', marginTop: 1 }}>{r.sub}</div>}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>}

          {/* Dark mode toggle */}
          <button
            onClick={toggleTheme}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: dark ? '#888' : '#aaa', padding: 6, borderRadius: 8, display: 'flex', transition: 'color 0.15s, background 0.15s' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.background = 'rgba(220,38,38,0.07)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = dark ? '#888' : '#aaa'; e.currentTarget.style.background = 'none'; }}
          >
            {dark ? <IconSun size={16} /> : <IconMoon size={16} />}
          </button>

          {/* Profile */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setProfileOpen(o => !o)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', cursor: 'pointer', padding: '4px 6px', borderRadius: 8 }}
              onMouseEnter={e => (e.currentTarget.style.background = dark ? 'rgba(255,255,255,0.06)' : '#f5f5f5')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="yt-topbar-name" style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: dark ? '#e5e5e5' : '#111', lineHeight: 1.2, whiteSpace: 'nowrap' }}>{orgDisplayName ?? displayName}</div>
                <div style={{ fontSize: 10.5, color: dark ? '#555' : '#aaa', lineHeight: 1.2 }}>{orgDisplayName ? displayName : (ROLE_LABEL[user?.role ?? ''] ?? user?.role)}</div>
              </div>
              <IconChevronDown size={12} className="yt-topbar-name" style={{ color: dark ? '#444' : '#ccc' }} />
            </button>
            {profileOpen && (
              <div style={{ position: 'absolute', right: 0, top: 44, background: dark ? '#1a1a1a' : '#fff', border: `1px solid ${dark ? '#2a2a2a' : '#ebebeb'}`, borderRadius: 10, minWidth: 150, zIndex: 200, boxShadow: dark ? '0 6px 20px rgba(0,0,0,0.5)' : '0 6px 20px rgba(0,0,0,0.09)', overflow: 'hidden' }}>
                <button
                  onClick={() => { setProfileOpen(false); logout(); navigate('/login'); }}
                  style={{ width: '100%', padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 12.5, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#fef2f2')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                >
                  <IconLogout size={13} /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page content */}
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: dark ? '#111' : '#fff' }}>
          {isMap ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '0 8px 8px' }}>
              <Outlet />
            </div>
          ) : (
            <div className="page-wrap" style={{ flex: 1, overflowY: 'auto' }}>
              <Outlet />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function Layout() {
  return (
    <AlertProvider>
      <GeofenceProvider>
        <POIProvider>
          <DriverBehaviorPanelProvider>
            <SpeedZoneProvider>
              <CityFilterProvider>
                <LayoutInner />
              </CityFilterProvider>
            </SpeedZoneProvider>
          </DriverBehaviorPanelProvider>
        </POIProvider>
      </GeofenceProvider>
    </AlertProvider>
  );
}
