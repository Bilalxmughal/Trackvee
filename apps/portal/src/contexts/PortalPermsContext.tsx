import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { CLIENT_PORTAL_PERMISSION_CATALOG, DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS } from '../../../../packages/types/src/portal-permissions.js';

interface PortalPermsContextValue {
  canDo: (feature: string, action: string) => boolean;
  loading: boolean;
}

const Ctx = createContext<PortalPermsContextValue | null>(null);

const FALLBACK: Record<string, Record<string, string[]>> = DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS;

export function PortalPermsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [perms, setPerms] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { setPerms({}); setResolvedUserId(null); setLoading(false); return; }
    let current = true;
    setLoading(true);
    Promise.allSettled([
      api.get<Record<string, Record<string, string[]>>>('/role-portal-permissions'),
      user.role === 'client_owner'
        ? Promise.resolve(null)
        : api.get<Record<string, boolean | string[] | Record<string, Record<string, boolean>> | null> | null>(`/org-permissions/${user.id}`).then(r => r.data),
    ]).then(([roleResult, orgResult]) => {
      if (!current) return;
      const roleKey = user.role === 'client_user' && user.organizationType === 'b2c' ? 'client_user_b2c' : user.role;
      const roleMap = roleResult.status === 'fulfilled' ? roleResult.value.data[roleKey] : undefined;
      const orgPerm = orgResult.status === 'fulfilled' ? orgResult.value : null;
      const fallbackKey = user.role === 'client_user' && user.organizationType === 'b2c' ? 'client_user_b2c' : user.role;
      const next: Record<string, string[]> = { ...(FALLBACK[fallbackKey] ?? {}), ...(roleMap ?? {}) };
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
      setPerms(next);
      setResolvedUserId(user.id);
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [user?.id, user?.role, user?.organizationType]);

  function canDo(feature: string, action: string): boolean {
    return resolvedUserId === user?.id && !!(perms[feature]?.includes(action));
  }

  return (
    <Ctx.Provider value={{ canDo, loading }}>
      {children}
    </Ctx.Provider>
  );
}

export function usePortalPerms() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePortalPerms outside PortalPermsProvider');
  return ctx;
}
