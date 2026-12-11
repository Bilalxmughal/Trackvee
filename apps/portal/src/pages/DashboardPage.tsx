import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CarIcon as IconCar, CpuIcon as IconCpu, BellIcon as IconBell, MoonStarsIcon as IconZzz, ParkIcon as IconParking, WifiHighIcon as IconWifi, WifiSlashIcon as IconWifiOff, KeyIcon as IconKey, KeyIcon as IconKeyOff, WrenchIcon as IconTool, ArrowClockwiseIcon as IconRefresh, CheckIcon as IconCheck, PulseIcon as IconActivity, WarningIcon as IconAlertTriangle, CheckCircleIcon as IconCircleCheck, GaugeIcon as IconGauge, MapPinIcon as IconMapPin, WarningCircleIcon as IconAlertCircle, ClockIcon as IconClock, FunnelSimpleIcon as IconFilter, XIcon as IconClose } from '@phosphor-icons/react';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { usePortalPerms } from '../contexts/PortalPermsContext';
import { fmtDate } from '../lib/date';

interface LivePoint {
  imei: string; speedKmh: number; ignition?: boolean | null; timestamp: string; vehicleStatus?: 'moving' | 'idle' | 'parked' | 'offline';
}
interface FleetDevice { id: string; imei: string; cityId?: string | null; vehicle: { id: string; cityId?: string | null } | null; }
interface VehicleGroup { id: string; name: string; vehicleIds: string[]; }
interface City { id: string; name: string; }
interface DeviceHealth {
  deviceId: string; connection: 'online' | 'delayed' | 'offline' | 'never_seen';
  lastPacketAt: string | null; gsmSignal: number | null; voltageLevel: string | null;
  issues: string[]; vehicle?: { licensePlate: string | null; name: string } | null;
}
interface AlertLog {
  id: string; imei?: string; alertName: string; alertType: string; vehiclePlate: string | null;
  triggeredAt: string;
}
interface MileageRow { imei: string; plate: string | null; kmToday: number; }
interface MaintenanceItem {
  id: string; vehicleId?: string; vehicle?: { id: string } | null; vehicleLicensePlate: string | null; serviceType: string;
  isDue: boolean; dueDate: string | null; estimatedDueDateFromDistance: string | null;
}
interface ExpiringDevice {
  id: string; imei: string; expiresAt: string;
  vehicle: { id?: string; licensePlate: string | null; name: string } | null;
}

function vehicleStatus(pt: LivePoint): 'moving' | 'idle' | 'parked' | 'offline' {
  if (pt.vehicleStatus) return pt.vehicleStatus;
  const age = (Date.now() - new Date(pt.timestamp).getTime()) / 60000;
  if (age > 10) return 'offline';
  if (pt.speedKmh >= 5) return 'moving';
  if (pt.ignition) return 'idle';
  return 'parked';
}

