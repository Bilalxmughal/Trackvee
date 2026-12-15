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
  crewSharingAllowed: boolean | null; profileId: string | null;
}
type RuleForm = Omit<RuleVersion, 'id' | 'createdAt'>;
type ProfileForm = { passengerCapacity: string; luggageCapacityPieces: string; maxCrewPerRide: string; crewSharingAllowed: boolean };

const baseOptions: BaseCode[] = ['LHE', 'ISB', 'KHI'];
const blankRule = (): RuleForm => ({ baseCode: 'LHE', timezone: 'Asia/Karachi', reportingOffsetMinutes: 90, pickupOffsetMinutes: 45, crewWaitMinutes: 0, travelBufferMinutes: 0, foCpClubbingEnabled: false, effectiveFrom: new Date().toISOString().slice(0, 10) });
const inputStyle: React.CSSProperties = { width: '100%', height: 36, border: '1px solid var(--input-border)', borderRadius: 7, padding: '0 10px', background: 'var(--input-bg)', color: 'var(--input-color)', fontSize: 13, boxSizing: 'border-box' };
const cellStyle: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid var(--border)', textAlign: 'left', fontSize: 12, verticalAlign: 'middle' };

function fmtDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date).replaceAll(' ', '-');
}

export default function AirlineDispatchRulesPanel({ airlines, canCreate, canEdit }: { airlines: AirlineOption[]; canCreate: boolean; canEdit: boolean }) {
  const { toast } = useToast();
  const eligibleAirlines = useMemo(() => airlines.filter(airline => airline.id), [airlines]);
  const [airlineId, setAirlineId] = useState('');
  const [rules, setRules] = useState<RuleVersion[]>([]);
  const [profiles, setProfiles] = useState<VehicleProfile[]>([]);
  const [profileForms, setProfileForms] = useState<Record<string, ProfileForm>>({});
  const [form, setForm] = useState<RuleForm>(blankRule);
  const [loading, setLoading] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (eligibleAirlines.length && !eligibleAirlines.some(item => item.id === airlineId)) setAirlineId(eligibleAirlines[0].id);
    if (!eligibleAirlines.length) setAirlineId('');
  }, [eligibleAirlines, airlineId]);

  const load = useCallback(async () => {
    if (!airlineId) { setRules([]); setProfiles([]); return; }
    setLoading(true); setError('');
    try {
      const [ruleResponse, profileResponse] = await Promise.all([
        api.get<RuleVersion[]>(`/airlines/${airlineId}/settings/dispatch-rules`),
        api.get<VehicleProfile[]>(`/airlines/${airlineId}/settings/vehicle-profiles`),
      ]);
      setRules(ruleResponse.data);
      setProfiles(profileResponse.data);
      setProfileForms(Object.fromEntries(profileResponse.data.map(vehicle => [vehicle.vehicleId, {
        passengerCapacity: vehicle.passengerCapacity == null ? '' : String(vehicle.passengerCapacity),
        luggageCapacityPieces: vehicle.luggageCapacityPieces == null ? '' : String(vehicle.luggageCapacityPieces),
        maxCrewPerRide: vehicle.maxCrewPerRide == null ? '' : String(vehicle.maxCrewPerRide),
        crewSharingAllowed: vehicle.crewSharingAllowed ?? false,
      }])));
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Could not load dispatch readiness settings.');
    } finally { setLoading(false); }
  }, [airlineId]);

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

  const setField = <K extends keyof RuleForm>(key: K, value: RuleForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const field = (label: string, key: keyof RuleForm, min = 0, max = 720) => <label key={key} style={{ display: 'grid', gap: 5, fontSize: 11, color: 'var(--muted)' }}>{label}<input type="number" min={min} max={max} style={inputStyle} value={String(form[key])} onChange={event => setField(key, Number(event.target.value) as RuleForm[typeof key])} /></label>;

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
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36, fontSize: 12, color: 'var(--text)' }}><input type="checkbox" checked={form.foCpClubbingEnabled} onChange={e => setField('foCpClubbingEnabled', e.target.checked)} /> Allow FO/CP crew sharing</label>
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
    </>}
  </div>;
}
