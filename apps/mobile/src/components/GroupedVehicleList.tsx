import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { FleetVehicle } from '../hooks/useFleet';
import { PhosphorIcon } from './PhosphorIcon';
import { useTheme } from '../hooks/useTheme';

export interface VehicleGroupOption { id: string; name: string; vehicleIds: string[]; }

type Props = {
  vehicles: FleetVehicle[];
  groups: VehicleGroupOption[];
  query: string;
  selected: string[] | null;
  onToggleVehicle: (id: string) => void;
  onToggleGroup: (ids: string[]) => void;
  singleSelectedId?: string;
  onSelectSingle?: (id: string) => void;
};

/** Shared grouped vehicle list used by Reports and fleet-wide History/Replay pickers. */
export function GroupedVehicleList({ vehicles, groups, query, selected, onToggleVehicle, onToggleGroup, singleSelectedId, onSelectSingle }: Props) {
  const t = useTheme();
  const s = useMemo(() => StyleSheet.create({
    list: { paddingHorizontal: 18 },
    groupRow: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderColor: t.border, backgroundColor: t.bg2, paddingHorizontal: 8 },
    groupName: { flex: 1, color: t.ink, fontSize: 13, fontWeight: '700' },
    groupCount: { color: t.secondary, fontSize: 12 },
    choiceRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderColor: t.border, paddingHorizontal: 4 },
    choiceLabel: { color: t.ink, fontSize: 14, fontWeight: '500' },
    choiceHint: { color: t.secondary, fontSize: 11, marginTop: 3 },
    checkbox: { height: 20, width: 20, borderWidth: 1.5, borderColor: t.muted, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    checkboxOn: { borderColor: t.red, backgroundColor: t.red },
    empty: { padding: 18, color: t.secondary, fontSize: 13 },
  }), [t]);
  const normalized = query.trim().toLowerCase();
  const matches = (vehicle: FleetVehicle) => `${vehicle.licensePlate ?? ''} ${vehicle.make ?? ''} ${vehicle.model ?? ''} ${vehicle.name}`.toLowerCase().includes(normalized);
  const assigned = new Set(groups.flatMap(group => group.vehicleIds));
  const sections = [
    ...groups.map(group => ({ id: group.id, name: group.name, vehicles: vehicles.filter(vehicle => group.vehicleIds.includes(vehicle.id) && matches(vehicle)) })),
    { id: 'unassigned', name: 'Unassigned', vehicles: vehicles.filter(vehicle => !assigned.has(vehicle.id) && matches(vehicle)) },
  ].filter(section => section.vehicles.length > 0);
  if (!sections.length) return <Text style={s.empty}>{vehicles.length ? 'No vehicles match your search.' : 'No vehicles available.'}</Text>;

  return <ScrollView style={s.list} keyboardShouldPersistTaps="handled">
    {sections.map(section => {
      const ids = section.vehicles.map(vehicle => vehicle.id);
      const selectedCount = ids.filter(id => selected === null || selected.includes(id)).length;
      const groupHeading = <View style={s.groupRow}>
        {!onSelectSingle ? <View style={[s.checkbox, (selectedCount === ids.length || selectedCount > 0) && s.checkboxOn]}>{selectedCount > 0 ? <PhosphorIcon name={selectedCount === ids.length ? 'check' : 'minus'} size={14} color="#fff" /> : null}</View> : <PhosphorIcon name="folder-open" size={17} color={t.secondary} />}
        <Text style={s.groupName}>{section.name}</Text><Text style={s.groupCount}>{section.vehicles.length}</Text>
      </View>;
      return <View key={section.id}>
        {onSelectSingle ? groupHeading : <Pressable onPress={() => onToggleGroup(ids)}>{groupHeading}</Pressable>}
        {section.vehicles.map(vehicle => {
          const isSelected = onSelectSingle ? singleSelectedId === vehicle.id : selected === null || selected.includes(vehicle.id);
          return <Pressable key={vehicle.id} onPress={() => onSelectSingle ? onSelectSingle(vehicle.id) : onToggleVehicle(vehicle.id)} style={s.choiceRow}>
            {!onSelectSingle ? <View style={[s.checkbox, isSelected && s.checkboxOn]}>{isSelected ? <PhosphorIcon name="check" size={14} color="#fff" /> : null}</View> : null}
            <View style={{ flex: 1 }}><Text style={s.choiceLabel}>{vehicle.licensePlate || `#${vehicle.displayId}`}</Text><Text style={s.choiceHint}>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.name}</Text></View>
            {onSelectSingle && isSelected ? <PhosphorIcon name="check" size={18} color={t.red} /> : null}
          </Pressable>;
        })}
      </View>;
    })}
  </ScrollView>;
}
