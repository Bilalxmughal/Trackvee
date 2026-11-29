import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/client';
import { DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS } from '../../../../packages/types/src/portal-permissions.js';

// Map of role → page/feature → allowed actions
export type OrgPermsMap = Record<string, Record<string, string[]>>;

interface OrgRolePermsContextValue {
  perms: OrgPermsMap;
  loading: boolean;
  canOrgDo: (role: string, feature: string, action: string) => boolean;
  updatePerms: (next: OrgPermsMap) => Promise<void>;
}

const Ctx = createContext<OrgRolePermsContextValue | null>(null);

const FALLBACK: OrgPermsMap = DEFAULT_CLIENT_PORTAL_ROLE_PERMISSIONS;

function mergeRolePerms(saved: OrgPermsMap): OrgPermsMap {
  const merged: OrgPermsMap = { ...FALLBACK };
  for (const [role, features] of Object.entries(saved)) {
    merged[role] = { ...(FALLBACK[role] ?? {}), ...features };
  }
  return merged;
}

export function OrgRolePermsProvider({ children }: { children: ReactNode }) {
  const [perms, setPerms] = useState<OrgPermsMap>(FALLBACK);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<OrgPermsMap>('/role-portal-permissions')
      .then(r => { if (Object.keys(r.data).length > 0) setPerms(mergeRolePerms(r.data)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function canOrgDo(role: string, feature: string, action: string): boolean {
    return !!(perms[role]?.[feature]?.includes(action));
  }

  async function updatePerms(next: OrgPermsMap): Promise<void> {
    await api.put('/role-portal-permissions', next);
    setPerms(next);
  }

  return (
    <Ctx.Provider value={{ perms, loading, canOrgDo, updatePerms }}>
      {children}
    </Ctx.Provider>
  );
}

export function useOrgRolePerms() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useOrgRolePerms outside OrgRolePermsProvider');
  return ctx;
}
