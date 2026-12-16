import { useCallback, useEffect, useMemo, useState } from 'react';
import { AirplaneIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { UserRole } from '@yotrack/types';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import FormField, { FormActions, inputStyle } from '../components/FormField';
import Spinner from '../components/Spinner';
import TableCard from '../components/TableCard';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';

type AirlineOption = { id: string; name: string; organizationId: string | null };
type FlightRoute = {
  id: string; airlineId: string; flightNumber: string; originCode: string; destinationCode: string;
  baseCode: 'LHE' | 'ISB' | 'KHI'; isActive: boolean; createdAt: string; updatedAt: string;
};
type FlightForm = Pick<FlightRoute, 'flightNumber' | 'originCode' | 'destinationCode' | 'baseCode' | 'isActive'>;
const blankForm: FlightForm = { flightNumber: '', originCode: '', destinationCode: '', baseCode: 'LHE', isActive: true };
const baseOptions = ['LHE', 'ISB', 'KHI'] as const;

export default function AirlineFlightsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = (user?.role ?? 'viewer') as UserRole;
  const canAdd = can(role, 'airlines.flights', 'add');
  const canEdit = can(role, 'airlines.flights', 'edit');
  const canDelete = can(role, 'airlines.flights', 'delete');
  const [airlines, setAirlines] = useState<AirlineOption[]>([]);
  const [airlineId, setAirlineId] = useState('');
  const [routes, setRoutes] = useState<FlightRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [baseFilter, setBaseFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FlightForm>(blankForm);

  const refreshRoutes = useCallback(async (id = airlineId) => {
    if (!id) { setRoutes([]); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const { data } = await api.get<FlightRoute[]>(`/airlines/${id}/flights`);
      setRoutes(data);
    } catch (e: any) {
      const message = e.response?.data?.message || 'Could not load airline flights';
      setError(message); toast(message, 'error');
    } finally { setLoading(false); }
  }, [airlineId, toast]);

  useEffect(() => {
    api.get<AirlineOption[]>('/airlines/flight-clients').then(({ data }) => {
      const options = data.filter(item => item.organizationId);
      setAirlines(options);
      setAirlineId(options[0]?.id ?? '');
    }).catch((e: any) => {
      const message = e.response?.data?.message || 'Could not load airline clients';
      setError(message); toast(message, 'error');
    });
  }, [toast]);
  useEffect(() => { void refreshRoutes(airlineId); }, [airlineId, refreshRoutes]);

  const filtered = useMemo(() => routes.filter(route =>
    (baseFilter === 'All' || route.baseCode === baseFilter)
    && `${route.flightNumber} ${route.originCode} ${route.destinationCode}`.toLowerCase().includes(search.trim().toLowerCase())),
  [routes, baseFilter, search]);
  const baseCounts = useMemo(() => Object.fromEntries(baseOptions.map(base => [base, routes.filter(route => route.baseCode === base).length])), [routes]);

  const openCreate = () => { setEditingId(null); setForm(blankForm); setModalOpen(true); };
  const openEdit = (route: FlightRoute) => {
    setEditingId(route.id);
    setForm({ flightNumber: route.flightNumber, originCode: route.originCode, destinationCode: route.destinationCode, baseCode: route.baseCode, isActive: route.isActive });
    setModalOpen(true);
  };
  const save = async () => {
    if (!airlineId) return;
    const payload = { ...form, flightNumber: form.flightNumber.trim().toUpperCase(), originCode: form.originCode.trim().toUpperCase(), destinationCode: form.destinationCode.trim().toUpperCase() };
    setBusy(true);
    try {
      if (editingId) await api.patch(`/airlines/${airlineId}/flights/${editingId}`, payload);
      else await api.post(`/airlines/${airlineId}/flights`, payload);
      toast(editingId ? 'Flight route updated' : 'Flight route added');
      setModalOpen(false); await refreshRoutes(airlineId);
    } catch (e: any) { toast(e.response?.data?.message || 'Could not save flight route', 'error'); }
    finally { setBusy(false); }
  };
  const remove = async (route: FlightRoute) => {
    if (!window.confirm(`Delete flight ${route.flightNumber} · ${route.originCode} → ${route.destinationCode}?`)) return;
    try {
      await api.delete(`/airlines/${airlineId}/flights/${route.id}`);
      toast('Flight route deleted'); await refreshRoutes(airlineId);
    } catch (e: any) { toast(e.response?.data?.message || 'Could not delete flight route', 'error'); }
  };

  return <div>
    <PageHeader title="Airline Flights" subtitle="Manage flight sectors and assign the operating base used to separate duty sheet work." action={<div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
      <select aria-label="Airline client" value={airlineId} onChange={e => setAirlineId(e.target.value)} style={{ ...inputStyle, minWidth: 200 }}><option value="">Select airline client</option>{airlines.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      {canAdd && <button type="button" onClick={openCreate} disabled={!airlineId} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', border: 0, borderRadius: 8, background: '#dc2626', color: '#fff', padding: '10px 14px', fontWeight: 600, cursor: 'pointer', opacity: airlineId ? 1 : .6 }}><PlusIcon size={16} />Add flight</button>}
    </div>} />
    {!airlines.length && !loading && <div style={{ margin: '0 24px 16px', padding: 16, border: '1px solid var(--border)', borderRadius: 9, color: 'var(--muted)' }}>No airline is linked to a client organization yet. Link one in Airline Clients, then return here.</div>}
    <div style={{ margin: '0 24px 16px', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--surface)', color: 'var(--muted)', fontSize: 12 }}>
      <strong style={{ color: 'var(--text)' }}>Base rule:</strong> a route containing LHE always belongs to LHE, including LHE → ISB and ISB → LHE. For routes between ISB and KHI, choose the operating base explicitly here.
    </div>
    <div style={{ display: 'flex', gap: 8, padding: '0 24px 12px', flexWrap: 'wrap', alignItems: 'center' }}>
      {['All', ...baseOptions].map(base => <button key={base} type="button" onClick={() => setBaseFilter(base)} style={{ border: `1px solid ${baseFilter === base ? '#dc2626' : 'var(--border)'}`, color: baseFilter === base ? '#dc2626' : 'var(--text)', background: baseFilter === base ? '#fff5f5' : 'transparent', borderRadius: 8, padding: '7px 12px', cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>{base} <span style={{ color: 'var(--muted)' }}>{base === 'All' ? routes.length : baseCounts[base as keyof typeof baseCounts]}</span></button>)}
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search flight or route" aria-label="Search flight routes" style={{ ...inputStyle, width: 220, marginLeft: 'auto' }} />
    </div>
    {error && <div role="alert" style={{ margin: '0 24px 12px', color: '#b91c1c', fontSize: 12 }}>{error}</div>}
    {loading ? <Spinner style={{ height: 220 }} /> : <div style={{ padding: '0 24px 24px' }}><TableCard style={{ padding: 0 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead><tr>{['Flight No.', 'From', 'To', 'Base', 'Status', 'Actions'].map(label => <th key={label} style={{ padding: '11px 12px', textAlign: 'left', color: 'var(--muted)', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{label}</th>)}</tr></thead>
      <tbody>{filtered.map(route => <tr key={route.id} style={{ borderBottom: '1px solid var(--border)' }}>
        <td style={{ padding: '12px', fontWeight: 700, color: 'var(--text)' }}><AirplaneIcon size={15} style={{ verticalAlign: 'middle', marginRight: 7, color: '#dc2626' }} />{route.flightNumber}</td>
        <td style={{ padding: '12px', color: 'var(--text)' }}>{route.originCode}</td><td style={{ padding: '12px', color: 'var(--text)' }}>{route.destinationCode}</td>
        <td style={{ padding: '12px', fontWeight: 700, color: '#dc2626' }}>{route.baseCode}</td>
        <td style={{ padding: '12px', color: route.isActive ? '#15803d' : 'var(--muted)' }}>{route.isActive ? 'Active' : 'Inactive'}</td>
        <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>{canEdit && <button title="Edit flight" onClick={() => openEdit(route)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 6, background: 'transparent', color: 'var(--text)', cursor: 'pointer', marginRight: 6 }}><PencilSimpleIcon size={15} /></button>}{canDelete && <button title="Delete flight" onClick={() => void remove(route)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 6, background: 'transparent', color: '#b91c1c', cursor: 'pointer' }}><TrashIcon size={15} /></button>}</td>
      </tr>)}
      {!filtered.length && <tr><td colSpan={6} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>{routes.length ? 'No flights match these filters.' : 'No flights configured for this airline yet.'}</td></tr>}</tbody>
    </table></TableCard></div>}
    <Modal open={modalOpen} title={editingId ? 'Edit flight route' : 'Add flight route'} onClose={() => setModalOpen(false)} width={520}>
      <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          <FormField label="Flight number"><input required maxLength={20} value={form.flightNumber} onChange={e => setForm(old => ({ ...old, flightNumber: e.target.value.toUpperCase() }))} placeholder="100" style={inputStyle} /></FormField>
          <FormField label="Operating base"><select required value={form.baseCode} onChange={e => setForm(old => ({ ...old, baseCode: e.target.value as FlightForm['baseCode'] }))} style={inputStyle}>{baseOptions.map(base => <option key={base} value={base}>{base}</option>)}</select></FormField>
          <FormField label="From airport"><input required minLength={3} maxLength={3} pattern="[A-Za-z0-9]{3}" value={form.originCode} onChange={e => setForm(old => ({ ...old, originCode: e.target.value.toUpperCase() }))} placeholder="LHE" style={inputStyle} /></FormField>
          <FormField label="To airport"><input required minLength={3} maxLength={3} pattern="[A-Za-z0-9]{3}" value={form.destinationCode} onChange={e => setForm(old => ({ ...old, destinationCode: e.target.value.toUpperCase() }))} placeholder="ISB" style={inputStyle} /></FormField>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text)', fontSize: 12, margin: '4px 0 14px' }}><input type="checkbox" checked={form.isActive} onChange={e => setForm(old => ({ ...old, isActive: e.target.checked }))} /> Active for duty-sheet matching</label>
        <FormActions onClose={() => setModalOpen(false)} loading={busy} submitLabel={editingId ? 'Save changes' : 'Add flight'} />
      </form>
    </Modal>
  </div>;
}
