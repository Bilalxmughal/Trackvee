import { useCallback, useEffect, useMemo, useState } from 'react';
import { FloppyDiskIcon, PlusIcon, ArrowsClockwiseIcon, TruckIcon } from '@phosphor-icons/react';
import api from '../api/client';
import { useToast } from '../contexts/ToastContext';
import Spinner from '../components/Spinner';

type BaseCode = 'LHE' | 'ISB' | 'KHI';
interface AirlineOption { id: string; name: string; iataCode: string | null; }
interface RuleVersion {
  id: string; baseCode: BaseCode; timezone: string; reportingOffsetMinutes: number;
  pickupOffsetMinutes: number; crewWaitMinutes: number; travelBufferMinutes: number;
  foCpClubbingEnabled: boolean; effectiveFrom: string; createdAt: string;
}
interface VehicleProfile {
  vehicleId: string; vehicleName: string; licensePlate: string | null; make: string | null;
  model: string | null; type: string; passengerCapacity: number | null;
  luggageCapacityPieces: number | null; maxCrewPerRide: number | null;
  crewSharingAllowed: boolean | null; profileId: string | null; windows?: AvailabilityWindow[];
}
interface AvailabilityWindow {
  id: string; driverId?: string; vehicleId?: string; startsAt: string; endsAt: string;
  windowType: 'available' | 'unavailable'; reason: string | null;
}
interface DispatchDriver {
  id: string; driverCode: string | null; name: string; phone: string | null;
  minimumRestMinutes: number; active: boolean; windows: AvailabilityWindow[];
}
interface AdHocResource {
  id: string; supplierName: string; vehicleName: string; registrationNumber: string;
  passengerCapacity: number; luggageCapacityPieces: number; maxCrewPerRide: number;
  crewSharingAllowed: boolean; driverName: string; driverPhone: string;
  startsAt: string; endsAt: string; requestReason: string; approvalStatus: 'pending' | 'approved' | 'rejected';
  decisionReason: string | null;
}
type RuleForm = Omit<RuleVersion, 'id' | 'createdAt'>;
type ProfileForm = { passengerCapacity: string; luggageCapacityPieces: string; maxCrewPerRide: string; crewSharingAllowed: boolean };
type WindowForm = { startsAt: string; endsAt: string; windowType: 'available' | 'unavailable'; reason: string };
type DriverForm = { driverCode: string; name: string; phone: string; minimumRestMinutes: string };
type AdHocForm = { supplierName: string; vehicleName: string; registrationNumber: string; passengerCapacity: string; luggageCapacityPieces: string; maxCrewPerRide: string; crewSharingAllowed: boolean; driverName: string; driverPhone: string; startsAt: string; endsAt: string; requestReason: string };

const baseOptions: BaseCode[] = ['LHE', 'ISB', 'KHI'];
const blankRule = (): RuleForm => ({ baseCode: 'LHE', timezone: 'Asia/Karachi', reportingOffsetMinutes: 90, pickupOffsetMinutes: 45, crewWaitMinutes: 0, travelBufferMinutes: 0, foCpClubbingEnabled: false, effectiveFrom: new Date().toISOString().slice(0, 10) });
const localDateTime = (offsetHours = 0) => { const date = new Date(Date.now() + offsetHours * 3_600_000); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16); };
const blankWindow = (): WindowForm => ({ startsAt: localDateTime(), endsAt: localDateTime(8), windowType: 'available', reason: '' });
const blankDriver = (): DriverForm => ({ driverCode: '', name: '', phone: '', minimumRestMinutes: '0' });
const blankAdHoc = (): AdHocForm => ({ supplierName: '', vehicleName: '', registrationNumber: '', passengerCapacity: '4', luggageCapacityPieces: '4', maxCrewPerRide: '3', crewSharingAllowed: false, driverName: '', driverPhone: '', startsAt: localDateTime(), endsAt: localDateTime(8), requestReason: '' });
const inputStyle: React.CSSProperties = { width: '100%', height: 36, border: '1px solid var(--input-border)', borderRadius: 7, padding: '0 10px', background: 'var(--input-bg)', color: 'var(--input-color)', fontSize: 13, boxSizing: 'border-box' };
const cellStyle: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid var(--border)', textAlign: 'left', fontSize: 12, verticalAlign: 'middle' };
const actionStyle: React.CSSProperties = { minHeight: 34, border: '1px solid var(--border)', borderRadius: 7, padding: '0 12px', background: 'var(--bg)', color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer' };

function fmtDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date).replaceAll(' ', '-');
}

function fmtDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

function toIso(value: string) { return new Date(value).toISOString(); }

export default function AirlineDispatchRulesPanel({ airlines, canCreate, canEdit, canDelete }: { airlines: AirlineOption[]; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  const { toast } = useToast();
  const eligibleAirlines = useMemo(() => airlines.filter(airline => airline.id), [airlines]);
  const [airlineId, setAirlineId] = useState('');
  const [rules, setRules] = useState<RuleVersion[]>([]);
  const [profiles, setProfiles] = useState<VehicleProfile[]>([]);
  const [profileForms, setProfileForms] = useState<Record<string, ProfileForm>>({});
  const [drivers, setDrivers] = useState<DispatchDriver[]>([]);
  const [driverEdits, setDriverEdits] = useState<Record<string, DriverForm>>({});
  const [adHocResources, setAdHocResources] = useState<AdHocResource[]>([]);
  const [vehicleWindows, setVehicleWindows] = useState<VehicleProfile[]>([]);
  const [form, setForm] = useState<RuleForm>(blankRule);
  const [driverForm, setDriverForm] = useState<DriverForm>(blankDriver);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [driverWindowForm, setDriverWindowForm] = useState<WindowForm>(blankWindow);
  const [vehicleWindowForm, setVehicleWindowForm] = useState<WindowForm>(blankWindow);
  const [adHocForm, setAdHocForm] = useState<AdHocForm>(blankAdHoc);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState<string | null>(null);
  const [savingResources, setSavingResources] = useState(false);
  const [savingDecision, setSavingDecision] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (eligibleAirlines.length && !eligibleAirlines.some(item => item.id === airlineId)) setAirlineId(eligibleAirlines[0].id);
    if (!eligibleAirlines.length) setAirlineId('');
  }, [eligibleAirlines, airlineId]);

  const load = useCallback(async () => {
    if (!airlineId) { setRules([]); setProfiles([]); return; }
    setLoading(true); setError('');
    try {
      const [ruleResponse, profileResponse, driverResponse, vehicleWindowResponse, adHocResponse] = await Promise.all([
        api.get<RuleVersion[]>(`/airlines/${airlineId}/settings/dispatch-rules`),
        api.get<VehicleProfile[]>(`/airlines/${airlineId}/settings/vehicle-profiles`),
        api.get<DispatchDriver[]>(`/airlines/${airlineId}/settings/drivers`),
        api.get<VehicleProfile[]>(`/airlines/${airlineId}/settings/vehicle-windows`),
        api.get<AdHocResource[]>(`/airlines/${airlineId}/settings/ad-hoc-resources`),
      ]);
      setRules(ruleResponse.data);
      setProfiles(profileResponse.data);
      setDrivers(driverResponse.data);
      setDriverEdits(Object.fromEntries(driverResponse.data.map(driver => [driver.id, {
        driverCode: driver.driverCode ?? '', name: driver.name, phone: driver.phone ?? '',
        minimumRestMinutes: String(driver.minimumRestMinutes),
      }])));
      setVehicleWindows(vehicleWindowResponse.data);
      setAdHocResources(adHocResponse.data);
      if (!selectedDriverId || !driverResponse.data.some(item => item.id === selectedDriverId)) setSelectedDriverId(driverResponse.data.find(item => item.active)?.id ?? '');
      if (!selectedVehicleId || !vehicleWindowResponse.data.some(item => item.vehicleId === selectedVehicleId)) setSelectedVehicleId(vehicleWindowResponse.data[0]?.vehicleId ?? '');
      setProfileForms(Object.fromEntries(profileResponse.data.map(vehicle => [vehicle.vehicleId, {
        passengerCapacity: vehicle.passengerCapacity == null ? '' : String(vehicle.passengerCapacity),
        luggageCapacityPieces: vehicle.luggageCapacityPieces == null ? '' : String(vehicle.luggageCapacityPieces),
        maxCrewPerRide: vehicle.maxCrewPerRide == null ? '' : String(vehicle.maxCrewPerRide),
        crewSharingAllowed: vehicle.crewSharingAllowed ?? false,
      }])));
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Could not load dispatch readiness settings.');
    } finally { setLoading(false); }
  }, [airlineId, selectedDriverId, selectedVehicleId]);

  useEffect(() => { void load(); }, [load]);

  const saveRule = async () => {
    if (!airlineId) return;
    setSavingRule(true);
    try {
      await api.post(`/airlines/${airlineId}/settings/dispatch-rules`, form);
      toast('Dispatch rule version saved');
      setForm(blankRule());
      await load();
    } catch (e: any) {
      toast(e?.response?.data?.message ?? 'Could not save dispatch rule version');
    } finally { setSavingRule(false); }
  };

  const saveProfile = async (vehicle: VehicleProfile) => {
    if (!airlineId) return;
    const values = profileForms[vehicle.vehicleId];
    if (!values) return;
    const passengerCapacity = Number(values.passengerCapacity);
    const luggageCapacityPieces = Number(values.luggageCapacityPieces);
    const maxCrewPerRide = Number(values.maxCrewPerRide);
    if (!values.passengerCapacity || !values.luggageCapacityPieces || !values.maxCrewPerRide
      || !Number.isInteger(passengerCapacity) || passengerCapacity < 1 || passengerCapacity > 100
      || !Number.isInteger(luggageCapacityPieces) || luggageCapacityPieces < 0 || luggageCapacityPieces > 200
      || !Number.isInteger(maxCrewPerRide) || maxCrewPerRide < 1 || maxCrewPerRide > passengerCapacity) {
      toast('Enter valid capacities. Max crew cannot exceed passenger capacity.');
      return;
    }
    setSavingVehicle(vehicle.vehicleId);
    try {
      await api.put(`/airlines/${airlineId}/settings/vehicle-profiles/${vehicle.vehicleId}`, {
        passengerCapacity,
        luggageCapacityPieces,
        maxCrewPerRide,
        crewSharingAllowed: values.crewSharingAllowed,
      });
      toast('Vehicle dispatch profile saved');
      await load();
    } catch (e: any) {
      toast(e?.response?.data?.message ?? 'Could not save vehicle profile');
    } finally { setSavingVehicle(null); }
  };

  const createDriver = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!airlineId) return;
    setSavingResources(true);
    try {
      await api.post(`/airlines/${airlineId}/settings/drivers`, {
        ...driverForm, driverCode: driverForm.driverCode || undefined,
        phone: driverForm.phone || undefined, minimumRestMinutes: Number(driverForm.minimumRestMinutes),
      });
      toast('Driver added to dispatch roster'); setDriverForm(blankDriver()); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not add driver'); }
    finally { setSavingResources(false); }
  };

  const toggleDriver = async (driver: DispatchDriver) => {
    if (!airlineId) return;
    try {
      await api.patch(`/airlines/${airlineId}/settings/drivers/${driver.id}`, {
        driverCode: driver.driverCode || undefined, name: driver.name, phone: driver.phone || undefined,
        minimumRestMinutes: driver.minimumRestMinutes, active: !driver.active,
      });
      toast(driver.active ? 'Driver marked inactive' : 'Driver reactivated'); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not update driver'); }
  };

  const saveDriver = async (driver: DispatchDriver) => {
    if (!airlineId) return;
    const values = driverEdits[driver.id];
    if (!values?.name.trim() || !Number.isInteger(Number(values.minimumRestMinutes)) || Number(values.minimumRestMinutes) < 0 || Number(values.minimumRestMinutes) > 2880) {
      toast('Enter a driver name and valid minimum rest minutes'); return;
    }
    try {
      await api.patch(`/airlines/${airlineId}/settings/drivers/${driver.id}`, {
        ...values, driverCode: values.driverCode || undefined, phone: values.phone || undefined,
        minimumRestMinutes: Number(values.minimumRestMinutes), active: driver.active,
      });
      toast('Driver details saved'); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not update driver'); }
  };

  const createWindow = async (resourceType: 'driver' | 'vehicle', event: React.FormEvent) => {
    event.preventDefault();
    if (!airlineId) return;
    const resourceId = resourceType === 'driver' ? selectedDriverId : selectedVehicleId;
    const windowForm = resourceType === 'driver' ? driverWindowForm : vehicleWindowForm;
    if (!resourceId) { toast(`Select a ${resourceType} first`); return; }
    setSavingResources(true);
    try {
      const url = resourceType === 'driver'
        ? `/airlines/${airlineId}/settings/drivers/${resourceId}/windows`
        : `/airlines/${airlineId}/settings/vehicles/${resourceId}/windows`;
      await api.post(url, { ...windowForm, startsAt: toIso(windowForm.startsAt), endsAt: toIso(windowForm.endsAt), reason: windowForm.reason || undefined });
      toast(`${resourceType === 'driver' ? 'Driver' : 'Vehicle'} availability saved`);
      if (resourceType === 'driver') setDriverWindowForm(blankWindow()); else setVehicleWindowForm(blankWindow());
      await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? `Could not save ${resourceType} availability`); }
    finally { setSavingResources(false); }
  };

  const deleteWindow = async (resourceType: 'driver' | 'vehicle', resourceId: string, windowId: string) => {
    if (!airlineId) return;
    try {
      const url = resourceType === 'driver'
        ? `/airlines/${airlineId}/settings/drivers/${resourceId}/windows/${windowId}`
        : `/airlines/${airlineId}/settings/vehicles/${resourceId}/windows/${windowId}`;
      await api.delete(url); toast('Availability window removed'); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not remove availability window'); }
  };

  const createAdHoc = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!airlineId) return;
    setSavingResources(true);
    try {
      await api.post(`/airlines/${airlineId}/settings/ad-hoc-resources`, {
        ...adHocForm, passengerCapacity: Number(adHocForm.passengerCapacity),
        luggageCapacityPieces: Number(adHocForm.luggageCapacityPieces), maxCrewPerRide: Number(adHocForm.maxCrewPerRide),
        startsAt: toIso(adHocForm.startsAt), endsAt: toIso(adHocForm.endsAt),
      });
      toast('Ad-hoc vehicle request sent for approval'); setAdHocForm(blankAdHoc()); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not submit ad-hoc vehicle request'); }
    finally { setSavingResources(false); }
  };

  const decideAdHoc = async (resource: AdHocResource, decision: 'approve' | 'reject') => {
    if (!airlineId) return;
    setSavingDecision(resource.id);
    try {
      await api.patch(`/airlines/${airlineId}/settings/ad-hoc-resources/${resource.id}/decision`, {
        decision, reason: rejectReasons[resource.id] || undefined,
      });
      toast(`Ad-hoc vehicle ${decision === 'approve' ? 'approved' : 'rejected'}`); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not review ad-hoc request'); }
    finally { setSavingDecision(null); }
  };

  const cancelAdHoc = async (resource: AdHocResource) => {
    if (!airlineId) return;
    try {
      await api.delete(`/airlines/${airlineId}/settings/ad-hoc-resources/${resource.id}`);
      toast('Ad-hoc request cancelled'); await load();
    } catch (e: any) { toast(e?.response?.data?.message ?? 'Could not cancel ad-hoc request'); }
  };

  const setField = <K extends keyof RuleForm>(key: K, value: RuleForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const field = (label: string, key: keyof RuleForm, min = 0, max = 720) => <label key={key} style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>{label}<input type="number" min={min} max={max} style={inputStyle} value={String(form[key])} onChange={event => setField(key, Number(event.target.value) as RuleForm[typeof key])} /></label>;
  const fieldText = (label: string, value: string, onChange: (value: string) => void, type = 'text', required = false) => <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>{label}<input type={type} required={required} style={inputStyle} value={value} onChange={event => onChange(event.target.value)} /></label>;
  const windowFields = (windowForm: WindowForm, setWindow: (value: WindowForm) => void) => <>
    {fieldText('From', windowForm.startsAt, startsAt => setWindow({ ...windowForm, startsAt }), 'datetime-local', true)}
    {fieldText('To', windowForm.endsAt, endsAt => setWindow({ ...windowForm, endsAt }), 'datetime-local', true)}
    <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Window<select style={inputStyle} value={windowForm.windowType} onChange={e => setWindow({ ...windowForm, windowType: e.target.value as WindowForm['windowType'] })}><option value="available">Available shift</option><option value="unavailable">Unavailable</option></select></label>
    {windowForm.windowType === 'unavailable' && fieldText('Reason', windowForm.reason, reason => setWindow({ ...windowForm, reason }), 'text', true)}
  </>;

  return <div style={{ padding: '22px 24px 30px', display: 'grid', gap: 18 }}>
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ color: 'var(--muted)', fontSize: 12 }}>Airline</div>
      <select aria-label="Select airline" style={{ ...inputStyle, width: 'min(360px, 100%)' }} value={airlineId} onChange={event => setAirlineId(event.target.value)}>
        {eligibleAirlines.map(airline => <option key={airline.id} value={airline.id}>{airline.name}{airline.iataCode ? ` · ${airline.iataCode}` : ''}</option>)}
      </select>
      <button type="button" onClick={() => void load()} disabled={loading} title="Refresh settings" style={{ height: 36, width: 38, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', borderRadius: 7, cursor: 'pointer' }}><ArrowsClockwiseIcon size={16} /></button>
    </div>
    {!eligibleAirlines.length && <div style={{ padding: 20, border: '1px solid var(--border)', borderRadius: 9, color: 'var(--muted)', fontSize: 13 }}>No airline records are available for dispatch configuration.</div>}
    {error && <div role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>{error}</div>}
    {loading ? <Spinner style={{ height: 180 }} /> : airlineId && <>
      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', overflow: 'hidden' }}>
        <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 14, fontWeight: 650 }}>Base rules</div>
          <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>Each saved version is immutable and applies from its effective date.</div>
        </div>
        {canCreate && <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Base<select style={inputStyle} value={form.baseCode} onChange={e => setField('baseCode', e.target.value as BaseCode)}>{baseOptions.map(base => <option key={base}>{base}</option>)}</select></label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Timezone<input style={inputStyle} value={form.timezone} maxLength={64} onChange={e => setField('timezone', e.target.value)} /></label>
          {field('Reporting before ETD (minutes)', 'reportingOffsetMinutes')}
          {field('Pickup after ETA (minutes)', 'pickupOffsetMinutes')}
          {field('Crew wait (minutes)', 'crewWaitMinutes', 0, 360)}
          {field('Travel buffer (minutes)', 'travelBufferMinutes', 0, 360)}
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Effective from<input type="date" style={inputStyle} value={form.effectiveFrom} onChange={e => setField('effectiveFrom', e.target.value)} /></label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>FO/CP sharing<input type="checkbox" checked={form.foCpClubbingEnabled} onChange={e => setField('foCpClubbingEnabled', e.target.checked)} />{form.foCpClubbingEnabled ? 'On: FO and CP may share one ride when capacity and route rules allow.' : 'Off: keep FO and CP in separate rides.'}</label>
          <button type="button" onClick={() => void saveRule()} disabled={savingRule} style={{ height: 36, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: 7, border: 0, borderRadius: 7, padding: '0 14px', background: '#dc2626', color: '#fff', fontWeight: 600, cursor: savingRule ? 'wait' : 'pointer' }}>{savingRule ? 'Saving…' : <><PlusIcon size={15} /> Save version</>}</button>
        </div>}
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Base', 'Timezone', 'ETD report', 'ETA pickup', 'Crew wait', 'Travel buffer', 'FO/CP share', 'Effective from'].map(label => <th key={label} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {rules.length ? rules.map(rule => <tr key={rule.id}>{[rule.baseCode, rule.timezone, `${rule.reportingOffsetMinutes} min`, `${rule.pickupOffsetMinutes} min`, `${rule.crewWaitMinutes} min`, `${rule.travelBufferMinutes} min`, rule.foCpClubbingEnabled ? 'Allowed' : 'Separate', fmtDate(rule.effectiveFrom)].map((value, index) => <td key={index} style={cellStyle}>{value}</td>)}</tr>) : <tr><td colSpan={8} style={{ ...cellStyle, color: 'var(--muted)', textAlign: 'center', padding: 22 }}>No rule versions saved yet.</td></tr>}
        </tbody></table></div>
      </section>

      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', overflow: 'hidden' }}>
        <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)' }}><div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 650 }}><TruckIcon size={17} /> Assigned vehicle capacity</div><div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>Configure passenger and luggage limits for the airline’s existing assigned fleet.</div></div>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 850, borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Vehicle', 'Passengers', 'Luggage pieces', 'Max crew / ride', 'Crew sharing', ...(canEdit ? [''] : [])].map((label, index) => <th key={`${label}-${index}`} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {profiles.length ? profiles.map(vehicle => {
            const values = profileForms[vehicle.vehicleId] ?? { passengerCapacity: '', luggageCapacityPieces: '', maxCrewPerRide: '', crewSharingAllowed: false };
            const update = (patch: Partial<ProfileForm>) => setProfileForms(current => ({ ...current, [vehicle.vehicleId]: { ...values, ...patch } }));
            const name = vehicle.licensePlate || vehicle.vehicleName;
            const detail = [vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.type;
            return <tr key={vehicle.vehicleId}>
              <td style={cellStyle}><div style={{ fontWeight: 600 }}>{name}</div><div style={{ color: 'var(--muted)', fontSize: 11 }}>{detail}</div></td>
              {[['passengerCapacity', 1, 100], ['luggageCapacityPieces', 0, 200], ['maxCrewPerRide', 1, 100]].map(([key, min, max]) => <td key={key} style={cellStyle}><input aria-label={`${name} ${key}`} type="number" min={Number(min)} max={Number(max)} style={{ ...inputStyle, width: 92 }} value={values[key as keyof ProfileForm] as string} onChange={e => update({ [key]: e.target.value })} disabled={!canEdit} /></td>)}
              <td style={cellStyle}><input aria-label={`${name} crew sharing`} type="checkbox" checked={values.crewSharingAllowed} onChange={e => update({ crewSharingAllowed: e.target.checked })} disabled={!canEdit} /></td>
              {canEdit && <td style={{ ...cellStyle, textAlign: 'right' }}><button type="button" onClick={() => void saveProfile(vehicle)} disabled={savingVehicle === vehicle.vehicleId} title="Save vehicle profile" style={{ height: 32, width: 36, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg)', color: '#dc2626', cursor: 'pointer' }}>{savingVehicle === vehicle.vehicleId ? '…' : <FloppyDiskIcon size={16} />}</button></td>}
            </tr>;
          }) : <tr><td colSpan={canEdit ? 5 : 4} style={{ ...cellStyle, color: 'var(--muted)', textAlign: 'center', padding: 22 }}>No vehicles are assigned to this airline yet.</td></tr>}
        </tbody></table></div>
      </section>

      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', overflow: 'hidden' }}>
        <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)' }}><div style={{ fontSize: 14, fontWeight: 650 }}>Driver roster and shifts</div><div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>Add airline drivers, set required rest between shifts, and record availability or unavailability.</div></div>
        {canCreate && <form onSubmit={createDriver} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          {fieldText('Driver ID (optional)', driverForm.driverCode, driverCode => setDriverForm({ ...driverForm, driverCode }))}
          {fieldText('Driver name', driverForm.name, name => setDriverForm({ ...driverForm, name }), 'text', true)}
          {fieldText('Phone (optional)', driverForm.phone, phone => setDriverForm({ ...driverForm, phone }), 'tel')}
          {fieldText('Minimum rest between shifts (minutes)', driverForm.minimumRestMinutes, minimumRestMinutes => setDriverForm({ ...driverForm, minimumRestMinutes }), 'number', true)}
          <button type="submit" disabled={savingResources} style={{ ...actionStyle, background: '#dc2626', borderColor: '#dc2626', color: '#fff' }}>{savingResources ? 'Saving…' : 'Add driver'}</button>
        </form>}
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Driver ID', 'Driver', 'Phone', 'Minimum rest (min)', 'Status', 'Actions'].map(label => <th key={label} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {drivers.length ? drivers.map(driver => <tr key={driver.id}>
            {(['driverCode', 'name', 'phone', 'minimumRestMinutes'] as const).map(key => <td key={key} style={cellStyle}><input aria-label={`${driver.name} ${key}`} type={key === 'minimumRestMinutes' ? 'number' : key === 'phone' ? 'tel' : 'text'} min={key === 'minimumRestMinutes' ? 0 : undefined} max={key === 'minimumRestMinutes' ? 2880 : undefined} style={inputStyle} value={driverEdits[driver.id]?.[key] ?? ''} disabled={!canEdit} onChange={e => setDriverEdits(current => ({ ...current, [driver.id]: { ...current[driver.id], [key]: e.target.value } }))} /></td>)}
            <td style={cellStyle}>{driver.active ? 'Active' : 'Inactive'}</td><td style={cellStyle}><div style={{ display: 'flex', gap: 6 }}><button type="button" disabled={!canEdit} onClick={() => void saveDriver(driver)} style={actionStyle}>Save</button><button type="button" disabled={!canEdit} onClick={() => void toggleDriver(driver)} style={actionStyle}>{driver.active ? 'Deactivate' : 'Reactivate'}</button></div></td>
          </tr>) : <tr><td colSpan={6} style={{ ...cellStyle, color: 'var(--muted)', textAlign: 'center', padding: 22 }}>No drivers are registered yet.</td></tr>}
        </tbody></table></div>
        {canCreate && <form onSubmit={event => void createWindow('driver', event)} style={{ padding: 16, borderTop: '1px solid var(--border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Driver<select required style={inputStyle} value={selectedDriverId} onChange={e => setSelectedDriverId(e.target.value)}><option value="">Select driver</option>{drivers.filter(driver => driver.active).map(driver => <option key={driver.id} value={driver.id}>{driver.driverCode ? `${driver.driverCode} · ` : ''}{driver.name}</option>)}</select></label>
          {windowFields(driverWindowForm, setDriverWindowForm)}
          <button type="submit" disabled={savingResources || !drivers.some(driver => driver.active)} style={actionStyle}>{savingResources ? 'Saving…' : 'Add driver window'}</button>
        </form>}
        {drivers.filter(driver => driver.id === selectedDriverId).map(driver => <div key={driver.id} style={{ borderTop: '1px solid var(--border)', overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Driver window', 'From', 'To', 'Reason', ...(canDelete ? [''] : [])].map((label, index) => <th key={`${label}-${index}`} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {driver.windows.length ? driver.windows.map(window => <tr key={window.id}><td style={cellStyle}>{window.windowType === 'available' ? 'Available shift' : 'Unavailable'}</td><td style={cellStyle}>{fmtDateTime(window.startsAt)}</td><td style={cellStyle}>{fmtDateTime(window.endsAt)}</td><td style={cellStyle}>{window.reason || '—'}</td>{canDelete && <td style={cellStyle}><button type="button" onClick={() => void deleteWindow('driver', driver.id, window.id)} style={actionStyle}>Remove</button></td>}</tr>) : <tr><td colSpan={canDelete ? 5 : 4} style={{ ...cellStyle, textAlign: 'center', color: 'var(--muted)' }}>No availability windows recorded for this driver.</td></tr>}
        </tbody></table></div>)}
      </section>

      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', overflow: 'hidden' }}>
        <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)' }}><div style={{ fontSize: 14, fontWeight: 650 }}>Assigned vehicle availability</div><div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>Record each assigned vehicle’s available shift or a reason it cannot be dispatched.</div></div>
        {canCreate && <form onSubmit={event => void createWindow('vehicle', event)} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>Assigned vehicle<select required style={inputStyle} value={selectedVehicleId} onChange={e => setSelectedVehicleId(e.target.value)}><option value="">Select vehicle</option>{profiles.map(vehicle => <option key={vehicle.vehicleId} value={vehicle.vehicleId}>{vehicle.licensePlate || vehicle.vehicleName}</option>)}</select></label>
          {windowFields(vehicleWindowForm, setVehicleWindowForm)}
          <button type="submit" disabled={savingResources || !profiles.length} style={actionStyle}>{savingResources ? 'Saving…' : 'Add vehicle window'}</button>
        </form>}
        {vehicleWindows.filter(vehicle => vehicle.vehicleId === selectedVehicleId).map(vehicle => <div key={vehicle.vehicleId} style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Window', 'From', 'To', 'Reason', ...(canDelete ? [''] : [])].map((label, index) => <th key={`${label}-${index}`} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {(vehicle.windows ?? []).length ? vehicle.windows!.map(window => <tr key={window.id}><td style={cellStyle}>{window.windowType === 'available' ? 'Available' : 'Unavailable'}</td><td style={cellStyle}>{fmtDateTime(window.startsAt)}</td><td style={cellStyle}>{fmtDateTime(window.endsAt)}</td><td style={cellStyle}>{window.reason || '—'}</td>{canDelete && <td style={cellStyle}><button type="button" onClick={() => void deleteWindow('vehicle', vehicle.vehicleId, window.id)} style={actionStyle}>Remove</button></td>}</tr>) : <tr><td colSpan={canDelete ? 5 : 4} style={{ ...cellStyle, textAlign: 'center', color: 'var(--muted)' }}>No availability windows recorded for this vehicle.</td></tr>}
        </tbody></table></div>)}
        {!vehicleWindows.length && <div style={{ padding: 20, color: 'var(--muted)', fontSize: 12 }}>Assign vehicles to this airline before configuring their availability.</div>}
      </section>

      <section style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', overflow: 'hidden' }}>
        <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)' }}><div style={{ fontSize: 14, fontWeight: 650 }}>Ad-hoc vehicles</div><div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>Requests include vehicle capacity, luggage and named driver details. A request must be approved before dispatch use.</div></div>
        {canCreate && <form onSubmit={createAdHoc} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
          {fieldText('Supplier', adHocForm.supplierName, supplierName => setAdHocForm({ ...adHocForm, supplierName }), 'text', true)}
          {fieldText('Vehicle', adHocForm.vehicleName, vehicleName => setAdHocForm({ ...adHocForm, vehicleName }), 'text', true)}
          {fieldText('Registration', adHocForm.registrationNumber, registrationNumber => setAdHocForm({ ...adHocForm, registrationNumber }), 'text', true)}
          {fieldText('Passengers', adHocForm.passengerCapacity, passengerCapacity => setAdHocForm({ ...adHocForm, passengerCapacity }), 'number', true)}
          {fieldText('Luggage pieces', adHocForm.luggageCapacityPieces, luggageCapacityPieces => setAdHocForm({ ...adHocForm, luggageCapacityPieces }), 'number', true)}
          {fieldText('Max crew per ride', adHocForm.maxCrewPerRide, maxCrewPerRide => setAdHocForm({ ...adHocForm, maxCrewPerRide }), 'number', true)}
          {fieldText('Driver name', adHocForm.driverName, driverName => setAdHocForm({ ...adHocForm, driverName }), 'text', true)}
          {fieldText('Driver phone', adHocForm.driverPhone, driverPhone => setAdHocForm({ ...adHocForm, driverPhone }), 'tel', true)}
          {fieldText('Available from', adHocForm.startsAt, startsAt => setAdHocForm({ ...adHocForm, startsAt }), 'datetime-local', true)}
          {fieldText('Available to', adHocForm.endsAt, endsAt => setAdHocForm({ ...adHocForm, endsAt }), 'datetime-local', true)}
          {fieldText('Request reason', adHocForm.requestReason, requestReason => setAdHocForm({ ...adHocForm, requestReason }), 'text', true)}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36, fontSize: 12, color: 'var(--text)' }}><input type="checkbox" checked={adHocForm.crewSharingAllowed} onChange={e => setAdHocForm({ ...adHocForm, crewSharingAllowed: e.target.checked })} /> Crew sharing allowed</label>
          <button type="submit" disabled={savingResources} style={{ ...actionStyle, background: '#dc2626', borderColor: '#dc2626', color: '#fff' }}>{savingResources ? 'Saving…' : 'Request ad-hoc vehicle'}</button>
        </form>}
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 1150, borderCollapse: 'collapse' }}><thead><tr style={{ color: 'var(--muted)', background: 'var(--bg2)' }}>{['Status', 'Vehicle / registration', 'Supplier', 'Capacity', 'Driver', 'Available', 'Request / decision', ...(canEdit || canDelete ? ['Actions'] : [])].map((label, index) => <th key={`${label}-${index}`} style={cellStyle}>{label}</th>)}</tr></thead><tbody>
          {adHocResources.length ? adHocResources.map(resource => <tr key={resource.id}>
            <td style={cellStyle}>{resource.approvalStatus[0].toUpperCase() + resource.approvalStatus.slice(1)}</td>
            <td style={cellStyle}>{resource.vehicleName}<div style={{ color: 'var(--muted)' }}>{resource.registrationNumber}</div></td>
            <td style={cellStyle}>{resource.supplierName}</td>
            <td style={cellStyle}>{resource.passengerCapacity} passengers · {resource.luggageCapacityPieces} bags · max {resource.maxCrewPerRide} crew</td>
            <td style={cellStyle}>{resource.driverName}<div style={{ color: 'var(--muted)' }}>{resource.driverPhone}</div></td>
            <td style={cellStyle}>{fmtDateTime(resource.startsAt)}<div>to {fmtDateTime(resource.endsAt)}</div></td>
            <td style={cellStyle}>{resource.requestReason}{resource.decisionReason && <div style={{ color: 'var(--muted)' }}>Decision: {resource.decisionReason}</div>}</td>
            {(canEdit || canDelete) && <td style={cellStyle}>{resource.approvalStatus === 'pending' ? <div style={{ display: 'grid', gap: 6 }}>{canEdit && <><button type="button" disabled={savingDecision === resource.id} onClick={() => void decideAdHoc(resource, 'approve')} style={{ ...actionStyle, color: '#15803d' }}>Approve</button><input aria-label="Rejection reason" placeholder="Reason for rejection" value={rejectReasons[resource.id] ?? ''} onChange={e => setRejectReasons(current => ({ ...current, [resource.id]: e.target.value }))} style={inputStyle} /><button type="button" disabled={savingDecision === resource.id || !rejectReasons[resource.id]?.trim()} onClick={() => void decideAdHoc(resource, 'reject')} style={{ ...actionStyle, color: '#b91c1c' }}>Reject</button></>}{canDelete && <button type="button" onClick={() => void cancelAdHoc(resource)} style={actionStyle}>Cancel request</button>}</div> : 'Reviewed'}</td>}
          </tr>) : <tr><td colSpan={canEdit || canDelete ? 8 : 7} style={{ ...cellStyle, color: 'var(--muted)', textAlign: 'center', padding: 22 }}>No ad-hoc vehicle requests yet.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </div>;
}