function fmtAgo(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

function daysUntil(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

const CARD: React.CSSProperties = {
  padding: '18px 20px', background: '#fff', borderRadius: 12,
  border: '1px solid #f0f0f0', boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
};
const LABEL: React.CSSProperties = {
  fontSize: 10, fontWeight: 700, color: '#999', textTransform: 'uppercase',
  letterSpacing: 0.8, marginBottom: 14,
};
const filterSelectStyle: React.CSSProperties = {
  height: 32, minWidth: 132, padding: '0 10px', border: '1px solid #e5e7eb', borderRadius: 7,
  background: '#fff', color: '#374151', fontSize: 11.5, outlineColor: '#dc2626',
};

export default function DashboardPage() {
  const { user } = useAuth();
  const { canDo } = usePortalPerms();
  const canViewDeviceHealth = canDo('device-health', 'view');
  const canViewGroups = canDo('vehicle-groups', 'view');
  const [livePoints, setLivePoints] = useState<LivePoint[]>([]);
  const [devices, setDevices] = useState<DeviceHealth[]>([]);
  const [alertLogs, setAlertLogs] = useState<AlertLog[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceItem[]>([]);
  const [expiring, setExpiring] = useState<ExpiringDevice[]>([]);
  const [mileage, setMileage] = useState<MileageRow[]>([]);
  const [fleetDevices, setFleetDevices] = useState<FleetDevice[]>([]);
  const [vehicleGroups, setVehicleGroups] = useState<VehicleGroup[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCityId, setSelectedCityId] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(Date.now());
  const [agoTick, setAgoTick] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchAll = useCallback((silent = false) => {
    if (!silent) setLoading(true); else setRefreshing(true);
    const requests: Promise<unknown>[] = [
      api.get<LivePoint[]>('/telemetry/live').catch(() => ({ data: [] })),
      canViewDeviceHealth
        ? api.get<DeviceHealth[]>('/telemetry/device-health').catch(() => ({ data: [] as DeviceHealth[] }))
        : Promise.resolve({ data: [] as DeviceHealth[] }),
      api.get<ExpiringDevice[]>('/devices/expiring').catch(() => ({ data: [] })),
      api.get<MileageRow[]>('/telemetry/fleet-mileage').catch(() => ({ data: [] })),
    ];
    if (canDo('alerts', 'view'))
      requests.push(api.get<AlertLog[]>('/alerts/logs?limit=30').catch(() => ({ data: [] })));
    if (canDo('maintenance', 'view'))
      requests.push(api.get<MaintenanceItem[]>('/maintenance?isDue=true').catch(() => ({ data: [] })));

    Promise.all(requests).then(([live, dev, exp, mil, al, maint]) => {
      setLivePoints(Array.isArray((live as { data: LivePoint[] }).data) ? (live as { data: LivePoint[] }).data : []);
      setDevices(Array.isArray((dev as { data: DeviceHealth[] }).data) ? (dev as { data: DeviceHealth[] }).data : []);
      setExpiring(Array.isArray((exp as { data: ExpiringDevice[] }).data) ? (exp as { data: ExpiringDevice[] }).data : []);
      setMileage(Array.isArray((mil as { data: MileageRow[] }).data) ? (mil as { data: MileageRow[] }).data : []);
      if (al) setAlertLogs(Array.isArray((al as { data: AlertLog[] }).data) ? (al as { data: AlertLog[] }).data : []);
      if (maint) setMaintenance(Array.isArray((maint as { data: MaintenanceItem[] }).data) ? (maint as { data: MaintenanceItem[] }).data : []);
      setLastRefreshed(Date.now());
    }).catch(() => {}).finally(() => { setLoading(false); setRefreshing(false); });
  }, [canDo, canViewDeviceHealth]);

  useEffect(() => { fetchAll(false); }, [fetchAll]);
  useEffect(() => {
    let active = true;
    const requests = [
      api.get<FleetDevice[]>('/devices').catch(() => ({ data: [] as FleetDevice[] })),
      api.get<City[]>('/cities').catch(() => ({ data: [] as City[] })),
      canViewGroups
        ? api.get<VehicleGroup[]>('/vehicle-groups').catch(() => ({ data: [] as VehicleGroup[] }))
        : Promise.resolve({ data: [] as VehicleGroup[] }),
    ] as const;
    Promise.all(requests).then(([deviceResult, cityResult, groupResult]) => {
      if (!active) return;
      setFleetDevices(deviceResult.data);
      setCities(cityResult.data);
      setVehicleGroups(groupResult.data);
    });
    return () => { active = false; };
  }, [canViewGroups]);
  useEffect(() => {
    intervalRef.current = setInterval(() => fetchAll(true), 60000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchAll]);
  useEffect(() => {
    const t = setInterval(() => setAgoTick(n => n + 1), 10000);
    return () => clearInterval(t);
  }, []);
  void agoTick;

  const hasDashboardFilter = !!selectedCityId || !!selectedGroupId;
  const filteredFleetDevices = useMemo(() => {
    if (!hasDashboardFilter) return fleetDevices;
    const group = vehicleGroups.find(item => item.id === selectedGroupId);
    const groupedIds = selectedGroupId === '__unassigned__'
      ? new Set(fleetDevices.filter(device => device.vehicle?.id && !vehicleGroups.some(item => item.vehicleIds.includes(device.vehicle!.id))).map(device => device.vehicle!.id))
      : group ? new Set(group.vehicleIds) : null;
    return fleetDevices.filter(device => {
      const vehicleId = device.vehicle?.id;
      if (!vehicleId) return false;
      const cityId = device.vehicle?.cityId ?? device.cityId ?? null;
      if (selectedCityId === '__unassigned__' ? !!cityId : selectedCityId ? cityId !== selectedCityId : false) return false;
      if (groupedIds && !groupedIds.has(vehicleId)) return false;
      if (selectedGroupId && !groupedIds) return false;
      return true;
    });
  }, [fleetDevices, hasDashboardFilter, selectedCityId, selectedGroupId, vehicleGroups]);
  const filteredImeis = useMemo(() => new Set(filteredFleetDevices.map(device => device.imei)), [filteredFleetDevices]);
  const filteredDeviceIds = useMemo(() => new Set(filteredFleetDevices.map(device => device.id)), [filteredFleetDevices]);
  const filteredVehicleIds = useMemo(() => new Set(filteredFleetDevices.map(device => device.vehicle?.id).filter((id): id is string => !!id)), [filteredFleetDevices]);
  const filteredLivePoints = useMemo(() => hasDashboardFilter ? livePoints.filter(point => filteredImeis.has(point.imei)) : livePoints, [filteredImeis, hasDashboardFilter, livePoints]);
  const filteredHealthDevices = useMemo(() => hasDashboardFilter ? devices.filter(device => filteredDeviceIds.has(device.deviceId)) : devices, [devices, filteredDeviceIds, hasDashboardFilter]);
  const filteredAlerts = useMemo(() => hasDashboardFilter ? alertLogs.filter(log => !!log.imei && filteredImeis.has(log.imei)) : alertLogs, [alertLogs, filteredImeis, hasDashboardFilter]);
  const filteredMileage = useMemo(() => hasDashboardFilter ? mileage.filter(row => filteredImeis.has(row.imei)) : mileage, [filteredImeis, hasDashboardFilter, mileage]);
  const filteredMaintenance = useMemo(() => hasDashboardFilter ? maintenance.filter(item => {
    const vehicleId = item.vehicleId ?? item.vehicle?.id;
    return !!vehicleId && filteredVehicleIds.has(vehicleId);
  }) : maintenance, [filteredVehicleIds, hasDashboardFilter, maintenance]);
  const filteredExpiring = useMemo(() => hasDashboardFilter ? expiring.filter(item => filteredImeis.has(item.imei) || (!!item.vehicle?.id && filteredVehicleIds.has(item.vehicle.id))) : expiring, [expiring, filteredImeis, filteredVehicleIds, hasDashboardFilter]);

  const cityOptions = useMemo(() => {
    const cityIds = new Set(fleetDevices.map(device => device.vehicle?.cityId ?? device.cityId ?? null));
    const options = cities.filter(city => cityIds.has(city.id)).map(city => ({ id: city.id, name: city.name }));
    if (cityIds.has(null)) options.push({ id: '__unassigned__', name: 'Unassigned' });
    return options;
  }, [cities, fleetDevices]);
  const groupOptions = useMemo(() => {
    const vehicleIds = new Set(fleetDevices.map(device => device.vehicle?.id).filter((id): id is string => !!id));
    const options = vehicleGroups.filter(group => group.vehicleIds.some(id => vehicleIds.has(id)));
    const assignedIds = new Set(options.flatMap(group => group.vehicleIds));
    if ([...vehicleIds].some(id => !assignedIds.has(id))) options.push({ id: '__unassigned__', name: 'Unassigned', vehicleIds: [...vehicleIds].filter(id => !assignedIds.has(id)) });
    return options;
  }, [fleetDevices, vehicleGroups]);

  const statusCounts = useMemo(() => {
    const c = { moving: 0, idle: 0, parked: 0, offline: 0 };
    filteredLivePoints.forEach(pt => c[vehicleStatus(pt)]++);
    return c;
  }, [filteredLivePoints]);

  const ignitionCounts = useMemo(() => {
    let on = 0, off = 0;
    filteredLivePoints.forEach(pt => {
      const age = (Date.now() - new Date(pt.timestamp).getTime()) / 60000;
      if (age > 10) return;
      if (pt.ignition) on++; else off++;
    });
    return { on, off };
  }, [filteredLivePoints]);

  const deviceHealth = useMemo(() => ({
    online: filteredHealthDevices.filter(d => d.connection === 'online').length,
    delayed: filteredHealthDevices.filter(d => d.connection === 'delayed').length,
    offline: filteredHealthDevices.filter(d => d.connection === 'offline' || d.connection === 'never_seen').length,
    issues: filteredHealthDevices.filter(d => d.issues.length > 0).length,
  }), [filteredHealthDevices]);

  const totalVehicles = filteredLivePoints.length;
  const orgName = user?.organizationName || '';
  const agoLabel = fmtAgo(Date.now() - lastRefreshed);

  const dueMaintenance = filteredMaintenance.filter(m => m.isDue);

  const expiryWarnings = useMemo(() => filteredExpiring.filter(d => {
    const days = daysUntil(d.expiresAt);
    return days <= 30;
  }), [filteredExpiring]);

  const geofenceAlerts = useMemo(() =>
    filteredAlerts.filter(l => l.alertType === 'geofence' || l.alertType === 'poi').slice(0, 8),
  [filteredAlerts]);

  const offlineLong = useMemo(() => filteredHealthDevices.filter(d => {
    if (d.connection !== 'offline' && d.connection !== 'never_seen') return false;
    if (!d.lastPacketAt) return true;
    const age = (Date.now() - new Date(d.lastPacketAt).getTime()) / 3600000;
    return age >= 1;
  }), [filteredHealthDevices]);

  const totalMileageToday = useMemo(() => filteredMileage.reduce((s, r) => s + r.kmToday, 0), [filteredMileage]);

  return (
    <div style={{ padding: '24px 28px', overflowY: 'auto', height: '100%' }}>

      {/* Header */}
      <div style={{ marginBottom: 22, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#111' }}>
            {orgName ? `${orgName} — Fleet Overview` : 'Fleet Overview'}
          </div>
          <div style={{ fontSize: 12, color: '#999', marginTop: 3 }}>Live snapshot of your fleet and devices</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => fetchAll(true)}
            disabled={refreshing || loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 12px', border: '1px solid #e8e8e8', borderRadius: 5, background: '#fff', color: refreshing ? '#dc2626' : '#555', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
          >
            <IconRefresh size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }}/>
            Refresh
          </button>
          <span style={{ fontSize: 11, color: '#aaa' }}>
            {loading ? <><IconActivity size={12}/> Loading...</> : <><IconCheck size={12} color="#16a34a"/> {agoLabel}</>}
          </span>
        </div>
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {(cityOptions.length > 0 || groupOptions.length > 0) && <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#6b7280', fontSize: 11, fontWeight: 700 }}><IconFilter size={14}/> Filter fleet</span>
        {cityOptions.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#6b7280', fontSize: 11 }}>
          City
          <select aria-label="Filter dashboard by city" value={selectedCityId} onChange={event => setSelectedCityId(event.target.value)} style={filterSelectStyle}>
            <option value="">All cities</option>
            {cityOptions.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
          </select>
        </label>}
        {groupOptions.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#6b7280', fontSize: 11 }}>
          Vehicle group
          <select aria-label="Filter dashboard by vehicle group" value={selectedGroupId} onChange={event => setSelectedGroupId(event.target.value)} style={filterSelectStyle}>
            <option value="">All groups</option>
            {groupOptions.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
        </label>}
        {hasDashboardFilter && <button type="button" onClick={() => { setSelectedCityId(''); setSelectedGroupId(''); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 31, border: 0, background: 'transparent', color: '#dc2626', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}><IconClose size={13}/> Clear filters</button>}
      </div>}

      {/* Fleet Status KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10, marginBottom: 16 }}>
        {[
          { icon: <IconKey size={17} color="#16a34a"/>, label: 'Ignition ON', value: ignitionCounts.on, color: '#16a34a' },
          { icon: <IconKeyOff size={17} color="#6b7280"/>, label: 'Ignition OFF', value: ignitionCounts.off, color: '#6b7280' },
          { icon: <IconCar size={17} color="#16a34a"/>, label: 'Moving', value: statusCounts.moving, color: '#16a34a' },
          { icon: <IconZzz size={17} color="#f59e0b"/>, label: 'Idle', value: statusCounts.idle, color: '#f59e0b' },
          { icon: <IconParking size={17} color="#6b7280"/>, label: 'Parked', value: statusCounts.parked, color: '#6b7280' },
          { icon: <IconWifiOff size={17} color="#dc2626"/>, label: 'Offline', value: statusCounts.offline, color: '#dc2626' },
        ].map(kpi => (
          <div key={kpi.label} style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {kpi.icon}
              <span style={{ fontSize: 11, color: '#999', fontWeight: 600 }}>{kpi.label}</span>
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: kpi.color, lineHeight: 1 }}>
              {loading ? '—' : kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Device Health + Recent Alerts + Maintenance */}
      <div style={{ display: 'grid', gridTemplateColumns: canViewDeviceHealth ? '1fr 1.2fr 1fr' : '1.2fr 1fr', gap: 14, marginBottom: 14 }}>

        {/* Device Health */}
        {canViewDeviceHealth && <div style={CARD}>
          <div style={LABEL}>Device Health</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {[
              { label: 'Online', value: deviceHealth.online, color: '#16a34a', icon: <IconWifi size={13} color="#16a34a"/> },
              { label: 'Delayed (2–10 min)', value: deviceHealth.delayed, color: '#f59e0b', icon: <IconActivity size={13} color="#f59e0b"/> },
              { label: 'Offline / Never seen', value: deviceHealth.offline, color: '#dc2626', icon: <IconWifiOff size={13} color="#dc2626"/> },
              { label: 'With issues', value: deviceHealth.issues, color: '#7c3aed', icon: <IconAlertTriangle size={13} color="#7c3aed"/> },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 0', borderBottom: '1px solid #f6f6f6' }}>
                {item.icon}
                <span style={{ flex: 1, fontSize: 12, color: '#555' }}>{item.label}</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: item.value > 0 ? item.color : '#ccc' }}>{loading ? '—' : item.value}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, fontSize: 11, color: '#aaa' }}>Total: {loading ? '—' : filteredHealthDevices.length} devices</div>
        </div>}

        {/* Recent Alerts */}
        {canDo('alerts', 'view') && (
          <div style={CARD}>
            <div style={LABEL}>Recent Alert Events</div>
            {loading ? (
              <div style={{ fontSize: 12, color: '#bbb' }}>Loading…</div>
            ) : filteredAlerts.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 0', color: '#16a34a' }}>
                <IconCircleCheck size={16}/>
                <span style={{ fontSize: 13, fontWeight: 600 }}>No recent alerts</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {filteredAlerts.slice(0, 7).map(log => {
                  const age = Math.round((Date.now() - new Date(log.triggeredAt).getTime()) / 60000);
                  const ageStr = age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;
                  return (
                    <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f9fafb' }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#dc2626', flexShrink: 0 }}/>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {log.alertName}
                        </div>
                        <div style={{ fontSize: 10, color: '#aaa' }}>{log.vehiclePlate ?? '—'} · {ageStr}</div>
                      </div>
                    </div>
                  );
                })}
                {filteredAlerts.length > 7 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>+{filteredAlerts.length - 7} more</div>}
              </div>
            )}
          </div>
        )}

        {/* Maintenance / Expiring Devices */}
        <div style={CARD}>
          {canDo('maintenance', 'view') && dueMaintenance.length > 0 ? (
            <>
              <div style={LABEL}>Maintenance Due</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {dueMaintenance.slice(0, 5).map(m => (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f9fafb' }}>
                    <IconTool size={13} color="#f59e0b"/>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.vehicleLicensePlate ?? '—'}
                      </div>
                      <div style={{ fontSize: 10, color: '#aaa' }}>{m.serviceType}</div>
                    </div>
                    <span style={{ fontSize: 10, color: '#dc2626', background: '#fef2f2', borderRadius: 4, padding: '2px 6px', fontWeight: 700 }}>Due</span>
                  </div>
                ))}
                {dueMaintenance.length > 5 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>+{dueMaintenance.length - 5} more</div>}
              </div>
            </>
          ) : filteredExpiring.length > 0 ? (
            <>
              <div style={LABEL}>Expiring Devices</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {filteredExpiring.slice(0, 5).map(d => {
                  const days = daysUntil(d.expiresAt);
                  return (
                    <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f9fafb' }}>
                      <IconCpu size={13} color={days <= 0 ? '#dc2626' : days <= 7 ? '#f59e0b' : '#6b7280'}/>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.vehicle?.licensePlate ?? d.imei}
                        </div>
                      </div>
                      <span style={{ fontSize: 10, color: days <= 0 ? '#dc2626' : '#f59e0b', background: days <= 0 ? '#fef2f2' : '#fffbeb', borderRadius: 4, padding: '2px 6px', fontWeight: 700 }}>
                        {days <= 0 ? 'Expired' : `${days}d`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div style={LABEL}>Fleet Summary</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#555' }}>Total vehicles tracked</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: '#111' }}>{loading ? '—' : totalVehicles}</span>
                </div>
                {canViewDeviceHealth && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#555' }}>Online devices</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: '#16a34a' }}>{loading ? '—' : deviceHealth.online}</span>
                </div>}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#555' }}>Active alerts</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: filteredAlerts.length > 0 ? '#dc2626' : '#111' }}>
                    {loading ? '—' : filteredAlerts.length}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Offline Devices Table */}
      {canViewDeviceHealth && !loading && filteredHealthDevices.filter(d => d.connection === 'offline' || d.connection === 'never_seen').length > 0 && (
        <div style={{ ...CARD, marginBottom: 14 }}>
          <div style={LABEL}>
            Offline / Never Connected Devices ({filteredHealthDevices.filter(d => d.connection === 'offline' || d.connection === 'never_seen').length})
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Vehicle', 'Last Seen', 'Signal', 'Issues'].map(h => (
                  <th key={h} style={{ textAlign: 'left', fontSize: 10, fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: 0.5, padding: '0 12px 10px 0', borderBottom: '1px solid #f0f0f0' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredHealthDevices.filter(d => d.connection === 'offline' || d.connection === 'never_seen').slice(0, 8).map(d => {
                const age = d.lastPacketAt ? Math.max(0, Math.floor((Date.now() - new Date(d.lastPacketAt).getTime()) / 60000)) : null;
                const ageStr = age === null ? 'Never' : age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;
                return (
                  <tr key={d.deviceId}>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 12, color: '#111', borderBottom: '1px solid #f9fafb' }}>{d.vehicle?.licensePlate ?? d.vehicle?.name ?? '—'}</td>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 11.5, color: '#dc2626', borderBottom: '1px solid #f9fafb' }}>{ageStr}</td>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 11.5, color: '#555', borderBottom: '1px solid #f9fafb' }}>{d.gsmSignal != null ? `${d.gsmSignal}/4` : '—'}</td>
                    <td style={{ padding: '8px 0', borderBottom: '1px solid #f9fafb' }}>
                      {d.issues.length > 0
                        ? <span style={{ fontSize: 10, color: '#dc2626', background: '#fef2f2', borderRadius: 4, padding: '2px 6px' }}>{d.issues[0]}</span>
                        : <span style={{ color: '#aaa', fontSize: 11 }}>—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Subscription / Expiry Warning Banner ── */}
      {!loading && expiryWarnings.length > 0 && (
        <div style={{ ...CARD, marginBottom: 14, borderLeft: '4px solid #f59e0b', background: '#fffbeb' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <IconAlertCircle size={15} color="#f59e0b" />
            <span style={{ ...LABEL, marginBottom: 0, color: '#92400e' }}>
              Subscription Expiry Warning — {expiryWarnings.length} vehicle{expiryWarnings.length > 1 ? 's' : ''}
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {expiryWarnings.map(d => {
              const days = daysUntil(d.expiresAt);
              const color = days <= 0 ? '#dc2626' : days <= 7 ? '#ea580c' : '#92400e';
              const bg = days <= 0 ? '#fef2f2' : days <= 7 ? '#fff7ed' : '#fefce8';
              return (
                <div key={d.id} style={{ background: bg, border: `1px solid ${color}30`, borderRadius: 7, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#111' }}>{d.vehicle?.licensePlate ?? d.imei}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color, background: 'transparent' }}>
                    {days <= 0 ? 'Expired' : `${days}d left`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Row: Daily Mileage + Geofence Notifications + Last Seen Summary ── */}
      {!loading && (filteredMileage.length > 0 || geofenceAlerts.length > 0 || (canViewDeviceHealth && offlineLong.length > 0)) && (
        <div style={{ display: 'grid', gridTemplateColumns: canViewDeviceHealth ? '1fr 1fr 1fr' : '1fr 1fr', gap: 14, marginBottom: 14 }}>

          {/* Daily Mileage */}
          <div style={CARD}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
              <IconGauge size={14} color="#2563eb" />
              <span style={{ ...LABEL, marginBottom: 0 }}>Today's Mileage</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: '#2563eb', fontWeight: 700 }}>
                {totalMileageToday.toLocaleString(undefined, { maximumFractionDigits: 0 })} km total
              </span>
            </div>
            {filteredMileage.length === 0 ? (
              <div style={{ fontSize: 12, color: '#bbb' }}>No movement recorded today.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {filteredMileage.slice(0, 7).map(r => (
                  <div key={r.imei} style={{ display: 'flex', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f9fafb' }}>
                    <span style={{ flex: 1, fontSize: 12, color: '#333', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.plate ?? r.imei}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#2563eb', minWidth: 50, textAlign: 'right' }}>{r.kmToday.toLocaleString()} km</span>
                  </div>
                ))}
                {filteredMileage.length > 7 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>+{filteredMileage.length - 7} more vehicles</div>}
              </div>
            )}
          </div>

          {/* Geofence Notifications */}
          <div style={CARD}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
              <IconMapPin size={14} color="#7c3aed" />
              <span style={{ ...LABEL, marginBottom: 0 }}>Geofence Events</span>
            </div>
            {geofenceAlerts.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#16a34a', padding: '4px 0' }}>
                <IconCircleCheck size={15} />
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>No geofence events today</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {geofenceAlerts.map(log => {
                  const age = Math.round((Date.now() - new Date(log.triggeredAt).getTime()) / 60000);
                  const ageStr = age < 60 ? `${age}m ago` : `${Math.floor(age / 60)}h ago`;
                  const event = (log as any).payload?.event as string | undefined;
                  const gfName = (log as any).payload?.geofenceName as string | undefined;
                  return (
                    <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f9fafb' }}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', background: event === 'enter' ? '#16a34a' : '#dc2626', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {log.vehiclePlate ?? '—'} {event ? `• ${event}` : ''}
                        </div>
                        <div style={{ fontSize: 10, color: '#aaa' }}>{gfName ?? log.alertName} · {ageStr}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Last Seen Summary */}
          {canViewDeviceHealth && <div style={CARD}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
              <IconClock size={14} color="#dc2626" />
              <span style={{ ...LABEL, marginBottom: 0 }}>Long Offline Vehicles</span>
            </div>
            {offlineLong.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#16a34a', padding: '4px 0' }}>
                <IconCircleCheck size={15} />
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>All vehicles seen recently</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {offlineLong.slice(0, 7).map(d => {
                  const age = d.lastPacketAt ? (Date.now() - new Date(d.lastPacketAt).getTime()) / 3600000 : null;
                  const ageStr = age === null ? 'Never seen' : age < 24 ? `${Math.floor(age)}h offline` : `${Math.floor(age / 24)}d offline`;
                  const color = age === null || age >= 24 ? '#dc2626' : '#f59e0b';
                  return (
                    <div key={d.deviceId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f9fafb' }}>
                      <IconWifiOff size={12} color={color} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.vehicle?.licensePlate ?? d.vehicle?.name ?? '—'}
                        </div>
                        <div style={{ fontSize: 10, color }}>Last seen: {ageStr}</div>
                      </div>
                    </div>
                  );
                })}
                {offlineLong.length > 7 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>+{offlineLong.length - 7} more</div>}
              </div>
            )}
          </div>}
        </div>
      )}

      {/* Expiring Devices full table if maintenance not shown */}
      {!loading && filteredExpiring.length > 0 && !canDo('maintenance', 'view') && (
        <div style={{ ...CARD, marginBottom: 14 }}>
          <div style={LABEL}>Expiring Devices ({filteredExpiring.length})</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Vehicle', 'IMEI', 'Expires', 'Status'].map(h => (
                  <th key={h} style={{ textAlign: 'left', fontSize: 10, fontWeight: 700, color: '#aaa', textTransform: 'uppercase', letterSpacing: 0.5, padding: '0 12px 10px 0', borderBottom: '1px solid #f0f0f0' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredExpiring.map(d => {
                const days = daysUntil(d.expiresAt);
                return (
                  <tr key={d.id}>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 12, color: '#111', borderBottom: '1px solid #f9fafb' }}>{d.vehicle?.licensePlate ?? '—'}</td>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 11.5, fontFamily: 'monospace', color: '#555', borderBottom: '1px solid #f9fafb' }}>{d.imei}</td>
                    <td style={{ padding: '8px 12px 8px 0', fontSize: 11.5, color: '#555', borderBottom: '1px solid #f9fafb' }}>
                      {fmtDate(d.expiresAt)}
                    </td>
                    <td style={{ padding: '8px 0', borderBottom: '1px solid #f9fafb' }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: days <= 0 ? '#dc2626' : days <= 7 ? '#f59e0b' : '#6b7280', background: days <= 0 ? '#fef2f2' : days <= 7 ? '#fffbeb' : '#f9fafb', borderRadius: 4, padding: '2px 6px' }}>
                        {days <= 0 ? 'Expired' : days <= 7 ? `${days}d left` : `${days}d left`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
