export type InternalStaffRole = 'super_admin' | 'admin' | 'ops' | 'live_ops' | 'agent' | 'chat_support' | 'viewer';

export const INTERNAL_PERMISSION_ACTIONS = [
  'view', 'add', 'edit', 'delete', 'import', 'export', 'execute', 'assign', 'revoke', 'manage', 'upload',
] as const;

export type InternalPermissionAction = typeof INTERNAL_PERMISSION_ACTIONS[number];
export type InternalRolePermissions = Record<string, InternalPermissionAction[]>;

export interface InternalPermissionDefinition {
  key: string;
  label: string;
  group: string;
  actions: readonly InternalPermissionAction[];
  parentKey?: string;
}

const CRUD = ['view', 'add', 'edit', 'delete'] as const satisfies readonly InternalPermissionAction[];
const VIEW = ['view'] as const satisfies readonly InternalPermissionAction[];

export const INTERNAL_PERMISSION_CATALOG: readonly InternalPermissionDefinition[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'Core', actions: VIEW },
  { key: 'map', label: 'Live Map', group: 'Core', actions: VIEW },
  { key: 'command-center', label: 'Command Center', group: 'Operations', actions: VIEW },
  { key: 'command-center.engine-cut', label: 'Engine Cut / Restore', group: 'Operations', parentKey: 'command-center', actions: ['view', 'execute'] },
  { key: 'telemetry', label: 'Telemetry', group: 'Operations', actions: ['view', 'export'] },
  { key: 'clients', label: 'Clients', group: 'Corporate', actions: [...CRUD, 'export'] },
  { key: 'clients.details', label: 'Client Details', group: 'Corporate', parentKey: 'clients', actions: CRUD },
  { key: 'client-users', label: 'Client Users', group: 'Corporate', actions: CRUD },
  { key: 'client-users.permissions', label: 'Client User Permissions', group: 'Corporate', parentKey: 'client-users', actions: ['view', 'edit'] },
  { key: 'vehicles', label: 'Vehicles', group: 'Fleet Management', actions: [...CRUD, 'import', 'export'] },
  { key: 'vehicles.assignment', label: 'Tracker Assignment', group: 'Fleet Management', parentKey: 'vehicles', actions: ['view', 'assign'] },
  { key: 'vehicles.lifecycle', label: 'Vehicle Lifecycle', group: 'Fleet Management', parentKey: 'vehicles', actions: ['view', 'edit'] },
  { key: 'vehicles.odometer', label: 'Odometer', group: 'Fleet Management', parentKey: 'vehicles', actions: ['view', 'edit'] },
  { key: 'vehicles.live-share', label: 'Live Share', group: 'Fleet Management', parentKey: 'vehicles', actions: ['view', 'add', 'edit', 'delete'] },
  { key: 'vehicles.commands', label: 'Vehicle Commands', group: 'Fleet Management', parentKey: 'vehicles', actions: ['view', 'execute'] },
  { key: 'maintenance', label: 'Maintenance', group: 'Fleet Management', actions: CRUD },
  { key: 'driver-behavior', label: 'Driver Behavior', group: 'Fleet Management', actions: ['view', 'edit', 'delete', 'export'] },
  { key: 'driver-behavior.settings', label: 'Scoring Settings', group: 'Fleet Management', parentKey: 'driver-behavior', actions: ['view', 'edit', 'manage'] },
  { key: 'devices', label: 'Devices', group: 'Operations', actions: [...CRUD, 'import', 'export'] },
  { key: 'devices.assignment', label: 'Device Assignment History', group: 'Operations', parentKey: 'devices', actions: ['view', 'assign'] },
  { key: 'devices.commands', label: 'Device Commands', group: 'Operations', parentKey: 'devices', actions: ['view', 'execute'] },
  { key: 'device-health', label: 'Device Health', group: 'Operations', actions: VIEW },
  { key: 'financial-pricing', label: 'Pricing', group: 'Financial', actions: CRUD },
  { key: 'financial-statements', label: 'Client Statements', group: 'Financial', actions: ['view', 'add', 'edit', 'delete', 'export'] },
  { key: 'financial-billing', label: 'Billing Dashboard', group: 'Financial', actions: VIEW },
  { key: 'airlines', label: 'Airline Client', group: 'Services', actions: VIEW },
  { key: 'airlines.dashboard', label: 'Airlines Dashboard', group: 'Services', parentKey: 'airlines', actions: VIEW },
  { key: 'airlines.clients', label: 'Airline Clients', group: 'Services', parentKey: 'airlines', actions: CRUD },
  { key: 'airlines.crew', label: 'Crew', group: 'Services', parentKey: 'airlines', actions: CRUD, },
  { key: 'airlines.flights', label: 'Flights', group: 'Services', parentKey: 'airlines', actions: [...CRUD, 'import', 'export'] },
  { key: 'airlines.duty-sheets', label: 'Duty Sheets', group: 'Services', parentKey: 'airlines', actions: ['view', 'upload', 'edit', 'manage'] },
  { key: 'airlines.vehicles', label: 'Assigned Vehicles', group: 'Services', parentKey: 'airlines', actions: ['view', 'add', 'delete', 'assign', 'revoke'] },
  { key: 'airlines.trips', label: 'Trips', group: 'Services', parentKey: 'airlines', actions: ['view', 'delete', 'export'] },
  { key: 'airlines.settings', label: 'Airline Settings', group: 'Services', parentKey: 'airlines', actions: CRUD },
  { key: 'users', label: 'User Management', group: 'Administration', actions: [...CRUD, 'revoke', 'export'] },
  { key: 'roles', label: 'Role Access', group: 'Administration', actions: ['view', 'manage'] },
  { key: 'audit-logs', label: 'Audit Logs', group: 'Administration', actions: ['view', 'export'] },
  { key: 'reports', label: 'Reports', group: 'Administration', actions: ['view', 'export'] },
  { key: 'reports.saved', label: 'Saved Reports', group: 'Administration', parentKey: 'reports', actions: ['view', 'add', 'delete'] },
  { key: 'reports.schedules', label: 'Scheduled Reports', group: 'Administration', parentKey: 'reports', actions: CRUD },
  { key: 'settings', label: 'Settings', group: 'Administration', actions: VIEW },
  { key: 'settings.cities', label: 'Cities', group: 'Administration', parentKey: 'settings', actions: CRUD },
  { key: 'settings.notifications', label: 'Alert Notifications', group: 'Administration', parentKey: 'settings', actions: ['view', 'add', 'edit', 'delete', 'manage'] },
  { key: 'settings.website', label: 'Website Settings', group: 'Administration', parentKey: 'settings', actions: ['view', 'edit'] },
  { key: 'settings.app', label: 'App Settings', group: 'Administration', parentKey: 'settings', actions: ['view', 'edit'] },
  { key: 'notification-sounds', label: 'Notification Sounds', group: 'Administration', actions: ['view', 'add', 'edit', 'delete', 'manage'] },
  { key: 'push-notifications', label: 'Mobile Push Notifications', group: 'Administration', actions: ['view', 'add', 'edit', 'export'] },
  { key: 'app-tracking', label: 'Mobile App Tracking', group: 'Administration', actions: ['view', 'export'] },
  { key: 'server-operations', label: 'Server', group: 'Administration', actions: ['view', 'execute'] },
  { key: 'setup', label: 'Setup Guide', group: 'Administration', actions: VIEW },
  { key: 'alerts', label: 'Alerts', group: 'Global Features', actions: CRUD },
  { key: 'geofences', label: 'Geofences', group: 'Global Features', actions: CRUD },
  { key: 'pois', label: 'Points of Interest', group: 'Global Features', actions: CRUD },
  { key: 'speed-zones', label: 'Speed Zones', group: 'Global Features', actions: CRUD },
  { key: 'vehicle-groups', label: 'Vehicle Groups', group: 'Global Features', actions: CRUD },
  { key: 'uploads', label: 'File Uploads', group: 'Global Features', actions: ['upload'] },
];

