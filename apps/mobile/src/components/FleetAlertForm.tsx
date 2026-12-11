import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { TrackveeIndicator as ActivityIndicator } from './TrackveeLoader';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../lib/api';
import { PhosphorIcon } from './PhosphorIcon';
import { useTheme } from '../hooks/useTheme';
import type { AppTheme } from '../theme';
import { AlertSoundSettings, MobileAlertSoundId } from './AlertSoundSettings';

export type FleetAlertType = 'over_speed' | 'idle' | 'ignition_on' | 'ignition_off' | 'power_cut' | 'low_battery' | 'no_gps' | 'offline' | 'tow' | 'over_parking' | 'geofence' | 'low_score' | 'speed_zone' | 'maintenance';
export interface FleetAlertRule {
  id: string;
  name: string;
  active: boolean;
  type: FleetAlertType;
  config: Record<string, string | number>;
  vehicleImeis: string[];
  excludedVehicleImeis?: string[];
  fleetWide?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  schedule?: { from?: string; to?: string; days?: string[]; timeFrom?: string; timeTo?: string } | null;
  notifications?: { appPush?: boolean; appSound?: boolean; appSoundId?: MobileAlertSoundId; webPush?: boolean; webSound?: boolean; email?: boolean };
}
export interface AlertVehicle { id: string; imei: string; plate: string; name: string; }
export interface AlertVehicleGroup { id: string; name: string; vehicleIds: string[]; }
export interface AlertZone { id: string; name: string; }
export interface AlertSpeedZone extends AlertZone { speedLimit: number; }

const TYPES: { id: FleetAlertType; label: string; icon: string; description: string }[] = [
  { id: 'over_speed', label: 'Over Speed', icon: 'gauge', description: 'Vehicle exceeds the configured speed.' },
  { id: 'idle', label: 'Idle', icon: 'engine', description: 'Engine stays on while the vehicle is stationary.' },
  { id: 'ignition_on', label: 'Ignition On', icon: 'power', description: 'Ignition changes to on.' },
  { id: 'ignition_off', label: 'Ignition Off', icon: 'power', description: 'Ignition changes to off.' },
  { id: 'power_cut', label: 'Power Cut', icon: 'engine', description: 'External power disconnects.' },
  { id: 'low_battery', label: 'Low Battery', icon: 'battery', description: 'Internal battery reaches the limit.' },
  { id: 'no_gps', label: 'No GPS', icon: 'signal', description: 'A GPS fix is invalid.' },
  { id: 'offline', label: 'Offline', icon: 'signal', description: 'Vehicle communication is interrupted.' },
  { id: 'tow', label: 'Tow Alert', icon: 'truck', description: 'Vehicle moves while ignition is off.' },
  { id: 'over_parking', label: 'Over Parking', icon: 'map-pin', description: 'Vehicle remains parked.' },
  { id: 'geofence', label: 'Geofence', icon: 'geofence', description: 'Vehicle enters or exits a geofence.' },
  { id: 'low_score', label: 'Low Score', icon: 'activity', description: 'Daily driver score reaches the limit.' },
  { id: 'speed_zone', label: 'Speed Zone', icon: 'gauge', description: 'Vehicle exceeds the limit inside a geofence.' },
  { id: 'maintenance', label: 'Maintenance', icon: 'tool', description: 'Service type reaches its reminder window or becomes overdue.' },
];
const SERVICE_TYPES = ['Engine Oil','Tuning','Oil Filter','Air Filter','AC Filter','Fuel Filter','Brake Pads','Brake Fluid','Coolant','Transmission Oil','Battery','Tyre Rotation','General Inspection','Other'];
const DAYS = [{ id: 'mon', label: 'M' }, { id: 'tue', label: 'T' }, { id: 'wed', label: 'W' }, { id: 'thu', label: 'T' }, { id: 'fri', label: 'F' }, { id: 'sat', label: 'S' }, { id: 'sun', label: 'S' }];
const titleCase = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const defaultConfigForType = (type: FleetAlertType): Record<string, string | number> => {
  switch (type) {
    case 'over_speed': return { speedLimit: 80 };
    case 'idle': return { minutes: 10 };
    case 'no_gps': case 'offline': case 'over_parking': return { minutes: 5 };
    case 'low_battery': return { level: 2 };
    case 'low_score': return { scoreThreshold: 70 };
    case 'geofence': return { geofenceEvent: 'both' };
    default: return {};
  }
};

