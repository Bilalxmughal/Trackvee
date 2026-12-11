import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthProvider';
// Metro must resolve the TypeScript source extension in this workspace import.
import { CLIENT_PORTAL_PERMISSION_CATALOG, DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS } from '../../../../packages/types/src/portal-permissions';

type RoleMap = Record<string, string[]>;
type OrgPerm = Record<string, boolean | string[] | Record<string, Record<string, boolean>> | null>;
const FALLBACK: Record<string, RoleMap> = {
  client_owner: { map: ['view'], vehicles: ['view'], alerts: ['view','add','edit','delete'], geofences: ['view','add','edit','delete'], pois: ['view','add','edit','delete'], 'driver-behavior': ['view','edit'], maintenance: ['view','add','edit','delete'], reports: ['view'], users: ['view','add','edit','delete'], engine_cut: ['view'] },
  client_super_admin: { map: ['view'], vehicles: ['view'], alerts: ['view','add','edit','delete'], geofences: ['view','add','edit','delete'], pois: ['view','add','edit','delete'], 'driver-behavior': ['view','edit'], maintenance: ['view','add','edit','delete'], reports: ['view'], users: ['view','add','edit'], engine_cut: ['view'] },
  client_admin: { map: ['view'], vehicles: ['view'], alerts: ['view'], geofences: ['view'], pois: ['view'], 'driver-behavior': ['view'], maintenance: ['view','add','edit'], reports: ['view'], users: ['view','add','edit'] },
  client_user: { map: ['view'], vehicles: ['view'], alerts: ['view'], 'driver-behavior': ['view'], maintenance: ['view'], reports: ['view'] },
};
const B2C_CLIENT_USER_FALLBACK: RoleMap = {
  ...DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS.client_user_b2c,
};
interface PermissionValue { canDo: (feature: string, action?: string) => boolean; loading: boolean; }
const Context = createContext<PermissionValue | null>(null);

export function PortalPermissionsProvider({ children }: React.PropsWithChildren) {
  const { user } = useAuth();
  const [permissions, setPermissions] = useState<RoleMap>({ map: ['view'] });
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(null);
  useEffect(() => {
    if (!user) { setPermissions({ map: ['view'] }); setResolvedUserId(null); return; }
    let current = true;
    Promise.allSettled([
      api.get<Record<string, RoleMap>>('/role-portal-permissions'),
      user.role === 'client_owner'
        ? Promise.resolve(null)
        : api.get<OrgPerm | null>(`/org-permissions/${user.id}`).then(r => r.data),
    ])
      .then(([rolesResult, orgResult]) => {
        if (!current) return;
        const roleKey = user.role === 'client_user' && user.organizationType === 'b2c' ? 'client_user_b2c' : user.role;
        const roleMap = rolesResult.status === 'fulfilled' ? rolesResult.value.data[roleKey] : undefined;
        const orgPerm = orgResult.status === 'fulfilled' ? orgResult.value : null;
        const fallback = roleKey === 'client_user_b2c' ? B2C_CLIENT_USER_FALLBACK : FALLBACK[user.role] ?? { map: ['view'] };
        const next: RoleMap = { ...fallback, ...(roleMap ?? {}) };
        const b2cOverrides = roleKey === 'client_user_b2c' && orgPerm?.featureOverrides && typeof orgPerm.featureOverrides === 'object'
          ? orgPerm.featureOverrides as Record<string, Record<string, boolean>>
          : null;
        if (b2cOverrides) {
          for (const definition of CLIENT_PORTAL_PERMISSION_CATALOG) {
            const actionOverrides = b2cOverrides[definition.key];
            const roleActions = next[definition.key] ?? [];
            const effective = definition.actions.filter(action => {
              const override = actionOverrides?.[action];
              return typeof override === 'boolean' ? override : roleActions.includes(action);
            });
            if (actionOverrides?.view === false) next[definition.key] = [];
            else {
              if (definition.actions.includes('view') && effective.some(action => action !== 'view') && !effective.includes('view')) effective.unshift('view');
              next[definition.key] = effective;
            }
          }
        } else if (orgPerm) for (const [feature, prefix] of Object.entries({
          vehicles: 'vehicles', alerts: 'alerts', geofences: 'geofences', pois: 'pois',
          'driver-behavior': 'driverBehavior', reports: 'reports', users: 'users',
          maintenance: 'maintenance',
        })) {
          const actions = feature === 'reports' ? ['view'] : feature === 'driver-behavior' ? ['view', 'edit'] : ['view', 'add', 'edit', 'delete'];
          const roleActions = next[feature] ?? [];
          next[feature] = actions.filter(action => {
            const override = orgPerm[`${prefix}${action[0]!.toUpperCase()}${action.slice(1)}`];
            return typeof override === 'boolean' ? override : roleActions.includes(action);
          });
        }
        setPermissions(next);
        setResolvedUserId(user.id);
      })
      .catch(() => { if (current) { setPermissions(user.role === 'client_user' && user.organizationType === 'b2c' ? B2C_CLIENT_USER_FALLBACK : FALLBACK[user.role] ?? { map: ['view'] }); setResolvedUserId(user.id); } });
    return () => { current = false; };
  }, [user?.id, user?.role, user?.organizationType]);
  const value = useMemo(() => ({
    canDo: (feature: string, action = 'view') => resolvedUserId === user?.id && !!permissions[feature]?.includes(action),
    loading: !!user && resolvedUserId !== user.id,
  }), [permissions, resolvedUserId, user?.id]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function usePortalPermissions() {
  const value = useContext(Context);
  if (!value) throw new Error('usePortalPermissions must be used within PortalPermissionsProvider');
  return value;
}