const PAGE_DEFAULTS: Record<string, Record<string, InternalPermissionAction[]>> = {
  ops: {
    dashboard: ['view'], map: ['view'], 'command-center': ['view'], clients: ['view', 'add', 'edit'],
    'client-users': ['view', 'add', 'edit'], vehicles: ['view', 'add', 'edit'], devices: ['view', 'add', 'edit'],
    'device-health': ['view'], airlines: ['view', 'add', 'edit'], 'airlines.flights': ['view', 'add', 'edit', 'delete', 'import', 'export'], 'airlines.duty-sheets': ['view', 'upload', 'edit', 'manage'], 'driver-behavior': ['view'],
    maintenance: ['view', 'add', 'edit'], 'audit-logs': ['view'], reports: ['view'], setup: ['view'],
    'notification-sounds': ['view', 'add', 'edit'], 'financial-pricing': ['view'], 'financial-statements': ['view', 'add'], 'financial-billing': ['view'],
    alerts: ['view', 'add', 'edit', 'delete'], geofences: ['view', 'add', 'edit', 'delete'],
    pois: ['view', 'add', 'edit', 'delete'], 'speed-zones': ['view', 'add', 'edit', 'delete'],
    'vehicle-groups': ['view', 'add', 'edit', 'delete'], uploads: ['upload'],
  },
  live_ops: { dashboard: ['view'], map: ['view'], telemetry: ['view'], clients: ['view'], vehicles: ['view'], devices: ['view'], maintenance: ['view'], alerts: ['view', 'add', 'edit'], geofences: ['view', 'add', 'edit'], pois: ['view', 'add', 'edit'], 'speed-zones': ['view', 'add', 'edit'], 'vehicle-groups': ['view'], 'driver-behavior': ['view'] },
  agent: { dashboard: ['view'], map: ['view'], clients: ['view'], vehicles: ['view'], devices: ['view'], alerts: ['view'] },
  chat_support: { dashboard: ['view'], clients: ['view'], alerts: ['view'] },
  viewer: { dashboard: ['view'], map: ['view'], clients: ['view'], vehicles: ['view'], maintenance: ['view'], devices: ['view'], 'device-health': ['view'], setup: ['view'], alerts: ['view'], geofences: ['view'], pois: ['view'], 'driver-behavior': ['view'], 'speed-zones': ['view'], 'vehicle-groups': ['view'] },
};

