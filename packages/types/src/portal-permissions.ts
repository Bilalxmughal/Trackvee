export type PortalPermissionAction = 'view' | 'add' | 'edit' | 'delete' | 'import' | 'export' | 'execute' | 'assign' | 'revoke' | 'manage' | 'upload';

export interface PortalPermissionDefinition {
  key: string;
  label: string;
  group: string;
  actions: readonly PortalPermissionAction[];
}

const CRUD = ['view', 'add', 'edit', 'delete'] as const;

// This catalog drives the Admin matrix, Portal visibility and API role defaults.
// Keep a feature here whenever a client can access it through a portal page, panel or action.
export const CLIENT_PORTAL_PERMISSION_CATALOG: readonly PortalPermissionDefinition[] = [
  { key: 'dashboard',         label: 'Dashboard',           group: 'Core',       actions: ['view'] },
  { key: 'map',               label: 'Live Map',            group: 'Core',       actions: ['view'] },
  { key: 'vehicles',          label: 'Vehicles',            group: 'Fleet',      actions: CRUD },
  { key: 'vehicle-groups',    label: 'Vehicle Groups',      group: 'Fleet',      actions: CRUD },
  { key: 'device-health',     label: 'Device Health',       group: 'Fleet',      actions: ['view'] },
  { key: 'alerts',            label: 'Alerts',              group: 'Operations', actions: CRUD },
  { key: 'geofences',         label: 'Geofences',           group: 'Operations', actions: CRUD },
  { key: 'pois',              label: 'POIs',                group: 'Operations', actions: CRUD },
  { key: 'driver-behavior',   label: 'Driver Behavior',     group: 'Operations', actions: ['view', 'edit'] },
  { key: 'maintenance',       label: 'Maintenance',         group: 'Operations', actions: CRUD },
  { key: 'reports',           label: 'Reports',             group: 'Operations', actions: ['view', 'export'] },
  { key: 'saved-reports',     label: 'Saved Reports',       group: 'Operations', actions: ['view', 'add', 'delete'] },
  { key: 'scheduled-reports', label: 'Scheduled Reports',   group: 'Operations', actions: ['view', 'add', 'edit', 'delete'] },
  { key: 'share-links',       label: 'Live Sharing',        group: 'Operations', actions: CRUD },
  { key: 'engine_cut',        label: 'Command Center',      group: 'Operations', actions: ['execute'] },
  { key: 'users',             label: 'Users',               group: 'Management', actions: CRUD },
];

export const CLIENT_PORTAL_ROLE_KEYS = ['client_owner', 'client_super_admin', 'client_admin', 'client_user', 'client_user_b2c'] as const;

export const DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS: Record<string, Record<string, PortalPermissionAction[]>> = {
  client_owner: {
    dashboard: ['view'], map: ['view'], vehicles: [...CRUD], 'vehicle-groups': [...CRUD], 'device-health': ['view'],
    alerts: [...CRUD], geofences: [...CRUD], pois: [...CRUD], 'driver-behavior': ['view', 'edit'], maintenance: [...CRUD],
    reports: ['view', 'export'], 'saved-reports': ['view', 'add', 'delete'], 'scheduled-reports': [...CRUD], 'share-links': [...CRUD], engine_cut: ['execute'], users: [...CRUD],
  },
  client_super_admin: {
    dashboard: ['view'], map: ['view'], vehicles: [...CRUD], 'vehicle-groups': [...CRUD], 'device-health': ['view'],
    alerts: [...CRUD], geofences: [...CRUD], pois: [...CRUD], 'driver-behavior': ['view', 'edit'], maintenance: [...CRUD],
    reports: ['view', 'export'], 'saved-reports': ['view', 'add', 'delete'], 'scheduled-reports': [...CRUD], 'share-links': [...CRUD], engine_cut: ['execute'], users: ['view', 'add', 'edit'],
  },
  client_admin: {
    dashboard: ['view'], map: ['view'], vehicles: ['view'], 'vehicle-groups': ['view', 'edit'], 'device-health': ['view'],
    alerts: ['view'], geofences: ['view'], pois: ['view'], 'driver-behavior': ['view', 'edit'], maintenance: ['view', 'add', 'edit'],
    reports: ['view', 'export'], 'saved-reports': ['view', 'add', 'delete'], 'scheduled-reports': [...CRUD], 'share-links': ['view'], users: ['view', 'add', 'edit'],
  },
  client_user: {
    dashboard: ['view'], map: ['view'], vehicles: ['view'], 'vehicle-groups': ['view'], 'device-health': ['view'],
    alerts: ['view'], 'driver-behavior': ['view'], maintenance: ['view'], reports: ['view', 'export'], 'saved-reports': ['view', 'add', 'delete'], 'scheduled-reports': [...CRUD], 'share-links': ['view'],
  },
  client_user_b2c: {
    dashboard: ['view'], map: ['view'], vehicles: ['view'], 'device-health': ['view'], alerts: ['view'], 'share-links': ['view'],
  },
};

export const CLIENT_PORTAL_GROUPS = [...new Set(CLIENT_PORTAL_PERMISSION_CATALOG.map(page => page.group))];

export function portalFeatureActions(feature: string): readonly PortalPermissionAction[] {
  return CLIENT_PORTAL_PERMISSION_CATALOG.find(page => page.key === feature)?.actions ?? [];
}
