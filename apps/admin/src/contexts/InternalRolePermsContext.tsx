import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import api from '../api/client';
import {
  DEFAULT_INTERNAL_ROLE_PERMISSIONS,
  INTERNAL_STAFF_ROLES,
  INTERNAL_PERMISSION_CATALOG,
  LOCKED_INTERNAL_ROLES,
  type InternalPermissionAction,
  type InternalRolePermissions,
  type InternalStaffRole,
} from '../config/internal-permissions';
export type InternalRolePermsMap = Record<string, InternalRolePermissions>;

interface InternalRolePermsContextValue {
  perms: InternalRolePermsMap;
  loading: boolean;
  can: (role: string, key: string, action: InternalPermissionAction) => boolean;
  setRolePerms: (role: InternalStaffRole, permissions: InternalRolePermissions) => void;
  saveRolePerms: (role: InternalStaffRole, permissions: InternalRolePermissions) => Promise<void>;
}

const Context = createContext<InternalRolePermsContextValue | null>(null);

function normalize(raw: Partial<InternalRolePermsMap>): InternalRolePermsMap {
  const result = structuredClone(DEFAULT_INTERNAL_ROLE_PERMISSIONS) as InternalRolePermsMap;
  for (const role of INTERNAL_STAFF_ROLES) {
    const stored = raw[role];
    if (!stored) continue;
    for (const [key, actions] of Object.entries(stored)) {
      if (!Array.isArray(actions) || !(key in result[role])) continue;
      const allowed = new Set(INTERNAL_PERMISSION_CATALOG.find(item => item.key === key)?.actions ?? []);
      result[role][key] = actions.filter((action): action is InternalPermissionAction => allowed.has(action as InternalPermissionAction));
    }
  }
  for (const role of LOCKED_INTERNAL_ROLES) {
    result[role] = structuredClone(DEFAULT_INTERNAL_ROLE_PERMISSIONS[role]);
  }
  return result;
}

function denyUnloadedRoles(): InternalRolePermsMap {
  const result = normalize({});
  for (const role of INTERNAL_STAFF_ROLES) {
    if (LOCKED_INTERNAL_ROLES.includes(role)) continue;
    for (const key of Object.keys(result[role])) result[role][key] = [];
  }
  return result;
}

export function InternalRolePermsProvider({ children }: { children: ReactNode }) {
  const [perms, setPerms] = useState<InternalRolePermsMap>(() => normalize({}));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<InternalRolePermsMap>('/role-internal-permissions')
      .then(response => setPerms(normalize(response.data ?? {})))
      .catch(() => setPerms(denyUnloadedRoles()))
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo<InternalRolePermsContextValue>(() => ({
    perms,
    loading,
    can(role, key, action) {
      if (role === 'super_admin' || role === 'admin') return true;
      return !!perms[role]?.[key]?.includes(action);
    },
    setRolePerms(role, permissions) {
      if (LOCKED_INTERNAL_ROLES.includes(role)) return;
      setPerms(current => ({ ...current, [role]: { ...permissions } }));
    },
    async saveRolePerms(role, permissions) {
      if (LOCKED_INTERNAL_ROLES.includes(role)) throw new Error('This role is protected');
      await api.put(`/role-internal-permissions/${role}`, permissions);
      setPerms(current => ({ ...current, [role]: { ...permissions } }));
    },
  }), [perms, loading]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useInternalRolePerms() {
  const context = useContext(Context);
  if (!context) throw new Error('useInternalRolePerms must be used inside InternalRolePermsProvider');
  return context;
}
