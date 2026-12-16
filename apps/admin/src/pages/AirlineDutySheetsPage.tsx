import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowClockwiseIcon as IconRefresh, CheckCircleIcon as IconCheck, FilePdfIcon as IconPdf, PencilSimpleIcon as IconEdit, UploadSimpleIcon as IconUpload, WarningCircleIcon as IconWarning } from '@phosphor-icons/react';
import api from '../api/client';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import FormField, { inputStyle, FormActions } from '../components/FormField';
import Spinner from '../components/Spinner';
import TableCard from '../components/TableCard';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime } from '../utils/date';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import type { UserRole } from '@yotrack/types';

type AirlineOption = { id: string; name: string; organizationId: string | null };
type DutyRow = { id: string; rowIndex: number; rowType: string; sourcePage: number; sourceY: number | null; sequenceNo: string | null; normalizedData: Record<string, unknown>; validationIssues: string[]; status: string };
type DutyImport = { id: string; airlineId: string; originalFileName: string; operationalDate: string | null; status: string; rowCount: number; failureReason?: string | null; createdAt: string; approvedAt: string | null; rows?: DutyRow[] };

const typeLabels: Record<string, string> = {
  'flight-sector': 'Flight sector', 'crew-assignment': 'Crew assignment', standby: 'Standby', deadhead: 'Deadhead', 'deadhead-transport': 'Deadhead transport', unclassified: 'Needs classification',
};
const sectorFields = [
  ['flightNumber', 'Flight number'], ['aircraft', 'Aircraft'], ['base', 'Base'], ['origin', 'Origin'], ['destination', 'Destination'], ['etdUtcTime', 'ETD (UTC)'], ['etaUtcTime', 'ETA (UTC)'], ['etdLocal', 'ETD (local)'], ['etaLocal', 'ETA (local)'], ['operationalDate', 'Operational date'], ['sequenceNo', 'Duty sequence'],
];
const crewFields = [['crewId', 'Airline Crew ID'], ['name', 'Crew name'], ['designation', 'Designation'], ['sequenceNo', 'Duty sequence'], ['base', 'Operating base']];
const baseCities: Record<string, string> = { LHE: 'Lahore', ISB: 'Islamabad', KHI: 'Karachi' };