export function FleetAlertForm({ initial, vehicles, groups, geofences, speedZones, allowFleetWide, onClose, onSaved }: {
  initial: FleetAlertRule | null;
  vehicles: AlertVehicle[];
  groups: AlertVehicleGroup[];
  geofences: AlertZone[];
  speedZones: AlertSpeedZone[];
  allowFleetWide: boolean;
  onClose: () => void;
  onSaved: (rule: FleetAlertRule) => void;
}) {
  const t = useTheme();
  const s = useMemo(() => createStyles(t), [t]);
  const [step, setStep] = useState(1);
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<FleetAlertType>(initial?.type ?? 'over_speed');
  const [selectedImeis, setSelectedImeis] = useState<string[]>(initial?.fleetWide ? [] : initial?.vehicleImeis ?? []);
  const [allVehicles, setAllVehicles] = useState(!!initial?.fleetWide);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(initial?.active ?? true);
  const [config, setConfig] = useState<Record<string, string | number>>(initial?.config ?? { speedLimit: 80 });
  const [scheduled, setScheduled] = useState(!!initial?.schedule);
  const [schedule, setSchedule] = useState<FleetAlertRule['schedule']>(initial?.schedule ?? { days: [] });
  const [notifications, setNotifications] = useState<FleetAlertRule['notifications']>(initial ? { ...initial.notifications, appPush: initial.notifications?.appPush ?? true, appSound: initial.notifications?.appSound ?? true, appSoundId: initial.notifications?.appSoundId ?? 'trackvee' } : { appPush: true, appSound: true, appSoundId: 'trackvee' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [servicePickerOpen, setServicePickerOpen] = useState(false);

  const selectedType = TYPES.find(option => option.id === type)!;
  const filteredVehicles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? vehicles.filter(vehicle => `${vehicle.plate} ${vehicle.name}`.toLowerCase().includes(query)) : vehicles;
  }, [vehicles, search]);
  const filteredIds = new Set(filteredVehicles.map(vehicle => vehicle.id));
  const assignedIds = new Set(groups.flatMap(group => group.vehicleIds));
  const ungrouped = filteredVehicles.filter(vehicle => !assignedIds.has(vehicle.id));
  const selectedCount = allVehicles ? vehicles.length : selectedImeis.length;
  const numberField = type === 'over_speed' ? 'speedLimit'
    : ['idle', 'no_gps', 'offline', 'over_parking'].includes(type) ? 'minutes'
      : type === 'low_battery' ? 'level' : type === 'low_score' ? 'scoreThreshold' : null;
  const zoneNeeded = type === 'geofence' || type === 'speed_zone';

  const selectIds = (ids: string[]) => {
    if (allVehicles) setAllVehicles(false);
    const everySelected = ids.length > 0 && ids.every(id => selectedImeis.includes(vehicles.find(vehicle => vehicle.id === id)?.imei ?? ''));
    setSelectedImeis(current => everySelected
      ? current.filter(imei => !ids.some(id => vehicles.find(vehicle => vehicle.id === id)?.imei === imei))
      : [...new Set([...current, ...ids.map(id => vehicles.find(vehicle => vehicle.id === id)?.imei).filter((imei): imei is string => !!imei)])]);
  };
  const toggleDay = (day: string) => setSchedule(current => {
    const days = current?.days ?? [];
    return { ...current, days: days.includes(day) ? days.filter(item => item !== day) : [...days, day] };
  });
  const validateStep = () => {
    if (step === 1) {
      if (!name.trim()) return 'Enter an alert name.';
      if (!allVehicles && selectedImeis.length === 0) return 'Select at least one vehicle.';
      if (allVehicles && !allowFleetWide) return 'You do not have access to create a fleet-wide alert.';
    }
    if (step === 2) {
      if (numberField && !(Number(config[numberField]) > 0)) return `Enter a valid ${titleCase(numberField).toLowerCase()}.`;
      if (type === 'low_battery' && Number(config.level) > 5) return 'Battery level must be between 1 and 5.';
      if (type === 'low_score' && Number(config.scoreThreshold) > 100) return 'Score must be between 1 and 100.';
      if (type === 'geofence' && !config.geofenceId) return 'Select a geofence.';
      if (type === 'speed_zone' && !config.speedZoneId) return 'Select a speed zone.';
      if (type === 'maintenance' && (!config.serviceType || (config.serviceType === 'Other' && !String(config.customServiceType ?? '').trim()))) return 'Select a service type and enter its name when choosing Other.';
    }
    return '';
  };
  const next = () => {
    const message = validateStep();
    if (message) { setError(message); return; }
    setError(''); setStep(value => Math.min(3, value + 1));
  };
  const save = async () => {
    const message = validateStep();
    if (message) { setError(message); return; }
    setSaving(true); setError('');
    const payload = {
      name: name.trim(), type, active, config,
      vehicleImeis: allVehicles ? [] : selectedImeis,
      schedule: scheduled ? schedule : null,
      notifications,
    };
    try {
      const result = initial?.id
        ? await api.put<FleetAlertRule>(`/alerts/${initial.id}`, payload)
        : await api.post<FleetAlertRule>('/alerts', payload);
      onSaved(result.data);
    } catch (requestError: any) {
      const status = requestError?.response?.status;
      setError(status === 403 ? 'You do not have permission to save this alert for the selected vehicles.' : 'The alert could not be saved. Check your connection and try again.');
    } finally { setSaving(false); }
  };

  const vehicleRow = (vehicle: AlertVehicle) => {
    const checked = allVehicles || selectedImeis.includes(vehicle.imei);
    return <Pressable key={vehicle.id} onPress={() => selectIds([vehicle.id])} style={s.vehicleRow} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[s.checkbox, checked && s.checkboxSelected]}>{checked ? <PhosphorIcon name="check" size={13} color="#fff" /> : null}</View>
      <View style={{ flex: 1 }}><Text style={s.vehiclePlate}>{vehicle.plate}</Text><Text style={s.vehicleName}>{vehicle.name}</Text></View>
    </Pressable>;
  };
  const groupRow = (group: AlertVehicleGroup) => {
    const members = group.vehicleIds.filter(id => filteredIds.has(id) && vehicles.some(vehicle => vehicle.id === id));
    if (!members.length) return null;
    const memberImeis = members.map(id => vehicles.find(vehicle => vehicle.id === id)!.imei);
    const count = memberImeis.filter(imei => allVehicles || selectedImeis.includes(imei)).length;
    const checked = count === memberImeis.length;
    return <View key={group.id}>
      <Pressable onPress={() => selectIds(members)} style={s.groupRow} accessibilityRole="checkbox" accessibilityState={{ checked }}>
        <View style={[s.checkbox, count > 0 && s.checkboxSelected]}>{count > 0 ? <PhosphorIcon name={checked ? 'check' : 'minus'} size={13} color="#fff" /> : null}</View>
        <Text style={s.groupName}>{group.name}</Text><Text style={s.count}>{members.length}</Text>
      </Pressable>
      {members.map(id => vehicleRow(vehicles.find(vehicle => vehicle.id === id)!))}
    </View>;
  };

  return <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <SafeAreaView style={s.container} edges={['top', 'bottom']}>
      <View style={s.header}>
        <Pressable onPress={step > 1 ? () => { setError(''); setStep(value => value - 1); } : onClose} accessibilityLabel={step > 1 ? 'Previous step' : 'Close alert form'}><PhosphorIcon name="back" size={21} color={t.ink}/></Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}><Text style={s.headerTitle}>{initial ? 'Edit Alert Rule' : 'New Alert Rule'}</Text><Text style={s.headerSubtitle}>Step {step} of 3 · {['Vehicles', 'Alert type', 'Settings'][step - 1]}</Text></View>
        <Pressable onPress={onClose} accessibilityLabel="Close"><PhosphorIcon name="close" size={20} color={t.secondary}/></Pressable>
      </View>
      <View style={s.progress}>{[1, 2, 3].map(number => <View key={number} style={[s.progressSegment, number <= step && s.progressActive]}/>)}</View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
        {step === 1 && <>
          <Text style={s.sectionTitle}>Rule name</Text>
          <TextInput value={name} onChangeText={setName} placeholder="For example, Main Fleet Speed" placeholderTextColor={t.muted} style={s.input} accessibilityLabel="Alert rule name" />
          <View style={s.sectionHeading}><Text style={s.sectionTitle}>Vehicles</Text><Text style={s.count}>{allVehicles ? 'All vehicles' : `${selectedImeis.length} selected`}</Text></View>
          {allowFleetWide && <Pressable onPress={() => { setAllVehicles(value => !value); setSelectedImeis([]); }} style={s.allRow} accessibilityRole="checkbox" accessibilityState={{ checked: allVehicles }}><View style={[s.checkbox, allVehicles && s.checkboxSelected]}>{allVehicles ? <PhosphorIcon name="check" size={13} color="#fff"/> : null}</View><View style={{ flex: 1 }}><Text style={s.vehiclePlate}>All current and future vehicles</Text><Text style={s.vehicleName}>This rule will apply across your organization fleet.</Text></View></Pressable>}
          <View style={s.searchBox}><PhosphorIcon name="search" size={16} color={t.secondary}/><TextInput value={search} onChangeText={setSearch} placeholder="Search vehicle or plate" placeholderTextColor={t.muted} style={s.searchInput}/><Pressable onPress={() => selectIds(vehicles.map(vehicle => vehicle.id))}><Text style={s.selectAll}>{selectedImeis.length === vehicles.length && vehicles.length > 0 ? 'Deselect all' : 'Select all'}</Text></Pressable></View>
          {groups.map(groupRow)}
          {ungrouped.length ? <View><Text style={s.groupHeading}>Other vehicles</Text>{ungrouped.map(vehicleRow)}</View> : null}
          {!vehicles.length ? <Text style={s.empty}>No vehicles are available for your account.</Text> : null}
        </>}
        {step === 2 && <>
          <Text style={s.sectionTitle}>Alert type and trigger value</Text>
          {numberField ? <View style={s.configBlock}><Text style={s.sectionTitle}>{type === 'over_speed' || type === 'speed_zone' ? 'Speed limit (km/h)' : type === 'low_battery' ? 'Battery level (1–5)' : type === 'low_score' ? 'Score threshold (1–100)' : 'Duration (minutes)'}</Text><TextInput keyboardType="numeric" value={String(config[numberField] ?? (type === 'over_speed' ? 80 : type === 'speed_zone' ? 60 : type === 'idle' ? 10 : type === 'low_battery' ? 2 : type === 'low_score' ? 70 : 5))} onChangeText={value => setConfig(current => ({ ...current, [numberField]: Number(value) || 0 }))} style={s.input} accessibilityLabel="Alert threshold"/><Text style={s.hint}>This value controls when the selected alert is triggered.</Text></View> : null}
          <Text style={s.fieldLabel}>Select alert type</Text>
          <View style={s.typeGrid}>{TYPES.map(option => <Pressable key={option.id} onPress={() => { setType(option.id); setConfig(defaultConfigForType(option.id)); }} style={[s.typeCard, type === option.id && s.typeCardSelected]} accessibilityRole="radio" accessibilityState={{ selected: type === option.id }}>
            <PhosphorIcon name={option.icon} size={19} color={type === option.id ? t.red : t.secondary}/><Text style={[s.typeLabel, type === option.id && s.typeLabelSelected]}>{option.label}</Text><Text style={s.typeDescription}>{option.description}</Text>
          </Pressable>)}</View>
          {zoneNeeded ? <View style={s.configBlock}><Text style={s.sectionTitle}>{type === 'geofence' ? 'Geofence' : 'Speed Zone'}</Text>{(type === 'geofence' ? geofences : speedZones).map(zone => { const field = type === 'geofence' ? 'geofenceId' : 'speedZoneId'; return <Pressable key={zone.id} onPress={() => setConfig(current => ({ ...current, [field]: zone.id }))} style={s.choiceRow}><View style={[s.radio, config[field] === zone.id && s.radioSelected]}>{config[field] === zone.id ? <View style={s.radioDot}/> : null}</View><Text style={s.vehiclePlate}>{zone.name}{'speedLimit' in zone ? ` · ${zone.speedLimit} km/h` : ''}</Text></Pressable>})}{!(type === 'geofence' ? geofences : speedZones).length ? <Text style={s.empty}>{type === 'geofence' ? 'Create a geofence before using this alert type.' : 'Create a speed zone before using this alert type.'}</Text> : null}</View> : null}
          {type === 'maintenance' ? <View style={s.configBlock}><Text style={s.sectionTitle}>Service type</Text><Pressable onPress={() => setServicePickerOpen(value => !value)} style={s.input}><Text style={s.vehiclePlate}>{String(config.serviceType ?? 'Select service type')}  ▾</Text></Pressable>{servicePickerOpen ? SERVICE_TYPES.map(serviceType => <Pressable key={serviceType} onPress={() => { setConfig(current => ({ ...current, serviceType, customServiceType: serviceType === 'Other' ? current.customServiceType ?? '' : '' })); setServicePickerOpen(false); }} style={s.choiceRow}><Text style={[s.vehiclePlate, config.serviceType === serviceType && { color: t.red }]}>{serviceType}</Text></Pressable>) : null}{config.serviceType === 'Other' ? <TextInput value={String(config.customServiceType ?? '')} onChangeText={customServiceType => setConfig(current => ({ ...current, customServiceType }))} placeholder="Enter custom service type" maxLength={80} style={s.input}/> : null}</View> : null}
          {type === 'geofence' ? <View style={s.configBlock}><Text style={s.sectionTitle}>Trigger when vehicle</Text><View style={s.choiceOptions}>{(['enter', 'exit', 'both'] as const).map(event => <Pressable key={event} onPress={() => setConfig(current => ({ ...current, geofenceEvent: event }))} style={[s.choiceButton, (config.geofenceEvent ?? 'both') === event && s.choiceSelected]}><Text style={[s.choiceText, (config.geofenceEvent ?? 'both') === event && s.choiceTextSelected]}>{titleCase(event)}</Text></Pressable>)}</View></View> : null}
          {type === 'tow' || type === 'ignition_on' || type === 'ignition_off' || type === 'power_cut' || type === 'no_gps' || type === 'offline' ? <Text style={s.hint}>{selectedType.description}</Text> : null}
        </>}
        {step === 3 && <>
          <View style={s.settingRow}><View style={{ flex: 1 }}><Text style={s.rowTitle}>Rule active</Text><Text style={s.hint}>Inactive rules do not trigger alerts.</Text></View><Switch value={active} onValueChange={setActive} trackColor={{ true: t.red }}/></View>
          <View style={s.card}>
            <View style={s.settingRow}><View style={{ flex: 1 }}><Text style={s.rowTitle}>Schedule</Text><Text style={s.hint}>Limit when this rule can trigger.</Text></View><Switch value={scheduled} onValueChange={setScheduled} trackColor={{ true: t.red }}/></View>
            {scheduled ? <>
              <Text style={s.fieldLabel}>Days</Text><View style={s.dayRow}>{DAYS.map(day => { const selected = schedule?.days?.includes(day.id) ?? false; return <Pressable key={day.id} onPress={() => toggleDay(day.id)} style={[s.dayButton, selected && s.daySelected]} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}><Text style={[s.dayText, selected && s.dayTextSelected]}>{day.label}</Text></Pressable>; })}</View>
              <Text style={s.fieldLabel}>Date range (optional)</Text><View style={s.inlineFields}><TextInput value={schedule?.from ?? ''} onChangeText={value => setSchedule(current => ({ ...current, from: value }))} placeholder="From · YYYY-MM-DD" placeholderTextColor={t.muted} style={[s.input, s.halfInput]}/><TextInput value={schedule?.to ?? ''} onChangeText={value => setSchedule(current => ({ ...current, to: value }))} placeholder="To · YYYY-MM-DD" placeholderTextColor={t.muted} style={[s.input, s.halfInput]}/></View>
              <Text style={s.fieldLabel}>Time window (optional)</Text><View style={s.inlineFields}><TextInput value={schedule?.timeFrom ?? ''} onChangeText={value => setSchedule(current => ({ ...current, timeFrom: value }))} placeholder="Start · HH:MM" placeholderTextColor={t.muted} style={[s.input, s.halfInput]}/><TextInput value={schedule?.timeTo ?? ''} onChangeText={value => setSchedule(current => ({ ...current, timeTo: value }))} placeholder="End · HH:MM" placeholderTextColor={t.muted} style={[s.input, s.halfInput]}/></View>
            </> : null}
          </View>
          <View style={s.notificationCard}><View style={s.settingRow}><View style={{ flex: 1 }}><Text style={s.rowTitle}>Mobile push</Text><Text style={s.hint}>Send this alert to devices that enabled notifications.</Text></View><Switch value={notifications?.appPush === true} onValueChange={value => setNotifications(current => ({ ...current, appPush: value, ...(value ? { appSound: current?.appSound ?? true, appSoundId: current?.appSoundId ?? 'trackvee' } : {}) }))} trackColor={{ true: t.red }}/></View><AlertSoundSettings enabled={notifications?.appPush === true} soundEnabled={notifications?.appSound ?? true} soundId={notifications?.appSoundId ?? 'trackvee'} onSoundEnabledChange={value => setNotifications(current => ({ ...current, appSound: value }))} onSoundIdChange={value => setNotifications(current => ({ ...current, appSoundId: value }))}/></View>
        </>}
        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>
      <View style={s.footer}>
        {step < 3 ? <Pressable onPress={next} style={s.primary}><Text style={s.primaryText}>Continue</Text><PhosphorIcon name="forward" size={17} color="#fff"/></Pressable>
          : <Pressable disabled={saving} onPress={() => void save()} style={[s.primary, saving && s.disabled]}>{saving ? <ActivityIndicator size="small" color="#fff"/> : null}<Text style={s.primaryText}>{saving ? 'Saving…' : initial ? 'Save changes' : 'Create alert rule'}</Text></Pressable>}
      </View>
    </SafeAreaView>
  </KeyboardAvoidingView>;
}