function defaultFor(role: InternalStaffRole): InternalRolePermissions {
  const isFullAccess = role === 'super_admin' || role === 'admin';
  const allowed = new Map<string, Set<string>>();
  if (!isFullAccess) {
    for (const [key, grantActions] of Object.entries(PAGE_DEFAULTS[role] ?? {})) {
      const actions = allowed.get(key) ?? new Set<string>();
      for (const action of grantActions) actions.add(action);
      allowed.set(key, actions);
    }
    if (role === 'ops') {
      allowed.set('command-center.engine-cut', new Set(['view', 'execute']));
      allowed.set('vehicles.commands', new Set(['view', 'execute']));
      allowed.set('devices.commands', new Set(['view', 'execute']));
      allowed.set('vehicles.assignment', new Set(['view', 'assign']));
      allowed.set('devices.assignment', new Set(['view', 'assign']));
      allowed.set('airlines.vehicles', new Set(['view', 'add', 'delete', 'assign', 'revoke']));
    }
  }

  const result: InternalRolePermissions = {};
  for (const item of INTERNAL_PERMISSION_CATALOG) {
    if (isFullAccess) {
      result[item.key] = [...item.actions];
      continue;
    }
    const direct = allowed.get(item.key);
    if (direct) {
      result[item.key] = item.actions.filter(action => direct.has(action));
      continue;
    }
    const parentActions = item.parentKey ? allowed.get(item.parentKey) : undefined;
    result[item.key] = parentActions
      ? item.actions.filter(action => parentActions.has(action))
      : [];
  }
  return result;
}

export const DEFAULT_INTERNAL_ROLE_PERMISSIONS: Record<string, InternalRolePermissions> = {
  super_admin: defaultFor('super_admin'),
  admin: defaultFor('admin'),
  ops: defaultFor('ops'),
  live_ops: defaultFor('live_ops'),
  agent: defaultFor('agent'),
  chat_support: defaultFor('chat_support'),
  viewer: defaultFor('viewer'),
};

export const INTERNAL_STAFF_ROLES: readonly InternalStaffRole[] = ['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer'];
export const LOCKED_INTERNAL_ROLES: readonly InternalStaffRole[] = ['super_admin'];
