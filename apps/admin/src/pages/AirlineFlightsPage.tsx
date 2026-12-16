import { useCallback, useEffect, useMemo, useState } from 'react';
import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { UserRole } from '@yotrack/types';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import FormField, { FormActions, inputStyle } from '../components/FormField';
import Spinner from '../components/Spinner';
import TableCard from '../components/TableCard';
import ImportExportActions from '../components/ImportExportActions';
import CsvImportModal from '../components/CsvImportModal';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';

type AirlineOption = { id: string; name: string; organizationId: string | null };
type FlightRoute = {
  id: string; airlineId: string; flightNumber: string; cityName: string | null;
  baseCode: 'LHE' | 'ISB' | 'KHI'; isActive: boolean; createdAt: string; updatedAt: string;
};
type FlightForm = Pick<FlightRoute, 'flightNumber' | 'baseCode' | 'isActive'>;
const blankForm: FlightForm = { flightNumber: '', baseCode: 'LHE', isActive: true };
const baseOptions = [
  { code: 'LHE', city: 'Lahore' },
  { code: 'ISB', city: 'Islamabad' },
  { code: 'KHI', city: 'Karachi' },
] as const;
const getBaseCity = (baseCode: string) => baseOptions.find(item => item.code === baseCode)?.city ?? 'Needs review';