function createStyles(t: AppTheme) { return StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg }, header: { minHeight: 58, paddingHorizontal: 18, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }, headerTitle: { color: t.ink, fontWeight: '700', fontSize: 16 }, headerSubtitle: { color: t.secondary, fontSize: 11, marginTop: 3 }, progress: { flexDirection: 'row', gap: 5, paddingHorizontal: 18, paddingVertical: 10 }, progressSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: t.border }, progressActive: { backgroundColor: t.red }, body: { padding: 18, paddingBottom: 28 }, sectionTitle: { color: t.ink, fontSize: 13, fontWeight: '700', marginBottom: 9 }, sectionHeading: { marginTop: 22, marginBottom: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, input: { minHeight: 44, borderWidth: 1, borderColor: t.border, borderRadius: 7, paddingHorizontal: 12, color: t.ink, fontSize: 13 }, allRow: { minHeight: 62, paddingHorizontal: 11, marginBottom: 9, borderWidth: 1, borderColor: t.border, borderRadius: 7, flexDirection: 'row', alignItems: 'center', gap: 10 }, searchBox: { minHeight: 42, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }, searchInput: { flex: 1, color: t.ink, fontSize: 13, paddingVertical: 8 }, selectAll: { color: t.red, fontSize: 11, fontWeight: '600' }, groupRow: { minHeight: 40, backgroundColor: t.bg2, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderTopWidth: 1, borderColor: t.border }, groupName: { flex: 1, color: t.ink, fontSize: 12, fontWeight: '700' }, groupHeading: { paddingVertical: 9, color: t.secondary, fontSize: 11, fontWeight: '700' }, vehicleRow: { minHeight: 52, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: t.border }, checkbox: { width: 19, height: 19, borderRadius: 4, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }, checkboxSelected: { borderColor: t.red, backgroundColor: t.red }, vehiclePlate: { color: t.ink, fontSize: 12, fontWeight: '600' }, vehicleName: { color: t.secondary, fontSize: 11, marginTop: 3 }, count: { color: t.secondary, fontSize: 11 }, empty: { color: t.secondary, fontSize: 12, marginVertical: 14, textAlign: 'center' }, typeGrid: { gap: 8 }, typeCard: { minHeight: 69, padding: 11, borderWidth: 1, borderColor: t.border, borderRadius: 7, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }, typeCardSelected: { borderColor: t.red, backgroundColor: t.surface }, typeLabel: { color: t.ink, fontSize: 12, fontWeight: '700' }, typeLabelSelected: { color: t.red }, typeDescription: { width: '100%', color: t.secondary, fontSize: 10, marginLeft: 27, marginTop: -5 }, configBlock: { marginTop: 4, marginBottom: 14, padding: 12, backgroundColor: t.bg2, borderRadius: 7 }, choiceRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderColor: t.border }, radio: { width: 18, height: 18, borderWidth: 1, borderColor: t.border, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, radioSelected: { borderColor: t.red }, radioDot: { width: 9, height: 9, backgroundColor: t.red, borderRadius: 5 }, choiceOptions: { flexDirection: 'row', gap: 7 }, choiceButton: { flex: 1, minHeight: 38, borderWidth: 1, borderColor: t.border, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, choiceSelected: { borderColor: t.red, backgroundColor: t.surface }, choiceText: { color: t.secondary, fontSize: 12 }, choiceTextSelected: { color: t.red, fontWeight: '700' }, hint: { color: t.secondary, fontSize: 11, lineHeight: 16, marginTop: 4 }, settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 }, rowTitle: { color: t.ink, fontSize: 13, fontWeight: '700' }, card: { padding: 13, marginTop: 13, borderWidth: 1, borderColor: t.border, borderRadius: 8 }, notificationCard: { paddingVertical: 13, marginTop: 13 }, fieldLabel: { marginTop: 15, marginBottom: 7, color: t.secondary, fontSize: 11, fontWeight: '600' }, dayRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 5 }, dayButton: { width: 36, height: 36, borderWidth: 1, borderColor: t.border, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, daySelected: { borderColor: t.red, backgroundColor: t.surface }, dayText: { color: t.secondary, fontWeight: '600', fontSize: 11 }, dayTextSelected: { color: t.red }, inlineFields: { flexDirection: 'row', gap: 8 }, halfInput: { flex: 1, fontSize: 11, paddingHorizontal: 8 }, error: { color: t.red, fontSize: 12, marginTop: 15 }, footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 22, borderTopWidth: 1, borderColor: t.border }, primary: { minHeight: 47, paddingHorizontal: 16, backgroundColor: t.red, borderRadius: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, primaryText: { color: '#fff', fontSize: 13, fontWeight: '700' }, disabled: { opacity: 0.7 },
}); }