export default function AirlineDutySheetsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = useInternalRolePerms();
  const role = (user?.role ?? 'client_user') as UserRole;
  const canUpload = can(role, 'airlines.duty-sheets', 'upload');
  const canEdit = can(role, 'airlines.duty-sheets', 'edit');
  const canApprove = can(role, 'airlines.duty-sheets', 'manage');
  const fileRef = useRef<HTMLInputElement>(null);
  const [airlines, setAirlines] = useState<AirlineOption[]>([]);
  const [airlineOptionsError, setAirlineOptionsError] = useState('');
  const [airlineId, setAirlineId] = useState('');
  const [imports, setImports] = useState<DutyImport[]>([]);
  const [selected, setSelected] = useState<DutyImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editorRow, setEditorRow] = useState<DutyRow | null>(null);
  const [editorType, setEditorType] = useState('');
  const [editorValues, setEditorValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [baseFilter, setBaseFilter] = useState('All');

  const refreshImports = useCallback(async (id = airlineId) => {
    if (!id) { setImports([]); setSelected(null); return; }
    setBusy(true);
    try {
      const { data } = await api.get<DutyImport[]>(`/airlines/${id}/duty-sheets/imports`);
      setImports(data);
      if (selected?.id) {
        const match = data.find(item => item.id === selected.id);
        if (match) {
          const detail = await api.get<DutyImport>(`/airlines/${id}/duty-sheets/imports/${match.id}`);
          setSelected(detail.data);
        } else setSelected(null);
      }
    } catch (error: any) {
      toast(error.response?.data?.message || 'Could not load duty sheet imports', 'error');
    } finally { setBusy(false); }
  }, [airlineId, selected?.id, toast]);

  useEffect(() => {
    api.get<AirlineOption[]>('/airlines/duty-sheet-clients').then(({ data }) => {
      const list = data.filter(item => item.organizationId);
      setAirlines(list);
      setAirlineOptionsError('');
      if (list.length) setAirlineId(list[0]!.id);
    }).catch((error: any) => {
      const message = error.response?.data?.message || 'Could not load airline clients. Check your Duty Sheets view permission.';
      setAirlineOptionsError(message);
      toast(message, 'error');
    })
      .finally(() => setPageLoading(false));
  }, [toast]);

  useEffect(() => { void refreshImports(airlineId); }, [airlineId]);

  useEffect(() => {
    if (!selected || !['queued', 'processing'].includes(selected.status)) return;
    const timer = window.setInterval(() => { void refreshImports(airlineId); }, 3000);
    return () => window.clearInterval(timer);
  }, [airlineId, refreshImports, selected?.id, selected?.status]);

  const openImport = async (item: DutyImport) => {
    setBusy(true);
    try {
      const { data } = await api.get<DutyImport>(`/airlines/${airlineId}/duty-sheets/imports/${item.id}`);
      setSelected(data);
    } catch (error: any) { toast(error.response?.data?.message || 'Could not open this import', 'error'); }
    finally { setBusy(false); }
  };

  const upload = async (file?: File) => {
    if (!file || !airlineId) return;
    if (!file.name.toLowerCase().endsWith('.pdf') || file.size > 20 * 1024 * 1024) {
      toast('Choose a PDF file up to 20 MB', 'error'); if (fileRef.current) fileRef.current.value = ''; return;
    }
    setUploading(true);
    try {
      const form = new FormData(); form.append('file', file);
      const { data } = await api.post<DutyImport>(`/airlines/${airlineId}/duty-sheets/imports`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 });
      toast(data.status === 'queued' || data.status === 'processing' ? 'Upload received. The duty sheet is being parsed.' : data.status === 'draft' ? 'Duty sheet parsed. Review the extracted rows before approval.' : 'This exact duty sheet was already imported.');
      await refreshImports(airlineId);
      setSelected(data);
      if (fileRef.current) fileRef.current.value = '';
    } catch (error: any) { toast(error.response?.data?.message || 'Duty sheet could not be imported', 'error'); }
    finally { setUploading(false); }
  };

  const fields = useMemo(() => editorRow?.rowType === 'flight-sector' ? sectorFields : crewFields, [editorRow?.rowType]);
  const openEditor = (row: DutyRow) => {
    setEditorRow(row);
    setEditorType(row.rowType);
    const values: Record<string, string> = {};
    for (const [key] of (row.rowType === 'flight-sector' ? sectorFields : crewFields)) values[key] = String(key === 'sequenceNo' ? row.sequenceNo ?? row.normalizedData.sequenceNo ?? '' : row.normalizedData[key] ?? '');
    setEditorValues(values);
  };
  const saveRow = async () => {
    if (!selected || !editorRow) return;
    setSaving(true);
    try {
      const patch = editorRow.rowType === 'unclassified' ? { ...editorValues, rowType: editorType } : editorValues;
      const { data } = await api.patch<DutyImport>(`/airlines/${airlineId}/duty-sheets/imports/${selected.id}/rows/${editorRow.id}`, patch);
      setSelected(data); setEditorRow(null); toast('Duty sheet row saved');
      await refreshImports(airlineId);
    } catch (error: any) { toast(error.response?.data?.message || 'Could not save row', 'error'); }
    finally { setSaving(false); }
  };
  const approve = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const { data } = await api.post<DutyImport>(`/airlines/${airlineId}/duty-sheets/imports/${selected.id}/approve`);
      setSelected(data); await refreshImports(airlineId); toast('Import review approved');
    } catch (error: any) { toast(error.response?.data?.message || 'Resolve the flagged rows before approval', 'error'); }
    finally { setBusy(false); }
  };

  const allRows = selected?.rows ?? [];
  useEffect(() => { setBaseFilter('All'); }, [selected?.id]);
  const baseRows = allRows.filter(row => row.rowType === 'flight-sector');
  const baseCounts = Object.fromEntries(['LHE', 'ISB', 'KHI'].map(base => [base, baseRows.filter(row => String(row.normalizedData.base ?? '').toUpperCase() === base).length]));
  const unresolvedBaseCount = baseRows.filter(row => !['LHE', 'ISB', 'KHI'].includes(String(row.normalizedData.base ?? '').toUpperCase())).length;
  const visibleRows = baseFilter === 'All' ? allRows : allRows.filter(row => {
    const rowBase = String(row.normalizedData.base ?? '').toUpperCase();
    return baseFilter === 'Needs review' ? !['LHE', 'ISB', 'KHI'].includes(rowBase) : rowBase === baseFilter;
  });
  const invalidCount = allRows.filter(row => row.status !== 'valid').length;
  const selectedAirline = airlines.find(item => item.id === airlineId);
  if (pageLoading) return <Spinner style={{ height: '60vh' }} />;

  return <div>
    <PageHeader title="Airline Duty Sheets" subtitle="Upload a duty sheet, review extracted sectors and crew IDs, then approve the import draft." action={<div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'flex-end', maxWidth: '100%' }}>
      <select value={airlineId} onChange={event => { setAirlineId(event.target.value); setSelected(null); }} style={{ ...inputStyle, minWidth: 0, width: 220, flex: '1 1 220px' }} aria-label="Airline client">
        <option value="">Select airline client</option>{airlines.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={event => void upload(event.target.files?.[0])} />
      {canUpload && <button type="button" disabled={!airlineId || uploading} onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', flex: '0 0 auto', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 38, whiteSpace: 'nowrap', lineHeight: 1.2, fontSize: 12, fontWeight: 600, border: 0, background: '#dc2626', color: '#fff', borderRadius: 8, padding: '9px 14px', cursor: 'pointer', opacity: !airlineId || uploading ? .6 : 1 }}><IconUpload size={16} />{uploading ? 'Uploading PDF…' : 'Upload duty sheet'}</button>}
    </div>} />

    {airlineOptionsError ? <div role="alert" style={{ margin: 24, padding: 20, border: '1px solid #fecaca', background: '#fff5f5', borderRadius: 10, color: '#b91c1c' }}>Airline clients could not be loaded: {airlineOptionsError}</div> : null}
    {!airlineOptionsError && !airlines.length ? <div style={{ margin: 24, padding: 20, border: '1px solid var(--border)', borderRadius: 10, color: 'var(--muted)' }}>No airline is linked to a client organization yet. Open Airline Clients, edit the airline, and choose its Client organization. Then return here to upload duty sheets.</div> : null}
    {airlineId && <div style={{ display: 'grid', gridTemplateColumns: selected ? 'minmax(280px, 0.7fr) minmax(520px, 1.8fr)' : '1fr', gap: 16, padding: '0 24px 24px', alignItems: 'start' }}>
      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
        <div style={{ padding: '13px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>Imports</div><div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{selectedAirline?.name} · last 100</div></div>
          <button title="Refresh imports" onClick={() => void refreshImports()} style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer' }}><IconRefresh size={17} /></button>
        </div>
        {busy && !selected ? <Spinner style={{ height: 120 }} /> : imports.length === 0 ? <div style={{ padding: 22, fontSize: 12, color: 'var(--muted)' }}>No duty sheets imported yet.</div> : imports.map(item => <button key={item.id} onClick={() => void openImport(item)} style={{ width: '100%', padding: '13px 16px', display: 'block', textAlign: 'left', border: 0, borderBottom: '1px solid var(--border)', background: selected?.id === item.id ? 'var(--hover)' : 'transparent', cursor: 'pointer', color: 'var(--text)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><strong style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.originalFileName}</strong><span style={{ fontSize: 10, color: item.status === 'approved' ? '#16a34a' : item.status === 'failed' ? '#dc2626' : item.status === 'draft' ? '#d97706' : '#2563eb' }}>{({ queued: 'Queued', processing: 'Parsing', draft: 'Draft', failed: 'Failed', approved: 'Approved' } as Record<string, string>)[item.status] || item.status}</span></div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5 }}>{item.operationalDate || 'Date needs review'} · {item.rowCount} rows · {fmtDateTime(item.createdAt)}</div>
        </button>)}
      </section>

      {selected && <section style={{ minWidth: 0, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}><div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}><IconPdf size={17} color="#dc2626" />{selected.originalFileName}</div><div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Operational date: {selected.operationalDate || 'Needs review'} · {allRows.length} extracted rows</div></div>
          {selected.status === 'draft' && canApprove && <button onClick={() => void approve()} disabled={busy || invalidCount > 0 || !allRows.length} style={{ border: 0, background: '#dc2626', color: '#fff', padding: '8px 12px', borderRadius: 7, cursor: 'pointer', opacity: busy || invalidCount > 0 || !allRows.length ? .5 : 1, whiteSpace: 'nowrap' }}><IconCheck size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />Approve import</button>}
          {selected.status === 'approved' && <span style={{ color: '#16a34a', fontSize: 12, whiteSpace: 'nowrap' }}>Review approved</span>}
        </div>
        <div style={{ padding: '10px 16px', fontSize: 11, color: ['failed'].includes(selected.status) || invalidCount ? '#b45309' : ['queued', 'processing'].includes(selected.status) ? '#2563eb' : '#15803d', background: ['failed'].includes(selected.status) || invalidCount ? '#fffbeb' : ['queued', 'processing'].includes(selected.status) ? '#eff6ff' : '#f0fdf4', borderBottom: '1px solid var(--border)' }}>
          {selected.status === 'queued' ? 'This private PDF is waiting for the parser worker.'
            : selected.status === 'processing' ? 'The parser is extracting sectors and crew IDs. This panel refreshes automatically.'
              : selected.status === 'failed' ? <><IconWarning size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />{selected.failureReason || 'This PDF could not be parsed. Upload the same file again to retry.'}</>
                : invalidCount ? <><IconWarning size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />{invalidCount} rows need correction or confirmation. Rows are matched only by exact airline Crew ID.</> : 'All extracted rows passed review checks. Approval keeps this as an import draft; it does not create or publish a dispatch plan.'}
        </div>
        {allRows.length > 0 && <>
          <div style={{ margin: '12px 0', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--surface)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div><strong style={{ color: 'var(--text)', fontSize: 12 }}>Duty sheet by operating base</strong><div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 3 }}>Each flight number uses its assigned base and city from Airlines → Flights. Unmatched flights need review.</div></div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['All', 'LHE', 'ISB', 'KHI', 'Needs review'].map(base => {
                  const count = base === 'All' ? baseRows.length : base === 'Needs review' ? unresolvedBaseCount : baseCounts[base] ?? 0;
                  const label = baseCities[base] ? `${base} · ${baseCities[base]}` : base;
                  return <button key={base} type="button" onClick={() => setBaseFilter(base)} style={{ border: `1px solid ${baseFilter === base ? '#dc2626' : 'var(--border)'}`, color: baseFilter === base ? '#dc2626' : 'var(--text)', background: baseFilter === base ? '#fff5f5' : 'transparent', borderRadius: 7, padding: '6px 9px', cursor: 'pointer', fontWeight: 600, fontSize: 11 }}>{label} <span style={{ color: 'var(--muted)' }}>{count}</span></button>;
                })}
              </div>
            </div>
            <div style={{ color: 'var(--muted)', fontSize: 10, marginTop: 8 }}>City groups are ready for review. Independent optimized plans will require the route-optimization phase.</div>
          </div>
          <TableCard style={{ padding: 0 }} maxHeight="calc(100vh - 260px)"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, minWidth: 960 }}>
          <thead><tr>{['Source', 'Type', 'Base', 'Sequence', 'Flight / Crew ID', 'Details', 'Validation', ''].map(label => <th key={label} style={{ position: 'sticky', top: 0, zIndex: 1, textAlign: 'left', padding: '10px 9px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', color: 'var(--muted)', whiteSpace: 'nowrap' }}>{label}</th>)}</tr></thead>
          <tbody>{visibleRows.map(row => {
            const data = row.normalizedData;
            const primary = row.rowType === 'flight-sector' ? String(data.flightNumber || 'Unmatched flight') : String(data.crewId || 'Missing Crew ID');
            const detail = row.rowType === 'flight-sector' ? `${data.origin || '—'} → ${data.destination || '—'} · ${data.etdUtcTime || '—'}–${data.etaUtcTime || '—'} UTC` : `${data.name || 'Name needs review'} · ${data.designation || '—'}`;
            return <tr key={row.id} style={{ borderBottom: '1px solid var(--border)' }}>
              <td style={{ padding: '10px 9px', color: 'var(--muted)', whiteSpace: 'nowrap' }}>Page {row.sourcePage} · row {row.rowIndex}</td><td style={{ padding: '10px 9px', color: 'var(--text)', whiteSpace: 'nowrap' }}>{typeLabels[row.rowType] || row.rowType}</td><td style={{ padding: '10px 9px', color: data.base ? '#dc2626' : '#b45309', fontWeight: 600 }}>{String(data.base || 'Needs review')}</td><td style={{ padding: '10px 9px', color: 'var(--text)' }}>{row.sequenceNo || '—'}</td><td style={{ padding: '10px 9px', color: 'var(--text)', fontWeight: 600 }}>{primary}</td><td style={{ padding: '10px 9px', color: 'var(--text)' }}>{detail}</td>
              <td style={{ padding: '10px 9px', color: row.validationIssues.length ? '#b45309' : '#15803d', maxWidth: 260 }}>{row.validationIssues.length ? row.validationIssues.join('; ') : row.rowType === 'crew-assignment' || row.rowType === 'standby' ? `${String(data.matchStatus || 'unmatched')} by Crew ID` : 'Ready'}</td>
              <td style={{ padding: '8px 9px' }}>{selected.status === 'draft' && canEdit && <button title="Review or correct row" onClick={() => openEditor(row)} style={{ border: '1px solid var(--border)', borderRadius: 6, background: 'transparent', color: 'var(--text)', padding: 6, cursor: 'pointer' }}><IconEdit size={15} /></button>}</td>
            </tr>;
          })}{!visibleRows.length && <tr><td colSpan={8} style={{ padding: 18, textAlign: 'center', color: 'var(--muted)' }}>No rows for this base filter.</td></tr>}</tbody>
        </table></TableCard></>}
        {!allRows.length && selected.status === 'failed' && <div style={{ padding: 20, fontSize: 12, color: 'var(--muted)' }}>No rows were saved from this PDF. Upload the same file again to retry.</div>}
      </section>}
    </div>}

    <Modal open={!!editorRow} title={`Review ${typeLabels[editorRow?.rowType || ''] || 'duty sheet row'}`} onClose={() => setEditorRow(null)} width={540}>
      {editorRow && <form onSubmit={event => { event.preventDefault(); void saveRow(); }}>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 14 }}>Source page {editorRow.sourcePage}, extracted row {editorRow.rowIndex}. Personal phone and gender fields are not imported.</div>
        {editorRow.rowType === 'unclassified' && <FormField label="Movement type"><select value={editorType} onChange={event => setEditorType(event.target.value)} style={inputStyle}><option value="unclassified">Select movement type</option><option value="deadhead">Deadhead (DHD)</option><option value="deadhead-transport">Deadhead transport (DHT)</option><option value="standby">Standby</option><option value="crew-assignment">Crew assignment</option></select></FormField>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          {fields.map(([key, label]) => <FormField key={key} label={label}>{key === 'base' ? <select style={inputStyle} value={editorValues[key] || ''} onChange={event => setEditorValues(old => ({ ...old, [key]: event.target.value }))}><option value="">Select base</option><option value="LHE">LHE</option><option value="ISB">ISB</option><option value="KHI">KHI</option></select> : <input style={inputStyle} value={editorValues[key] || ''} onChange={event => setEditorValues(old => ({ ...old, [key]: event.target.value }))} placeholder={label} />}</FormField>)}
          {editorRow.rowType === 'unclassified' && <FormField label="Review note"><input style={inputStyle} value={editorValues.note || ''} onChange={event => setEditorValues(old => ({ ...old, note: event.target.value }))} placeholder="Optional note" /></FormField>}
        </div>
        <FormActions onClose={() => setEditorRow(null)} loading={saving} submitLabel="Save and validate" />
      </form>}
    </Modal>
  </div>;
}