function parseCsvDocument(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (index === 0 && char === '\uFEFF') continue;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') quoted = false;
      else value += char;
      continue;
    }
    if (char === '"' && value.length === 0) quoted = true;
    else if (char === ',') { row.push(value.trim()); value = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(value.trim()); value = '';
      if (row.some(cell => cell.length > 0)) rows.push(row);
      row = [];
    } else value += char;
  }
  if (quoted) throw new Error('CSV contains an unfinished quoted field');
  row.push(value.trim());
  if (row.some(cell => cell.length > 0)) rows.push(row);
  return rows;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const csv = `\uFEFF${rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: filename });
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AirlineFlightsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = (user?.role ?? 'viewer') as UserRole;
  const canAdd = can(role, 'airlines.flights', 'add');
  const canEdit = can(role, 'airlines.flights', 'edit');
  const canDelete = can(role, 'airlines.flights', 'delete');
  const canImport = can(role, 'airlines.flights', 'import');
  const canExport = can(role, 'airlines.flights', 'export');
  const [airlines, setAirlines] = useState<AirlineOption[]>([]);
  const [airlineId, setAirlineId] = useState('');
  const [routes, setRoutes] = useState<FlightRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedRouteIds, setSelectedRouteIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [bulkDeleteText, setBulkDeleteText] = useState('');
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [error, setError] = useState('');
  const [baseFilter, setBaseFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FlightForm>(blankForm);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: Array<{ rowNumber: number; flightNumber: string; reason: string }> } | null>(null);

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
    && `${route.flightNumber} ${route.baseCode} ${route.cityName ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())),
  [routes, baseFilter, search]);
  const selectedRoutes = filtered.filter(route => selectedRouteIds.has(route.id));
  const allFilteredSelected = filtered.length > 0 && filtered.every(route => selectedRouteIds.has(route.id));
  const someFilteredSelected = filtered.some(route => selectedRouteIds.has(route.id));
  useEffect(() => { setSelectedRouteIds(new Set()); }, [airlineId, baseFilter, search]);
  const toggleRouteSelection = (routeId: string, checked: boolean) => setSelectedRouteIds(previous => {
    const next = new Set(previous);
    if (checked) next.add(routeId); else next.delete(routeId);
    return next;
  });
  const toggleFilteredSelection = (checked: boolean) => setSelectedRouteIds(previous => {
    const next = new Set(previous);
    filtered.forEach(route => checked ? next.add(route.id) : next.delete(route.id));
    return next;
  });
  const baseCounts = useMemo(() => Object.fromEntries(baseOptions.map(({ code }) => [code, routes.filter(route => route.baseCode === code).length])), [routes]);

  const openCreate = () => { setEditingId(null); setForm(blankForm); setModalOpen(true); };
  const openEdit = (route: FlightRoute) => {
    setEditingId(route.id);
    setForm({ flightNumber: route.flightNumber, baseCode: route.baseCode, isActive: route.isActive });
    setModalOpen(true);
  };
  const save = async () => {
    if (!airlineId) return;
    const payload = { ...form, flightNumber: form.flightNumber.trim().toUpperCase() };
    setBusy(true);
    try {
      if (editingId) await api.patch(`/airlines/${airlineId}/flights/${editingId}`, payload);
      else await api.post(`/airlines/${airlineId}/flights`, payload);
      toast(editingId ? 'Flight updated' : 'Flight added');
      setModalOpen(false); await refreshRoutes(airlineId);
    } catch (e: any) { toast(e.response?.data?.message || 'Could not save flight route', 'error'); }
    finally { setBusy(false); }
  };
  const remove = async (route: FlightRoute) => {
    if (!window.confirm(`Delete flight ${route.flightNumber}?`)) return;
    try {
      await api.delete(`/airlines/${airlineId}/flights/${route.id}`);
      toast('Flight deleted'); await refreshRoutes(airlineId);
    } catch (e: any) { toast(e.response?.data?.message || 'Could not delete flight route', 'error'); }
  };
  const deleteSelected = async () => {
    if (!canDelete || bulkDeleteBusy || bulkDeleteText !== 'DELETE' || !airlineId || !selectedRoutes.length) return;
    setBulkDeleteBusy(true);
    const results = await Promise.allSettled(selectedRoutes.map(route => api.delete(`/airlines/${airlineId}/flights/${route.id}`)));
    const deletedIds = new Set<string>();
    const failedIds = new Set<string>();
    results.forEach((result, index) => (result.status === 'fulfilled' ? deletedIds : failedIds).add(selectedRoutes[index].id));
    setSelectedRouteIds(failedIds);
    setBulkDeleteConfirm(false);
    setBulkDeleteText('');
    if (deletedIds.size) toast(`${deletedIds.size} flight${deletedIds.size === 1 ? '' : 's'} deleted`);
    if (failedIds.size) toast(`${failedIds.size} flight${failedIds.size === 1 ? '' : 's'} could not be deleted`, 'error');
    await refreshRoutes(airlineId);
    setBulkDeleteBusy(false);
  };

  const downloadSample = () => downloadCsv('airline-flights-sample.csv', [
    ['Flight Number', 'Base', 'City', 'Active'],
    ['100', 'LHE', 'Lahore', 'true'],
    ['300', 'ISB', 'Islamabad', 'true'],
    ['500', 'KHI', 'Karachi', 'true'],
  ]);

  const exportFlights = async () => {
    if (!airlineId) return;
    try {
      const { data } = await api.get<FlightRoute[]>(`/airlines/${airlineId}/flights/export`);
      downloadCsv(`airline-flights-${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Flight Number', 'Base', 'City', 'Active'],
        ...data.filter(route => (baseFilter === 'All' || route.baseCode === baseFilter)
          && `${route.flightNumber} ${route.baseCode} ${route.cityName ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
          .map(route => [route.flightNumber, route.baseCode, route.cityName ?? getBaseCity(route.baseCode), route.isActive ? 'true' : 'false']),
      ]);
    } catch (e: any) { toast(e.response?.data?.message || 'Could not export airline flights', 'error'); }
  };

  const importFlights = async () => {
    if (!airlineId || !importFile) { toast('Choose a CSV file first', 'error'); return; }
    if (importFile.size > 1_000_000) { toast('CSV file must be smaller than 1 MB', 'error'); return; }
    setImporting(true); setImportResult(null);
    try {
      const rows = parseCsvDocument(await importFile.text());
      if (rows.length < 2) throw new Error('CSV must include a header and at least one flight row');
      const header = rows[0].map(value => value.trim().toLowerCase().replace(/[^a-z]/g, ''));
      const index = { flightNumber: header.indexOf('flightnumber'), base: header.indexOf('base'), city: header.indexOf('city'), active: header.indexOf('active') };
      if (index.flightNumber < 0 || index.base < 0 || index.city < 0) throw new Error('CSV must contain Flight Number, Base, and City columns');
      if (rows.length - 1 > 500) throw new Error('Import is limited to 500 flight rows at a time');

      const skipped: Array<{ rowNumber: number; flightNumber: string; reason: string }> = [];
      const items: Array<{ flightNumber: string; baseCode: FlightRoute['baseCode']; cityName: string; isActive: boolean; sourceRow: number }> = [];
      const seen = new Set<string>();
      rows.slice(1).forEach((cells, offset) => {
        const rowNumber = offset + 2;
        const flightNumber = (cells[index.flightNumber] ?? '').trim().toUpperCase();
        const baseCode = (cells[index.base] ?? '').trim().toUpperCase();
        const cityName = (cells[index.city] ?? '').trim();
        const activeValue = index.active < 0 || !(cells[index.active] ?? '').trim() ? 'true' : cells[index.active].trim().toLowerCase();
        const normalizedCity = baseOptions.find(base => base.city.toLowerCase() === cityName.toLowerCase())?.city;
        const key = flightNumber;
        let reason = '';
        if (!/^[A-Z0-9]{1,20}$/.test(flightNumber)) reason = 'Flight number is missing or invalid';
        else if (!baseOptions.some(base => base.code === baseCode)) reason = 'Base must be LHE, ISB, or KHI';
        else if (!normalizedCity || normalizedCity !== getBaseCity(baseCode)) reason = 'City does not match the selected base';
        else if (!['true', 'false', 'yes', 'no', '1', '0'].includes(activeValue)) reason = 'Active must be true or false';
        else if (seen.has(key)) reason = 'Flight number is repeated in this file';
        if (reason) {
          skipped.push({ rowNumber, flightNumber: flightNumber || '—', reason });
          return;
        }
        seen.add(key);
        items.push({ flightNumber, baseCode: baseCode as FlightRoute['baseCode'], cityName: normalizedCity!, isActive: ['true', 'yes', '1'].includes(activeValue), sourceRow: rowNumber });
      });
      if (!items.length) { setImportResult({ imported: 0, skipped }); return; }
      const { data } = await api.post<{ imported: number; skipped: typeof skipped }>(`/airlines/${airlineId}/flights/import`, { items });
      setImportResult({ imported: data.imported, skipped: [...skipped, ...data.skipped] });
      await refreshRoutes(airlineId);
      toast(`${data.imported} flight(s) imported`);
    } catch (e: any) {
      const message = e.response?.data?.message || e.message || 'Could not import airline flights';
      toast(Array.isArray(message) ? message.join('; ') : message, 'error');
    } finally { setImporting(false); }
  };

  return <div>
    <PageHeader title="Airline Flights" subtitle="Assign each flight number to its operating base and city for duty-sheet matching." action={<div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
      <select aria-label="Airline client" value={airlineId} onChange={e => setAirlineId(e.target.value)} style={{ ...inputStyle, minWidth: 200 }}><option value="">Select airline client</option>{airlines.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      <ImportExportActions
        onExport={canExport ? () => void exportFlights() : undefined}
        onImport={canImport ? () => { setImportOpen(true); setImportFile(null); setImportResult(null); } : undefined}
        disabled={!airlineId}
      >
        {canAdd && <button type="button" onClick={openCreate} disabled={!airlineId} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', border: 0, borderRadius: 8, background: '#dc2626', color: '#fff', padding: '7px 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer', opacity: airlineId ? 1 : .6 }}><PlusIcon size={16} />Add flight</button>}
      </ImportExportActions>
    </div>} />
    {!airlines.length && !loading && <div style={{ margin: '0 24px 16px', padding: 16, border: '1px solid var(--border)', borderRadius: 9, color: 'var(--muted)' }}>No airline is linked to a client organization yet. Link one in Airline Clients, then return here.</div>}
    <div style={{ margin: '0 24px 16px', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--surface)', color: 'var(--muted)', fontSize: 12 }}>
      Duty-sheet flight numbers are matched against this airline's active list. The selected base determines the city group; unmatched flights need review.
    </div>
    <div style={{ display: 'flex', gap: 8, padding: '0 24px 12px', flexWrap: 'wrap', alignItems: 'center' }}>
      {['All', ...baseOptions.map(item => item.code)].map(base => <button key={base} type="button" onClick={() => setBaseFilter(base)} style={{ border: `1px solid ${baseFilter === base ? '#dc2626' : 'var(--border)'}`, color: baseFilter === base ? '#dc2626' : 'var(--text)', background: baseFilter === base ? '#fff5f5' : 'transparent', borderRadius: 8, padding: '7px 12px', cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>{base === 'All' ? 'All' : `${base} · ${getBaseCity(base)}`} <span style={{ color: 'var(--muted)' }}>{base === 'All' ? routes.length : baseCounts[base as keyof typeof baseCounts]}</span></button>)}
      {canDelete && selectedRoutes.length > 0 && <>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{selectedRoutes.length} selected</span>
        <button type="button" onClick={() => { setBulkDeleteText(''); setBulkDeleteConfirm(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 11px', border: '1px solid #fecaca', borderRadius: 7, background: '#fff7f7', color: '#dc2626', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>
          <TrashIcon size={14} />Delete selected
        </button>
      </>}
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search flight or city" aria-label="Search airline flights" style={{ ...inputStyle, width: 220, marginLeft: 'auto' }} />
    </div>
    {error && <div role="alert" style={{ margin: '0 24px 12px', color: '#b91c1c', fontSize: 12 }}>{error}</div>}
    {loading ? <Spinner style={{ height: 220 }} /> : <div style={{ padding: '0 24px 24px' }}><TableCard style={{ padding: 0 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead><tr>{canDelete && <th style={{ width: 38, padding: '11px 12px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}><input type="checkbox" aria-label="Select all filtered flights" aria-checked={someFilteredSelected && !allFilteredSelected ? 'mixed' : allFilteredSelected} checked={allFilteredSelected} ref={element => { if (element) element.indeterminate = someFilteredSelected && !allFilteredSelected; }} onChange={event => toggleFilteredSelection(event.currentTarget.checked)} /></th>}{['Flight number', 'Base', 'City', 'Status', 'Actions'].map(label => <th key={label} style={{ padding: '11px 12px', textAlign: 'left', color: 'var(--muted)', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{label}</th>)}</tr></thead>
      <tbody style={{ fontWeight: 400 }}>{filtered.map(route => <tr key={route.id} style={{ borderBottom: '1px solid var(--border)' }}>
        {canDelete && <td style={{ padding: '12px' }}><input type="checkbox" aria-label={`Select flight ${route.flightNumber}`} checked={selectedRouteIds.has(route.id)} onChange={event => toggleRouteSelection(route.id, event.currentTarget.checked)} /></td>}
        <td style={{ padding: '12px', fontWeight: 400, color: 'var(--text)' }}>{route.flightNumber}</td>
        <td style={{ padding: '12px', fontWeight: 400, color: '#dc2626' }}>{route.baseCode}</td>
        <td style={{ padding: '12px', color: 'var(--text)' }}>{route.cityName ?? getBaseCity(route.baseCode)}</td>
        <td style={{ padding: '12px', color: route.isActive ? '#15803d' : 'var(--muted)' }}>{route.isActive ? 'Active' : 'Inactive'}</td>
        <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>{canEdit && <button title="Edit flight" onClick={() => openEdit(route)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 6, background: 'transparent', color: 'var(--text)', cursor: 'pointer', marginRight: 6 }}><PencilSimpleIcon size={15} /></button>}{canDelete && <button title="Delete flight" onClick={() => void remove(route)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: 6, background: 'transparent', color: '#b91c1c', cursor: 'pointer' }}><TrashIcon size={15} /></button>}</td>
      </tr>)}
      {!filtered.length && <tr><td colSpan={canDelete ? 6 : 5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>{routes.length ? 'No flights match these filters.' : 'No flights configured for this airline yet.'}</td></tr>}</tbody>
    </table></TableCard></div>}
    <Modal open={bulkDeleteConfirm} title="Delete selected flights" onClose={() => { if (!bulkDeleteBusy) { setBulkDeleteConfirm(false); setBulkDeleteText(''); } }} width={460}>
      <p style={{ fontSize: 13, color: 'var(--text)', marginBottom: 10 }}>This permanently deletes <strong>{selectedRoutes.length} selected flight records</strong>. Type <strong>DELETE</strong> to confirm.</p>
      <div style={{ maxHeight: 112, overflowY: 'auto', marginBottom: 14, padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', color: 'var(--muted)', fontSize: 12, lineHeight: 1.7 }}>
        {selectedRoutes.slice(0, 6).map(route => <div key={route.id}>{route.flightNumber} · {route.baseCode} · {route.cityName ?? getBaseCity(route.baseCode)}</div>)}
        {selectedRoutes.length > 6 && <div>and {selectedRoutes.length - 6} more…</div>}
      </div>
      <input style={{ ...inputStyle, marginBottom: 16 }} value={bulkDeleteText} onChange={event => setBulkDeleteText(event.target.value)} placeholder="Type DELETE" autoFocus disabled={bulkDeleteBusy} />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" disabled={bulkDeleteBusy} onClick={() => { setBulkDeleteConfirm(false); setBulkDeleteText(''); }} style={{ padding: '7px 16px', border: '1px solid var(--border)', borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: bulkDeleteBusy ? 'not-allowed' : 'pointer' }}>Cancel</button>
        <button type="button" disabled={bulkDeleteText !== 'DELETE' || bulkDeleteBusy || !selectedRoutes.length} onClick={() => void deleteSelected()} style={{ padding: '7px 16px', background: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? '#dc2626' : 'var(--border)', color: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? '#fff' : 'var(--muted)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? 'pointer' : 'not-allowed' }}>{bulkDeleteBusy ? 'Deleting…' : 'Delete selected'}</button>
      </div>
    </Modal>
    <Modal open={modalOpen} title={editingId ? 'Edit flight' : 'Add flight'} onClose={() => setModalOpen(false)} width={520}>
      <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          <FormField label="Flight number"><input required maxLength={20} value={form.flightNumber} onChange={e => setForm(old => ({ ...old, flightNumber: e.target.value.toUpperCase() }))} placeholder="100" style={inputStyle} /></FormField>
          <FormField label="Operating base"><select required value={form.baseCode} onChange={e => setForm(old => ({ ...old, baseCode: e.target.value as FlightForm['baseCode'] }))} style={inputStyle}>{baseOptions.map(base => <option key={base.code} value={base.code}>{base.code}</option>)}</select></FormField>
          <FormField label="City"><input readOnly value={getBaseCity(form.baseCode)} style={{ ...inputStyle, background: 'var(--surface)', color: 'var(--muted)' }} /></FormField>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text)', fontSize: 12, margin: '4px 0 14px' }}><input type="checkbox" checked={form.isActive} onChange={e => setForm(old => ({ ...old, isActive: e.target.checked }))} /> Active for duty-sheet matching</label>
        <FormActions onClose={() => setModalOpen(false)} loading={busy} submitLabel={editingId ? 'Save changes' : 'Add flight'} />
      </form>
    </Modal>
    <CsvImportModal
      open={importOpen}
      title="Import Airline Flights"
      description="CSV columns: Flight Number, Base, City, Active. Existing flight numbers are skipped, so edit an existing row to change its base. Maximum 500 rows per import."
      file={importFile}
      loading={importing}
      loadingLabel="Importing…"
      submitLabel="Import flights"
      onDownloadSample={downloadSample}
      onFileChange={file => { setImportFile(file); setImportResult(null); }}
      onSubmit={() => void importFlights()}
      onClose={() => setImportOpen(false)}
    >
      {importResult && <div style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}>
          <strong>{importResult.imported} flight(s) imported</strong><span style={{ color: 'var(--muted)' }}> · {importResult.skipped.length} row(s) skipped</span>
          {!!importResult.skipped.length && <div style={{ maxHeight: 180, overflowY: 'auto', marginTop: 10 }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Row', 'Flight number', 'Reason'].map(label => <th key={label} style={{ textAlign: 'left', padding: '6px 8px', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>{label}</th>)}</tr></thead><tbody>{importResult.skipped.map((item, index) => <tr key={`${item.rowNumber}-${index}`}><td style={{ padding: '6px 8px' }}>{item.rowNumber}</td><td style={{ padding: '6px 8px' }}>{item.flightNumber}</td><td style={{ padding: '6px 8px', color: '#b91c1c' }}>{item.reason}</td></tr>)}</tbody></table></div>}
      </div>}
    </CsvImportModal>
  </div>;
}
