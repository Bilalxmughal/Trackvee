import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeftIcon as IconArrowLeft, PlusIcon as IconPlus, PencilSimpleIcon as IconPencil, TrashIcon as IconTrash, AirplaneIcon as IconPlane, UsersIcon as IconUsers, CarIcon as IconCar, MapPinIcon as IconMapPin, ContactlessPaymentIcon as IconNfc, ArrowClockwiseIcon as IconRefresh, SquaresFourIcon as IconLayoutDashboard, DownloadSimpleIcon as IconDownload, UploadSimpleIcon as IconUpload, CopyIcon as IconCopy, EyeIcon as IconEye, ClockCounterClockwiseIcon as IconHistory, MagnifyingGlassIcon as IconSearch, ProhibitIcon as IconBan, CheckCircleIcon as IconCircleCheck, GearIcon as IconSettings, KeyIcon as IconKey, LockIcon as IconLock, SignOutIcon as IconLogout, PlayIcon as IconPlayerPlay, PauseIcon as IconPlayerPause, ArrowClockwiseIcon as IconRotateClockwise } from '@phosphor-icons/react';
import { MapContainer, TileLayer, Marker, Polyline, Tooltip, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../api/client';
import CustomSelect from '../components/CustomSelect';
import DateRangePicker, { DateRange } from '../components/DateRangePicker';
import { useToast } from '../contexts/ToastContext';
import { useTheme } from '../contexts/ThemeContext';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import FormField, { inputStyle, selectStyle, FormActions } from '../components/FormField';
import Spinner from '../components/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { useInternalRolePerms } from '../contexts/InternalRolePermsContext';
import { useCityFilter } from '../contexts/CityFilterContext';
import TableCard from '../components/TableCard';
import type { UserRole } from '@yotrack/types';
import { fmtDateTime } from '../utils/date';
import AirlineDispatchRulesPanel from './AirlineDispatchRulesPanel';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface Airline {
  id: string; displayId: number; organizationId: string | null; name: string; iataCode: string | null;
  contactPerson: string | null; contactPhone: string | null;
  cityId: string | null; logoData: string | null;
  createdAt: string; crewCount: number; vehicleCount: number;
}
interface ClientOrganizationOption { id: string; displayId: number; name: string; type: string; isActive: boolean; }
interface Crew {
  id: string; displayId: number; airlineCrewId: string | null; airlineId: string; airlineName?: string;
  name: string; designation: string | null;
  stopName: string | null; stopLat: number | null; stopLng: number | null;
  nfcCardUid: string | null; phone: string | null;
  cityId: string | null; status: string;
  createdAt: string;
}
interface VehicleRow {
  id: string; display_id: number; name: string;
  license_plate: string | null; make: string | null; model: string | null;
  type: string; lifecycle_status: string; city_id: string | null;
  airlineId?: string; airlineName?: string; has_pin?: boolean;
  last_login_at?: string | null; has_active_session?: boolean;
}
interface Trip {
  t_id: string; t_flight_number: string | null; t_status: string;
  t_checkin_at: string | null; t_checkin_stop: string | null;
  t_checkout_at: string | null; t_checkout_stop: string | null;
  t_km_travelled: string | null;
  crew_name: string; crew_airline_id: string | null; crew_designation: string | null; crew_display_id: number;
  vehicle_name: string; license_plate: string | null;
}

interface AirlineAirport {
  id: string; displayId: number; organizationId: string;
  name: string; iataCode: string | null; cityId: string | null;
  lat: number; lng: number; createdAt: string;
}

// phone fields store raw digits (10 digits after +92), e.g. "3001234567"
type AirlineForm = { name: string; iataCode: string; contactPerson: string; contactPhone: string; cityId: string; organizationId: string; logoData: string; };
type CrewForm = { airlineCrewId: string; name: string; designation: string; stopName: string; stopLat: string; stopLng: string; nfcCardUid: string; phone: string; airlineId: string; cityId: string; status: string; };
interface CrewImportPreviewRow {
  sourceRow: number; airlineId: string; airlineName: string; airlineCrewId: string; name: string;
  designation: string | null; cityId: string | null; stopName: string | null;
  stopLat: number | null; stopLng: number | null; nfcCardUid: string | null;
  phone: string | null; status: string; existingCrewRecordId?: string; issues: string[];
}
type AirportForm = { name: string; iataCode: string; cityId: string; lat: string; lng: string; };
type PageView = 'dashboard' | 'airlines' | 'crews' | 'vehicles' | 'trips' | 'settings';

interface GroupedTrip {
  group_id: string; display_id: number; crew_count: number;
  vehicle_id: string; vehicle_name: string; license_plate: string | null; make: string | null; model: string | null; vehicle_display_id: number;
  flight_number: string | null; airline_id: string; airline_name: string;
  origin: string | null; origin_lat: number | null; origin_lng: number | null;
  checkin_at: string; checkout_at: string | null;
  km_travelled: number; status: string; crew_names: string; trip_ids: string[];
}
const scanLocationLabel: Record<string, string> = {
  scanner_gps: 'Scanner GPS',
  vehicle_tracker: 'Vehicle tracker',
};

interface CrewTripDetail {
  id: string;
  status: string;
  checkin_at: string;
  checkin_stop: string | null;
  checkin_lat: number | null;
  checkin_lng: number | null;
  checkin_location_source: string | null;
  checkout_at: string | null;
  checkout_stop: string | null;
  checkout_lat: number | null;
  checkout_lng: number | null;
  checkout_location_source: string | null;
  planned_stop: string | null;
  planned_lat: number | null;
  planned_lng: number | null;
  initial_eta_at: string | null;
  km_travelled: string | null;
  flight_number: string | null;
  crew_name: string;
  crew_airline_id: string | null;
  crew_display_id: number;
  crew_designation: string | null;
  crew_phone: string | null;
}

interface TripRoutePoint {
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  ignition: boolean | null;
  timestamp: string;
}

interface TripDetailData {
  groupId: string;
  selectedTripId: string;
  distanceKm: number | null;
  incompleteCoverage: boolean;
  vehicle: {
    id: string; name: string; licensePlate: string | null; displayId: number;
    make: string | null; model: string | null; year: number | null; type: string | null;
  };
  trips: CrewTripDetail[];
  route: TripRoutePoint[];
  eta: { arrivalAt: string; estimatedAt: string; remainingKm: number } | null;
}

const tripTime = { format: (date: Date) => fmtDateTime(date, 'Asia/Karachi') };
const tripClock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'Asia/Karachi' });

function tripDuration(milliseconds: number) {
  const minutes = Math.floor(Math.max(0, milliseconds) / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function scanPoint(latitude: number | null, longitude: number | null): [number, number] | null {
  if (latitude == null || longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return null;
  return [latitude, longitude];
}

const blankAirline = (): AirlineForm => ({ name: '', iataCode: '', contactPerson: '', contactPhone: '', cityId: '', organizationId: '', logoData: '' });
const blankCrew = (airlineId = ''): CrewForm => ({ airlineCrewId: '', name: '', designation: '', stopName: '', stopLat: '', stopLng: '', nfcCardUid: '', phone: '', airlineId, cityId: '', status: 'active' });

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
const DESIGNATIONS = ['Captain', 'Co-Pilot', 'Senior Cabin Crew', 'Cabin Crew', 'Purser', 'Engineer', 'Ground Staff', 'Other'];

// Pakistani phone: +92 3XX XXXXXXX (10 digits after country code, starting with 3)
function formatPakPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^92/, '').replace(/^0/, '');
  return digits.slice(0, 10);
}
function isPakPhoneValid(digits: string): boolean {
  return digits.length === 10 && digits.startsWith('3');
}
function displayPhone(digits: string): string {
  if (!digits) return '';
  return `+92 ${digits}`;
}
function storedPhone(digits: string): string {
  return digits ? `+92${digits}` : '';
}

// ─── Mini Map ─────────────────────────────────────────────────────────────────

function MapClickHandler({ onMove }: { onMove: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onMove(e.latlng.lat, e.latlng.lng); } });
  return null;
}

function CrewMiniMap({ lat, lng, onChange, height = 180, defaultCenter }: { lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void; height?: number; defaultCenter?: [number, number]; }) {
  const fallback = defaultCenter ?? [30.3753, 69.3451];
  const center: [number, number] = (lat && lng) ? [lat, lng] : fallback;
  const zoom = (lat && lng) ? 14 : (defaultCenter ? 12 : 5);
  const markerRef = useRef<L.Marker | null>(null);
  return (
    <div style={{ height, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--input-border)', marginTop: 6 }}>
      <MapContainer key={`${lat}-${lng}-init`} center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} zoomControl>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapClickHandler onMove={onChange} />
        {lat != null && lng != null && (
          <Marker position={[lat, lng]} draggable ref={markerRef}
            eventHandlers={{ dragend() { const pos = markerRef.current?.getLatLng(); if (pos) onChange(pos.lat, pos.lng); } }} />
        )}
      </MapContainer>
    </div>
  );
}

function pathToView(pathname: string): PageView {
  if (pathname.includes('/airlines/dashboard')) return 'dashboard';
  if (pathname.includes('/airlines/clients'))   return 'airlines';
  if (pathname.includes('/airlines/crew'))      return 'crews';
  if (pathname.includes('/airlines/vehicles'))  return 'vehicles';
  if (pathname.includes('/airlines/trips'))     return 'trips';
  if (pathname.includes('/airlines/settings'))  return 'settings';
  return 'airlines';
}

// ─── Trip Replay Map ──────────────────────────────────────────────────────────

function MapFlyTo({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => { map.panTo([lat, lng], { animate: true }); }, [lat, lng, map]);
  return null;
}

function FitTripMap({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 16 });
  }, [map, points]);
  return null;
}

function TripReplayMap({ route, trip }: { route: TripRoutePoint[]; trip: CrewTripDetail }) {
  const [playing, setPlaying] = useState(false);
  const [idx, setIdx] = useState(0);
  const pickup = useMemo(() => scanPoint(trip.checkin_lat, trip.checkin_lng), [trip.checkin_lat, trip.checkin_lng]);
  const dropoff = useMemo(() => scanPoint(trip.checkout_lat, trip.checkout_lng), [trip.checkout_lat, trip.checkout_lng]);
  const { bounds, segments, gaps, stops, arrows } = useMemo(() => {
    const points = route.map(({ latitude, longitude }): [number, number] => [latitude, longitude]);
    const segments: [number, number][][] = [];
    const gaps: { index: number; duration: number }[] = [];
    const stops: { index: number; duration: number; label: string }[] = [];
    const arrows: number[] = [];
    let segmentStart = 0;
    let stopStart: number | null = null;
    const arrowStep = Math.max(1, Math.ceil(route.length / 200));
    for (let index = 0; index < route.length; index++) {
      const current = route[index];
      const gap = index > 0 && Date.parse(current.timestamp) - Date.parse(route[index - 1].timestamp) > 600_000;
      if (gap) {
        segments.push(points.slice(segmentStart, index));
        gaps.push({ index, duration: Date.parse(current.timestamp) - Date.parse(route[index - 1].timestamp) });
        segmentStart = index;
      }
      const stationary = current.speed <= 2;
      const moved = stopStart !== null && L.latLng(points[stopStart]).distanceTo(points[index]) > 100;
      if (stopStart !== null && (gap || !stationary || moved)) {
        const duration = Date.parse(route[index - 1].timestamp) - Date.parse(route[stopStart].timestamp);
        if (duration >= 120_000) stops.push({ index: stopStart, duration, label: route[stopStart].ignition ? 'Idle' : route[stopStart].ignition === false ? 'Parked' : 'Stopped' });
        stopStart = null;
      }
      if (stationary && stopStart === null) stopStart = index;
      if (!gap && current.speed >= 5 && index % arrowStep === 0) arrows.push(index);
    }
    if (stopStart !== null) {
      const duration = Date.parse(route[route.length - 1].timestamp) - Date.parse(route[stopStart].timestamp);
      if (duration >= 120_000) stops.push({ index: stopStart, duration, label: route[stopStart].ignition ? 'Idle' : route[stopStart].ignition === false ? 'Parked' : 'Stopped' });
    }
    segments.push(points.slice(segmentStart));
    return { bounds: [...points, ...(pickup ? [pickup] : []), ...(dropoff ? [dropoff] : [])], segments, gaps, stops, arrows };
  }, [route, pickup, dropoff]);

  useEffect(() => {
    if (!playing || idx >= route.length - 1) return;
    const timer = setTimeout(() => setIdx(idx + 1), 80);
    return () => clearTimeout(timer);
  }, [playing, idx, route.length]);

  const current = route[idx];
  const finalPoint = idx >= route.length - 1;
  const timeline = [...stops, ...gaps.map(gap => ({ ...gap, label: 'GPS data gap' }))].sort((a, b) => a.index - b.index);

  function seek(index: number) {
    setPlaying(false);
    setIdx(index);
  }

  return (
    <div>
      <div style={{ height: 360, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}>
        {bounds.length ? (
          <MapContainer center={bounds[0]} zoom={13} style={{ height: '100%', width: '100%' }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <FitTripMap points={bounds} />
            {segments.map((segment, index) => segment.length > 1 && (
              <Polyline key={index} positions={segment} color="#dc2626" weight={3.5} opacity={0.85} />
            ))}
            {gaps.map(({ index }) => (
              <Polyline key={index} positions={[[route[index - 1].latitude, route[index - 1].longitude], [route[index].latitude, route[index].longitude]]} color="#6b7280" weight={3} dashArray="6 8">
                <Tooltip>GPS data gap</Tooltip>
              </Polyline>
            ))}
            {arrows.map(index => {
              const point = route[index];
              const heading = Number.isFinite(point.heading) ? point.heading : 0;
              return <Marker key={index} position={[point.latitude, point.longitude]} interactive={false}
                icon={L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7], html: `<svg viewBox="0 0 14 14" width="14" height="14" style="transform:rotate(${heading}deg)"><path fill="#2563eb" stroke="white" d="M7 1 L13 13 L7 10 L1 13 Z"/></svg>` })} />;
            })}
            {pickup && <Marker position={pickup} zIndexOffset={1000} icon={tripPinIcon('S', '#059669')}>
              <Tooltip>{trip.checkin_location_source === 'vehicle_tracker' ? 'Check-in · Vehicle tracker' : 'Check-in location'}</Tooltip>
            </Marker>}
            {dropoff && <Marker position={dropoff} zIndexOffset={1000} icon={tripPinIcon('E', '#dc2626')}>
              <Tooltip>{trip.checkout_location_source === 'vehicle_tracker' ? 'Checkout · Vehicle tracker' : 'Checkout location'}</Tooltip>
            </Marker>}
            {stops.map(({ index, duration, label }) => (
              <Marker key={index} position={[route[index].latitude, route[index].longitude]} icon={tripPinIcon(label === 'Idle' ? 'I' : 'P', label === 'Idle' ? '#b45309' : '#111827')}>
                <Tooltip>{label} · {tripDuration(duration)}</Tooltip>
              </Marker>
            ))}
            {current && <>
              <Marker position={[current.latitude, current.longitude]} icon={tripPinIcon('', '#2563eb')} />
              {idx > 0 && <MapFlyTo lat={current.latitude} lng={current.longitude} />}
            </>}
          </MapContainer>
        ) : (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)', fontSize: 13 }}>No recorded GPS locations</div>
        )}
      </div>
      {!route.length && bounds.length > 0 && <p style={{ fontSize: 12, color: 'var(--muted)' }}>No vehicle route was recorded.</p>}
      {route.length > 0 && <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <button type="button" disabled={route.length < 2} onClick={() => {
            if (playing && !finalPoint) { setPlaying(false); return; }
            if (finalPoint) setIdx(0);
            setPlaying(true);
          }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', background: '#dc2626', color: '#fff', border: 0, borderRadius: 8 }}>
            {playing && !finalPoint ? <><IconPlayerPause size={14} /> Pause</> : <><IconPlayerPlay size={14} /> Play</>}
          </button>
          <button type="button" onClick={() => seek(0)} aria-label="Reset replay"><IconRotateClockwise size={16} /></button>
          <input type="range" aria-label="Replay position" min={0} max={route.length - 1} value={idx} onChange={e => seek(Number(e.target.value))} style={{ flex: 1 }} />
        </div>
        {current && <p style={{ fontSize: 12, color: 'var(--muted)' }}>{tripClock.format(new Date(current.timestamp))} PKT · {current.speed.toFixed(1)} km/h</p>}
      </>}
      {timeline.length > 0 && <div style={{ display: 'grid', gap: 6 }}>
        {timeline.map(({ index, label, duration }) => (
          <button key={`${index}-${label}`} type="button" onClick={() => seek(index)}
            style={{ textAlign: 'left', padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6, background: 'transparent', color: 'inherit' }}>
            {tripClock.format(new Date(route[index].timestamp))} · {label} · {tripDuration(duration)}
          </button>
        ))}
      </div>}
    </div>
  );
}

function tripPinIcon(text: string, color: string) {
  return L.divIcon({
    className: '',
    html: `<div style="display:grid;place-items:center;background:${color};width:22px;height:22px;color:white;font-weight:700;border:2px solid white;border-radius:50%">${text}</div>`,
    iconSize: [22, 22], iconAnchor: [11, 11],
  });
}

export default function AirlinesPage() {
  const { toast } = useToast();
  const { dark } = useTheme();
  const { user } = useAuth();
  const role = (user?.role ?? 'viewer') as UserRole;
  const { can: hasPermission } = useInternalRolePerms();
  const { cities, selectedCityId } = useCityFilter();
  const navigate = useNavigate();
  const location = useLocation();

  const view = pathToView(location.pathname);
  const sectionPermission: Record<PageView, string> = {
    dashboard: 'airlines.dashboard', airlines: 'airlines.clients', crews: 'airlines.crew',
    vehicles: 'airlines.vehicles', trips: 'airlines.trips', settings: 'airlines.settings',
  };
  const can = (action: 'view' | 'add' | 'edit' | 'delete') => hasPermission(role, sectionPermission[view], action);
  const canAssignVehicle = hasPermission(role, 'airlines.vehicles', 'assign');
  const canRevokeVehicle = hasPermission(role, 'airlines.vehicles', 'revoke');

  // Redirect bare /airlines to /airlines/clients
  useEffect(() => {
    if (location.pathname === '/airlines' || location.pathname === '/airlines/') {
      navigate('/airlines/clients', { replace: true });
    }
  }, [location.pathname, navigate]);

  // Airlines
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [clientOrganizations, setClientOrganizations] = useState<ClientOrganizationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Airline | null>(null);
  const [airlineModal, setAirlineModal] = useState(false);
  const [airlineForm, setAirlineForm] = useState<AirlineForm>(blankAirline());
  const [editingAirline, setEditingAirline] = useState<string | null>(null);
  const [airlineSaving, setAirlineSaving] = useState(false);
  const [airlineError, setAirlineError] = useState('');

  // Airline detail tabs
  const [tab, setTab] = useState<'crews' | 'vehicles' | 'trips'>('crews');

  // Crews (detail)
  const [crews, setCrews] = useState<Crew[]>([]);
  const [crewLoading, setCrewLoading] = useState(false);
  const [crewModal, setCrewModal] = useState(false);
  const [crewForm, setCrewForm] = useState<CrewForm>(blankCrew());
  const [editingCrew, setEditingCrew] = useState<string | null>(null);
  const [crewSaving, setCrewSaving] = useState(false);
  const [crewError, setCrewError] = useState('');
  const [crewViewOnly, setCrewViewOnly] = useState(false);
  const [deleteConfirmCrew, setDeleteConfirmCrew] = useState<Crew | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [selectedCrewIds, setSelectedCrewIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [bulkDeleteText, setBulkDeleteText] = useState('');

  // Vehicles (detail)
  const [assignedVehicles, setAssignedVehicles] = useState<VehicleRow[]>([]);
  const [allVehicles, setAllVehicles] = useState<VehicleRow[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(false);
  const [assigningVehicle, setAssigningVehicle] = useState('');

  // Trips (detail)
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripsLoading, setTripsLoading] = useState(false);

  // All Crews view
  const [allCrews, setAllCrews] = useState<Crew[]>([]);
  const [allCrewsLoading, setAllCrewsLoading] = useState(false);

  // All Vehicles view
  const [allVehiclesView, setAllVehiclesView] = useState<(VehicleRow & { airlineName: string })[]>([]);
  const [allVehiclesLoading, setAllVehiclesLoading] = useState(false);

  // Dashboard stats
  const [stats, setStats] = useState({ airlines: 0, crews: 0, vehicles: 0, activeTrips: 0 });
  const [recentTrips, setRecentTrips] = useState<Trip[]>([]);
  const [dashLoading, setDashLoading] = useState(false);

  // Airline Clients filters (client-side)
  const [airlineSearch, setAirlineSearch] = useState('');

  // All Crews filters (client-side)
  const [crewSearch, setCrewSearch] = useState('');
  const [crewDesignation, setCrewDesignation] = useState('');
  const [crewPage, setCrewPage] = useState(1);
  const CREW_PAGE_SIZE = 25;

  // All Vehicles filters (client-side)
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleStatus, setVehicleStatus] = useState('');
  const [vehicleAirlineFilter, setVehicleAirlineFilter] = useState('');

  // Trips page
  const [groupedTrips, setGroupedTrips] = useState<GroupedTrip[]>([]);
  const [tripsListLoading, setTripsListLoading] = useState(false);
  const [tripSearch, setTripSearch] = useState('');
  const [tripStop, setTripStop] = useState('');
  const [tripStatus, setTripStatus] = useState('');
  const [tripDateRange, setTripDateRange] = useState<DateRange | undefined>(undefined);
  const [tripDetail, setTripDetail] = useState<TripDetailData | null>(null);
  const [tripDetailLoading, setTripDetailLoading] = useState(false);
  const tripDetailRequest = useRef<AbortController | null>(null);

  // Airports (settings)
  const [airports, setAirports] = useState<AirlineAirport[]>([]);
  const [airportsLoading, setAirportsLoading] = useState(false);
  const [airportModal, setAirportModal] = useState(false);
  const [airportForm, setAirportForm] = useState<AirportForm>({ name: '', iataCode: '', cityId: '', lat: '', lng: '' });
  const [editingAirport, setEditingAirport] = useState<string | null>(null);
  const [airportSaving, setAirportSaving] = useState(false);
  const [airportError, setAirportError] = useState('');
  const [settingsTab, setSettingsTab] = useState<'airports' | 'dispatch-rules'>('airports');
  const [pinModal, setPinModal] = useState<{ vehicleId: string; airlineId: string; label: string } | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState('');

  // ── Filtered data ─────────────────────────────────────────────────────────
  const filteredAirlines = airlines.filter(a => {
    const q = airlineSearch.toLowerCase();
    if (q && !a.name.toLowerCase().includes(q) && !(a.iataCode ?? '').toLowerCase().includes(q) && !(a.contactPerson ?? '').toLowerCase().includes(q)) return false;
    return true;
  });

  const filteredCrews = allCrews.filter(c => {
    const q = crewSearch.toLowerCase();
    if (q && !c.name.toLowerCase().includes(q) && !(c.airlineCrewId ?? '').toLowerCase().includes(q) && !(c.phone ?? '').includes(q) && !(c.designation ?? '').toLowerCase().includes(q)) return false;
    if (crewDesignation && c.designation !== crewDesignation) return false;
    if (selectedCityId && c.cityId !== selectedCityId) return false;
    return true;
  });
  const crewTotalPages = Math.max(1, Math.ceil(filteredCrews.length / CREW_PAGE_SIZE));
  const pagedCrews = filteredCrews.slice((crewPage - 1) * CREW_PAGE_SIZE, crewPage * CREW_PAGE_SIZE);
  const allPageCrewsSelected = pagedCrews.length > 0 && pagedCrews.every(c => selectedCrewIds.has(c.id));
  const somePageCrewsSelected = pagedCrews.some(c => selectedCrewIds.has(c.id));
  const toggleCrewSelection = (crewId: string, checked: boolean) => setSelectedCrewIds(previous => {
    const next = new Set(previous);
    if (checked) next.add(crewId); else next.delete(crewId);
    return next;
  });
  const togglePageCrewSelection = (checked: boolean) => setSelectedCrewIds(previous => {
    const next = new Set(previous);
    pagedCrews.forEach(c => checked ? next.add(c.id) : next.delete(c.id));
    return next;
  });

  useEffect(() => {
    setSelectedCrewIds(new Set());
  }, [view, crewSearch, crewDesignation, crewPage]);
  useEffect(() => {
    if (crewPage > crewTotalPages) setCrewPage(crewTotalPages);
  }, [crewPage, crewTotalPages]);

  const filteredVehicles = allVehiclesView.filter(v => {
    const q = vehicleSearch.toLowerCase();
    if (q && !v.name.toLowerCase().includes(q) && !(v.license_plate ?? '').toLowerCase().includes(q) && !(v.make ?? '').toLowerCase().includes(q) && !(v.model ?? '').toLowerCase().includes(q)) return false;
    if (vehicleStatus && v.lifecycle_status !== vehicleStatus) return false;
    if (vehicleAirlineFilter && v.airlineName !== vehicleAirlineFilter) return false;
    if (selectedCityId && v.city_id !== selectedCityId) return false;
    return true;
  });

  // ── Styles ────────────────────────────────────────────────────────────────
  const badge = (color: string, bg: string): React.CSSProperties => ({ display: 'inline-block', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 500, color, background: bg });
  const tabBtn = (active: boolean): React.CSSProperties => ({ padding: '8px 18px', border: 'none', borderBottom: active ? '2px solid #dc2626' : '2px solid transparent', background: 'none', color: active ? '#dc2626' : 'var(--muted)', fontSize: 13, fontWeight: active ? 600 : 400, cursor: 'pointer' });
  const fmtDt = (s: string | null) => fmtDateTime(s, 'Asia/Karachi');

  // ── Loaders ───────────────────────────────────────────────────────────────

  const loadAirlines = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCityId) params.set('cityId', selectedCityId);
      const r = await api.get<Airline[]>(`/airlines?${params}`);
      setAirlines(r.data);
    }
    catch { toast('Could not load airlines', 'error'); }
    finally { setLoading(false); }
  }, [toast, selectedCityId]);

  useEffect(() => { void loadAirlines(); }, [loadAirlines]);

  useEffect(() => {
    if (view !== 'airlines') return;
    api.get<ClientOrganizationOption[]>('/airlines/client-organizations')
      .then(({ data }) => setClientOrganizations(data))
      .catch(() => toast('Could not load client organizations', 'error'));
  }, [toast, view]);

  const loadCrews = useCallback(async (airlineId: string) => {
    setCrewLoading(true);
    try { const r = await api.get<Crew[]>(`/airlines/${airlineId}/crews`); setCrews(r.data); }
    catch { toast('Could not load crews', 'error'); }
    finally { setCrewLoading(false); }
  }, [toast]);

  const loadVehicles = useCallback(async (airlineId: string) => {
    setVehiclesLoading(true);
    try {
      const [assignedRes, allRes] = await Promise.allSettled([
        api.get<VehicleRow[]>(`/airlines/${airlineId}/vehicles`),
        api.get<VehicleRow[]>('/vehicles'),
      ]);
      if (assignedRes.status === 'fulfilled') setAssignedVehicles(assignedRes.value.data);
      if (allRes.status === 'fulfilled') setAllVehicles(allRes.value.data);
    } catch {}
    finally { setVehiclesLoading(false); }
  }, []);

  const loadTrips = useCallback(async (airlineId: string) => {
    setTripsLoading(true);
    try { const r = await api.get<{ rows: Trip[] }>(`/airlines/trips/list?airlineId=${airlineId}&limit=50`); setTrips(r.data.rows); }
    catch {}
    finally { setTripsLoading(false); }
  }, []);

  const openDetail = (a: Airline) => { setSelected(a); setTab('crews'); void loadCrews(a.id); };

  useEffect(() => {
    if (!selected) return;
    if (tab === 'crews')    void loadCrews(selected.id);
    if (tab === 'vehicles') void loadVehicles(selected.id);
    if (tab === 'trips')    void loadTrips(selected.id);
  }, [tab, selected, loadCrews, loadVehicles, loadTrips]);

  // All Crews view loader
  const loadAllCrews = useCallback(async () => {
    setAllCrewsLoading(true);
    try {
      const airlineList = airlines.length ? airlines : (await api.get<Airline[]>('/airlines')).data;
      const results = await Promise.allSettled(airlineList.map(a => api.get<Crew[]>(`/airlines/${a.id}/crews`).then(r => r.data.map(c => ({ ...c, airlineName: a.name })))));
      const flat: Crew[] = [];
      results.forEach(r => { if (r.status === 'fulfilled') flat.push(...r.value); });
      setAllCrews(flat);
    } catch {}
    finally { setAllCrewsLoading(false); }
  }, [airlines]);

  // All Vehicles view loader
  const loadAllVehicles = useCallback(async () => {
    setAllVehiclesLoading(true);
    try {
      const airlineList = airlines.length ? airlines : (await api.get<Airline[]>('/airlines')).data;
      const results = await Promise.allSettled(airlineList.map(a => api.get<VehicleRow[]>(`/airlines/${a.id}/vehicles`).then(r => r.data.map(v => ({ ...v, airlineId: a.id, airlineName: a.name })))));
      const flat: (VehicleRow & { airlineName: string })[] = [];
      results.forEach(r => { if (r.status === 'fulfilled') flat.push(...r.value); });
      setAllVehiclesView(flat);
    } catch {}
    finally { setAllVehiclesLoading(false); }
  }, [airlines]);

  // Dashboard loader
  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    try {
      const [airlinesRes, tripsRes] = await Promise.allSettled([
        api.get<Airline[]>('/airlines'),
        api.get<{ rows: Trip[] }>('/airlines/trips/list?limit=10'),
      ]);
      const airlineList = airlinesRes.status === 'fulfilled' ? airlinesRes.value.data : [];
      const totalCrew = airlineList.reduce((s, a) => s + a.crewCount, 0);
      const totalVehicles = airlineList.reduce((s, a) => s + a.vehicleCount, 0);
      const tripRows = tripsRes.status === 'fulfilled' ? tripsRes.value.data.rows : [];
      const activeTrips = tripRows.filter(t => t.t_status === 'in_progress').length;
      setStats({ airlines: airlineList.length, crews: totalCrew, vehicles: totalVehicles, activeTrips });
      setRecentTrips(tripRows);
    } catch {}
    finally { setDashLoading(false); }
  }, []);

  const loadGroupedTrips = useCallback(async (opts?: { search?: string; stop?: string; status?: string; dateRange?: DateRange }) => {
    setTripsListLoading(true);
    try {
      const search    = opts?.search    ?? tripSearch;
      const stop      = opts?.stop      ?? tripStop;
      const status    = opts?.status    ?? tripStatus;
      const dateRange = opts?.dateRange !== undefined ? opts.dateRange : tripDateRange;
      const params = new URLSearchParams();
      if (search)            params.set('crewName', search);
      if (stop)              params.set('stop', stop);
      if (status)            params.set('status', status);
      if (dateRange?.from)   params.set('from', dateRange.from.toISOString());
      if (dateRange?.to)     params.set('to', new Date(dateRange.to!.setHours(23, 59, 59)).toISOString());
      params.set('limit', '100');
      const r = await api.get<{ rows: GroupedTrip[] }>(`/airlines/trips/grouped?${params}`);
      setGroupedTrips(r.data.rows ?? []);
    } catch { toast('Could not load trips', 'error'); }
    finally { setTripsListLoading(false); }
  }, [tripSearch, tripStop, tripStatus, tripDateRange, toast]);

  // auto-search on text filter change (debounced)
  useEffect(() => {
    if (view !== 'trips') return;
    const t = setTimeout(() => void loadGroupedTrips(), 400);
    return () => clearTimeout(t);
  }, [tripSearch, tripStop]);

  // auto-search on select/date change (immediate)
  useEffect(() => {
    if (view !== 'trips') return;
    void loadGroupedTrips();
  }, [tripStatus, tripDateRange]);

  const openTripDetail = useCallback(async (groupId: string, crewTripId?: string) => {
    tripDetailRequest.current?.abort();
    const request = new AbortController();
    tripDetailRequest.current = request;
    setTripDetailLoading(true);
    try {
      const r = await api.get<TripDetailData>(`/airlines/trips/grouped/${groupId}/detail`, {
        params: { crewTripId }, signal: request.signal,
      });
      if (!request.signal.aborted) setTripDetail(r.data);
    } catch {
      if (!request.signal.aborted) toast('Could not load trip detail', 'error');
    } finally {
      if (!request.signal.aborted) setTripDetailLoading(false);
    }
  }, [toast]);

  const closeTripDetail = () => {
    tripDetailRequest.current?.abort();
    setTripDetailLoading(false);
    setTripDetail(null);
  };

  const selectedCrewTrip = tripDetail?.trips.find(trip => trip.id === tripDetail.selectedTripId);
  const activeCrewTripId = selectedCrewTrip?.status === 'in_progress' ? selectedCrewTrip.id : undefined;
  const activeTripGroupId = activeCrewTripId ? tripDetail?.groupId : undefined;
  useEffect(() => {
    if (!activeCrewTripId || !activeTripGroupId || tripDetailLoading) return;
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refreshEta = async () => {
      try {
        const { data } = await api.get<{ eta: TripDetailData['eta']; status: string }>(`/airlines/trips/${activeCrewTripId}/eta`, { signal: request.signal });
        if (request.signal.aborted) return;
        if (data.status !== 'in_progress') {
          void openTripDetail(activeTripGroupId, activeCrewTripId);
          return;
        }
        setTripDetail(current => current?.selectedTripId === activeCrewTripId ? { ...current, eta: data.eta } : current);
      } catch {
        if (request.signal.aborted) return;
        setTripDetail(current => current?.selectedTripId === activeCrewTripId ? { ...current, eta: null } : current);
      }
      timer = setTimeout(refreshEta, 30_000);
    };
    timer = setTimeout(refreshEta, 30_000);
    return () => { request.abort(); clearTimeout(timer); };
  }, [activeCrewTripId, activeTripGroupId, openTripDetail, tripDetailLoading]);

  const deleteTrip = async (tripIds: string[]) => {
    if (!window.confirm(`Delete this trip (${tripIds.length} crew record${tripIds.length > 1 ? 's' : ''})?`)) return;
    try {
      await api.delete('/airlines/trips/bulk', { data: { tripIds } });
      toast('Trip deleted');
      void loadGroupedTrips();
    } catch { toast('Could not delete trip', 'error'); }
  };

  const loadAirports = useCallback(async () => {
    setAirportsLoading(true);
    try { const r = await api.get<AirlineAirport[]>('/airlines/settings/airports'); setAirports(r.data); }
    catch { toast('Could not load airports', 'error'); }
    finally { setAirportsLoading(false); }
  }, [toast]);

  useEffect(() => {
    if (view === 'dashboard') void loadDashboard();
    if (view === 'crews')     void loadAllCrews();
    if (view === 'vehicles')  void loadAllVehicles();
    if (view === 'airlines')  { setSelected(null); }
    if (view === 'trips')     void loadGroupedTrips();
    if (view === 'settings')  void loadAirports();
  }, [view]);

  // ── Airline CRUD ──────────────────────────────────────────────────────────

  const openAirlineAdd = () => { setEditingAirline(null); setAirlineForm(blankAirline()); setAirlineError(''); setAirlineModal(true); };
  const openAirlineEdit = (a: Airline) => {
    setEditingAirline(a.id);
    setAirlineForm({ name: a.name, iataCode: a.iataCode ?? '', contactPerson: a.contactPerson ?? '', contactPhone: formatPakPhone(a.contactPhone ?? ''), cityId: a.cityId ?? '', organizationId: a.organizationId ?? '', logoData: a.logoData ?? '' });
    setAirlineError(''); setAirlineModal(true);
  };
  const saveAirline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!airlineForm.name.trim()) { setAirlineError('Airline name is required.'); return; }
    if (airlineForm.contactPhone && !isPakPhoneValid(airlineForm.contactPhone)) {
      setAirlineError('Phone must be 10 digits starting with 3 (e.g. 3001234567).'); return;
    }
    const phoneStored = storedPhone(airlineForm.contactPhone);
    if (phoneStored) {
      const dup = airlines.find(a => a.contactPhone === phoneStored && a.id !== editingAirline);
      if (dup) { setAirlineError(`Phone already used by "${dup.name}".`); return; }
    }
    setAirlineSaving(true); setAirlineError('');
    try {
      const payload = { name: airlineForm.name.trim(), organizationId: airlineForm.organizationId || null, iataCode: airlineForm.iataCode.trim() || null, contactPerson: airlineForm.contactPerson.trim() || null, contactPhone: phoneStored || null, cityId: airlineForm.cityId || null, logoData: airlineForm.logoData || null };
      if (editingAirline) { await api.put(`/airlines/${editingAirline}`, payload); toast('Airline updated'); }
      else { await api.post('/airlines', payload); toast('Airline added'); }
      setAirlineModal(false); await loadAirlines();
    } catch (err: any) { setAirlineError(err?.response?.data?.message ?? 'Could not save airline.'); }
    finally { setAirlineSaving(false); }
  };
  const deleteAirline = async (a: Airline) => {
    if (!window.confirm(`Delete "${a.name}"? All crews and trips will be deleted.`)) return;
    try { await api.delete(`/airlines/${a.id}`); toast('Airline deleted'); void loadAirlines(); if (selected?.id === a.id) setSelected(null); }
    catch { toast('Could not delete airline', 'error'); }
  };

  // ── Crew CRUD ─────────────────────────────────────────────────────────────

  const crewLat = crewForm.stopLat ? parseFloat(crewForm.stopLat) : null;
  const crewLng = crewForm.stopLng ? parseFloat(crewForm.stopLng) : null;
  const setCrewCoords = (lat: number, lng: number) => setCrewForm(f => ({ ...f, stopLat: lat.toFixed(6), stopLng: lng.toFixed(6) }));

  const openCrewAdd = (airlineId?: string) => { setEditingCrew(null); setCrewForm(blankCrew(airlineId ?? selected?.id ?? '')); setCrewError(''); setCrewViewOnly(false); setCrewModal(true); };
  const openCrewEdit = (c: Crew) => {
    setEditingCrew(c.id);
    setCrewForm({ airlineCrewId: c.airlineCrewId ?? '', name: c.name, designation: c.designation ?? '', stopName: c.stopName ?? '', stopLat: c.stopLat != null ? String(c.stopLat) : '', stopLng: c.stopLng != null ? String(c.stopLng) : '', nfcCardUid: c.nfcCardUid ?? '', phone: formatPakPhone(c.phone ?? ''), airlineId: c.airlineId, cityId: c.cityId ?? '', status: c.status ?? 'active' });
    setCrewError(''); setCrewViewOnly(false); setCrewModal(true);
  };
  const openCrewView = (c: Crew) => {
    setEditingCrew(c.id);
    setCrewForm({ airlineCrewId: c.airlineCrewId ?? '', name: c.name, designation: c.designation ?? '', stopName: c.stopName ?? '', stopLat: c.stopLat != null ? String(c.stopLat) : '', stopLng: c.stopLng != null ? String(c.stopLng) : '', nfcCardUid: c.nfcCardUid ?? '', phone: formatPakPhone(c.phone ?? ''), airlineId: c.airlineId, cityId: c.cityId ?? '', status: c.status ?? 'active' });
    setCrewError(''); setCrewViewOnly(true); setCrewModal(true);
  };
  const saveCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (crewViewOnly) return;
    if (!crewForm.name.trim()) { setCrewError('Crew name is required.'); return; }
    if (!crewForm.airlineCrewId.trim()) { setCrewError('Airline Crew ID is required.'); return; }
    const targetAirlineId = crewForm.airlineId || selected?.id;
    if (!targetAirlineId) { setCrewError('Please select an airline.'); return; }
    if (crewForm.phone && !isPakPhoneValid(crewForm.phone)) {
      setCrewError('Phone must be 10 digits starting with 3 (e.g. 3001234567).'); return;
    }
    const phoneStored = storedPhone(crewForm.phone);
    if (phoneStored) {
      const dup = allCrews.find(c => c.phone === phoneStored && c.id !== editingCrew);
      if (dup) { setCrewError(`Phone already used by crew member "${dup.name}".`); return; }
    }
    setCrewSaving(true); setCrewError('');
    try {
      const payload = { airlineCrewId: crewForm.airlineCrewId.trim(), name: crewForm.name.trim(), designation: crewForm.designation.trim() || null, stopName: crewForm.stopName.trim() || null, stopLat: crewForm.stopLat ? parseFloat(crewForm.stopLat) : null, stopLng: crewForm.stopLng ? parseFloat(crewForm.stopLng) : null, nfcCardUid: crewForm.nfcCardUid.trim() || null, phone: phoneStored || null, cityId: crewForm.cityId || null };
      if (editingCrew) { await api.put(`/airlines/${targetAirlineId}/crews/${editingCrew}`, payload); toast('Crew member updated'); }
      else { await api.post(`/airlines/${targetAirlineId}/crews`, payload); toast('Crew member added'); }
      setCrewModal(false);
      if (selected) void loadCrews(selected.id);
      if (view === 'crews') void loadAllCrews();
    } catch (err: any) { setCrewError(err?.response?.data?.message ?? 'Could not save crew member.'); }
    finally { setCrewSaving(false); }
  };
  const deleteCrew = async (c: Crew) => {
    try {
      await api.delete(`/airlines/${c.airlineId}/crews/${c.id}`); toast('Crew member deleted');
      setDeleteConfirmCrew(null); setDeleteConfirmText('');
      if (selected) void loadCrews(selected.id);
      if (view === 'crews') void loadAllCrews();
    } catch { toast('Could not delete crew member', 'error'); }
  };
  const deleteSelectedCrews = async () => {
    if (!can('delete') || bulkDeleteBusy || bulkDeleteText !== 'DELETE') return;
    const targets = pagedCrews.filter(c => selectedCrewIds.has(c.id));
    if (!targets.length) return;
    setBulkDeleteBusy(true);
    const results = await Promise.allSettled(
      targets.map(c => api.delete(`/airlines/${c.airlineId}/crews/${c.id}`)),
    );
    const deletedIds = new Set<string>();
    const failedIds = new Set<string>();
    results.forEach((result, index) => {
      (result.status === 'fulfilled' ? deletedIds : failedIds).add(targets[index].id);
    });
    setSelectedCrewIds(failedIds);
    setBulkDeleteConfirm(false);
    setBulkDeleteText('');
    if (deletedIds.size) toast(`${deletedIds.size} crew member${deletedIds.size === 1 ? '' : 's'} deleted`);
    if (failedIds.size) toast(`${failedIds.size} crew member${failedIds.size === 1 ? '' : 's'} could not be deleted`, 'error');
    await loadAllCrews();
    setBulkDeleteBusy(false);
  };
  const toggleCrewStatus = async (c: Crew) => {
    const newStatus = c.status === 'active' ? 'inactive' : 'active';
    try {
      await api.put(`/airlines/${c.airlineId}/crews/${c.id}`, { status: newStatus });
      toast(`Crew member marked ${newStatus}`);
      if (selected) void loadCrews(selected.id);
      if (view === 'crews') void loadAllCrews();
    } catch { toast('Could not update status', 'error'); }
  };

  // ── Vehicle Assignment ────────────────────────────────────────────────────

  const assignVehicle = async () => {
    if (!assigningVehicle || !selected) return;
    try { await api.post(`/airlines/${selected.id}/vehicles`, { vehicleId: assigningVehicle }); toast('Vehicle assigned'); setAssigningVehicle(''); void loadVehicles(selected.id); }
    catch { toast('Could not assign vehicle', 'error'); }
  };
  const unassignVehicle = async (vehicleId: string, airlineId?: string) => {
    const aid = airlineId ?? selected?.id;
    if (!aid) return;
    if (!window.confirm('Remove this vehicle from the airline?')) return;
    try { await api.delete(`/airlines/${aid}/vehicles/${vehicleId}`); toast('Vehicle unassigned'); void loadVehicles(aid); if (view === 'vehicles') void loadAllVehicles(); }
    catch { toast('Could not unassign vehicle', 'error'); }
  };

  // ── Airport CRUD ──────────────────────────────────────────────────────────

  const airportLat = airportForm.lat ? parseFloat(airportForm.lat) : null;
  const airportLng = airportForm.lng ? parseFloat(airportForm.lng) : null;
  const setAirportCoords = (lat: number, lng: number) => setAirportForm(f => ({ ...f, lat: lat.toFixed(6), lng: lng.toFixed(6) }));

  const openAirportAdd = () => { setEditingAirport(null); setAirportForm({ name: '', iataCode: '', cityId: '', lat: '', lng: '' }); setAirportError(''); setAirportModal(true); };
  const openAirportEdit = (a: AirlineAirport) => {
    setEditingAirport(a.id);
    setAirportForm({ name: a.name, iataCode: a.iataCode ?? '', cityId: a.cityId ?? '', lat: String(a.lat), lng: String(a.lng) });
    setAirportError(''); setAirportModal(true);
  };
  const saveAirport = async () => {
    if (!airportForm.name.trim()) { setAirportError('Airport name is required.'); return; }
    if (!airportForm.lat || !airportForm.lng) { setAirportError('Please set coordinates on the map.'); return; }
    setAirportSaving(true); setAirportError('');
    try {
      const payload = { name: airportForm.name.trim(), iataCode: airportForm.iataCode.trim() || null, cityId: airportForm.cityId || null, lat: parseFloat(airportForm.lat), lng: parseFloat(airportForm.lng) };
      if (editingAirport) { await api.put(`/airlines/settings/airports/${editingAirport}`, payload); toast('Airport updated'); }
      else { await api.post('/airlines/settings/airports', payload); toast('Airport added'); }
      setAirportModal(false); void loadAirports();
    } catch (err: any) { setAirportError(err?.response?.data?.message ?? 'Could not save airport.'); }
    finally { setAirportSaving(false); }
  };
  const deleteAirport = async (a: AirlineAirport) => {
    if (!window.confirm(`Delete "${a.name}"?`)) return;
    try { await api.delete(`/airlines/settings/airports/${a.id}`); toast('Airport deleted'); void loadAirports(); }
    catch { toast('Could not delete airport', 'error'); }
  };

  const savePin = async () => {
    if (!pinModal) return;
    if (!/^\d{4}$/.test(pinValue)) { setPinError('PIN exactly 4 digits hona chahiye'); return; }
    setPinSaving(true); setPinError('');
    try {
      await api.patch(`/airlines/${pinModal.airlineId}/vehicles/${pinModal.vehicleId}/pin`, { pin: pinValue });
      toast('PIN set successfully');
      setPinModal(null); setPinValue('');
      void loadVehicles(pinModal.airlineId);
      void loadAllVehicles();
    } catch (e: any) {
      setPinError(e?.response?.data?.message ?? 'Could not set PIN');
    } finally { setPinSaving(false); }
  };

  const forceLogoutVehicle = async (airlineId: string, vehicleId: string, label: string) => {
    if (!confirm(`Force logout the driver signed in to "${label}"?`)) return;
    try {
      await api.post(`/airlines/${airlineId}/vehicles/${vehicleId}/logout`);
      toast('Driver session ended');
      void loadVehicles(airlineId);
      void loadAllVehicles();
    } catch (e: any) {
      toast(e?.response?.data?.message ?? 'Could not end driver session', 'error');
    }
  };

  // ── Import / Export ───────────────────────────────────────────────────────

  const exportAirlines = () => {
    const rows = [['ID', 'Name', 'IATA Code', 'Contact Person', 'Contact Phone', 'Crew Count', 'Vehicle Count', 'Created At']];
    airlines.forEach(a => rows.push([a.id, a.name, a.iataCode ?? '', a.contactPerson ?? '', a.contactPhone ?? '', String(a.crewCount), String(a.vehicleCount), fmtDateTime(a.createdAt, 'Asia/Karachi')]));
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'airlines.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const exportCrews = () => {
    const rows = [['Crew ID', 'Name', 'Designation', 'Airline ID', 'Airline', 'City', 'Stop Name', 'Coordinates', 'NFC Card UID', 'Phone', 'Status', 'Record UUID', 'Created At']];
    allCrews.forEach(c => {
      const cityName = cities.find(ct => ct.id === c.cityId)?.name ?? '';
      const airlineDisplayId = airlines.find(airline => airline.id === c.airlineId)?.displayId ?? '';
      const coords = c.stopLat != null && c.stopLng != null ? `${c.stopLat}, ${c.stopLng}` : '';
      rows.push([c.airlineCrewId ?? '', c.name, c.designation ?? '', String(airlineDisplayId), c.airlineName ?? '', cityName, c.stopName ?? '', coords, c.nfcCardUid ?? '', c.phone ?? '', c.status ?? 'active', c.id, fmtDateTime(c.createdAt, 'Asia/Karachi')]);
    });
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'crews.csv'; a.click(); URL.revokeObjectURL(url);
  };

  // ── Import modals state ───────────────────────────────────────────────────
  const [importModal, setImportModal] = useState<'airlines' | 'crews' | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [crewImportPreview, setCrewImportPreview] = useState<CrewImportPreviewRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const importFileRef = useRef<HTMLInputElement>(null);

  const downloadCsv = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  };

  const downloadSampleAirlines = () => downloadCsv(
    `"Name","IATA Code","Contact Person","Contact Phone"\n"PIA Ground Transport","PK","Ali Khan","+92 300 0000000"\n"Emirates Crew Logistics","EK","Sara Ahmed","+971 50 0000000"`,
    'sample_airlines.csv',
  );

  const downloadSampleCrews = () => {
    const a0 = airlines[0];
    const cityName = cities[0]?.name ?? 'Lahore';
    const content = [
      `"Crew ID","Name","Designation","Airline ID","City","Stop Name","Coordinates","NFC Card UID","Phone","Status"`,
      `"C0001","Ahmed Raza","Cabin Crew","${a0?.displayId ?? 1}","${cityName}","Allama Iqbal Airport","31.52190, 74.40361","04:AB:12:CD","3001234567","active"`,
      `"C0002","Sara Malik","Captain","${a0?.displayId ?? 1}","${cityName}","Terminal 2","31.52500, 74.40900","","3211234567","active"`,
    ].join('\n');
    downloadCsv(content, 'sample_crews.csv');
  };

  const previewCrewImport = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const rows = parseCsvDocument(await importFile.text());
      if (rows.length < 2) { toast('CSV file is empty or has no data rows', 'error'); return; }
      const header = rows[0].map(value => value.toLowerCase());
      const crewIdIdx = header.indexOf('crew id');
      const nameIdx = header.indexOf('name');
      const airlineIdIdx = header.indexOf('airline id') >= 0 ? header.indexOf('airline id') : header.indexOf('client id');
      if (crewIdIdx < 0 || nameIdx < 0 || airlineIdIdx < 0) {
        toast('CSV must include "Crew ID", "Name", and "Airline ID" columns', 'error');
        return;
      }
      const at = (columns: string[], index: number) => index >= 0 ? (columns[index] ?? '').trim() : '';
      const indexOf = (name: string) => header.indexOf(name);
      const preview: CrewImportPreviewRow[] = rows.slice(1).map((columns, rowIndex) => {
        const issues: string[] = [];
        const airlineCrewId = at(columns, crewIdIdx).trim();
        const name = at(columns, nameIdx);
        const airline = airlines.find(item => item.displayId === Number(at(columns, airlineIdIdx)));
        if (!airlineCrewId) issues.push('Crew ID is required');
        if (!name) issues.push('Name is required');
        if (!airline) issues.push('Airline ID does not match an airline');

        let stopLat: number | null = null;
        let stopLng: number | null = null;
        const coordIdx = indexOf('coordinates');
        const latIdx = indexOf('latitude');
        const lngIdx = indexOf('longitude');
        const coords = at(columns, coordIdx);
        if (coords) {
          const parts = coords.split(',');
          stopLat = Number(parts[0]);
          stopLng = Number(parts[1]);
        } else {
          const rawLat = at(columns, latIdx);
          const rawLng = at(columns, lngIdx);
          if (rawLat || rawLng) {
            stopLat = rawLat ? Number(rawLat) : null;
            stopLng = rawLng ? Number(rawLng) : null;
          }
        }
        if ((stopLat === null) !== (stopLng === null)) issues.push('Latitude and longitude must be provided together');
        if (stopLat !== null && stopLng !== null) {
          if (!Number.isFinite(stopLat) || !Number.isFinite(stopLng) || Math.abs(stopLat) > 90 || Math.abs(stopLng) > 180) issues.push('Coordinates are invalid');
          else if (stopLat === 0 && stopLng === 0) issues.push('(0, 0) is not a valid crew location');
        }

        const cityName = at(columns, indexOf('city'));
        const city = cityName ? cities.find(item => item.name.toLowerCase() === cityName.toLowerCase()) : null;
        if (cityName && !city) issues.push(`City "${cityName}" was not found`);
        const phoneText = at(columns, indexOf('phone'));
        const phoneDigits = phoneText ? formatPakPhone(phoneText) : '';
        const phone = phoneText && isPakPhoneValid(phoneDigits) ? storedPhone(phoneDigits) : null;
        if (phoneText && !phone) issues.push('Phone number is invalid');
        const existing = airline && airlineCrewId
          ? allCrews.find(item => item.airlineId === airline.id && item.airlineCrewId === airlineCrewId)
          : undefined;

        return {
          sourceRow: rowIndex + 2,
          airlineId: airline?.id ?? '',
          airlineName: airline?.name ?? 'Unknown airline',
          airlineCrewId,
          name,
          designation: at(columns, indexOf('designation')) || null,
          cityId: city?.id ?? null,
          stopName: at(columns, indexOf('stop name')) || null,
          stopLat, stopLng,
          nfcCardUid: at(columns, indexOf('nfc card uid')) || null,
          phone,
          status: (at(columns, indexOf('status')) || 'active').toLowerCase(),
          existingCrewRecordId: existing?.id,
          issues,
        };
      });

      const crewIdRows = new Map<string, CrewImportPreviewRow[]>();
      for (const row of preview) {
        if (!row.airlineId || !row.airlineCrewId) continue;
        const key = `${row.airlineId}\u0000${row.airlineCrewId}`;
        crewIdRows.set(key, [...(crewIdRows.get(key) ?? []), row]);
      }
      for (const duplicates of crewIdRows.values()) {
        if (duplicates.length > 1) duplicates.forEach(row => row.issues.push('Crew ID is repeated in this file for the same airline'));
      }

      const phoneRows = new Map<string, CrewImportPreviewRow[]>();
      for (const row of preview) {
        if (!row.phone) continue;
        const existing = allCrews.find(item => item.phone === row.phone && item.id !== row.existingCrewRecordId);
        if (existing) row.issues.push(`Phone is already used by ${existing.name}`);
        phoneRows.set(row.phone, [...(phoneRows.get(row.phone) ?? []), row]);
      }
      for (const duplicates of phoneRows.values()) {
        if (duplicates.length > 1) duplicates.forEach(row => row.issues.push('Phone is repeated in this file'));
      }
      for (const row of preview) {
        if (row.status !== 'active' && row.status !== 'inactive') row.issues.push('Status must be active or inactive');
      }
      setCrewImportPreview(preview);
    } catch {
      toast('Could not read this CSV file', 'error');
    } finally {
      setImporting(false);
    }
  };

  const commitCrewImport = async () => {
    if (!crewImportPreview) return;
    setImporting(true);
    let created = 0;
    let updated = 0;
    let failed = 0;
    for (const row of crewImportPreview) {
      if (row.issues.length) continue;
      const payload = {
        airlineCrewId: row.airlineCrewId,
        name: row.name,
        designation: row.designation,
        cityId: row.cityId,
        stopName: row.stopName,
        stopLat: row.stopLat,
        stopLng: row.stopLng,
        nfcCardUid: row.nfcCardUid,
        phone: row.phone,
        status: row.status,
      };
      try {
        if (row.existingCrewRecordId) {
          await api.put(`/airlines/${row.airlineId}/crews/${row.existingCrewRecordId}`, payload);
          updated++;
        } else {
          await api.post(`/airlines/${row.airlineId}/crews`, payload);
          created++;
        }
      } catch { failed++; }
    }
    const skipped = crewImportPreview.filter(row => row.issues.length).length;
    toast(`Imported ${created} new, updated ${updated}, skipped ${skipped + failed}`, skipped || failed ? 'error' : 'success');
    setImporting(false);
    setImportModal(null); setImportFile(null); setCrewImportPreview(null);
    if (importFileRef.current) importFileRef.current.value = '';
    void loadAllCrews();
    if (selected) void loadCrews(selected.id);
  };

  const handleImportFile = async () => {
    if (!importFile || !importModal) return;
    if (importModal === 'crews') { await previewCrewImport(); return; }
    setImporting(true);
    const rows = parseCsvDocument(await importFile.text());
    if (rows.length < 2) { toast('CSV file is empty or has no data rows', 'error'); setImporting(false); return; }
    toast('Airline CSV import is not available yet', 'error');
    setImporting(false);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  const infoRow = (label: string, value: string, color?: string) => (
    <div key={label} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
      <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 120, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 500, color: color ?? 'var(--text)' }}>{value || '—'}</span>
    </div>
  );

  const crewModal$ = (
    <Modal
      open={crewModal}
      title={crewViewOnly ? 'Crew Member Details' : (editingCrew ? 'Edit Crew Member' : 'Add Crew Member')}
      onClose={() => setCrewModal(false)}
      width={940}
      height='min(860px, 95vh)'
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, flex: 1, minHeight: 0 }}>
          {/* Left: view info OR edit fields */}
          <div style={{ overflowY: 'auto', paddingRight: 4 }}>
            {crewViewOnly ? (
              <>
                {/* Profile header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20, paddingBottom: 16, borderBottom: `1px solid ${dark ? '#222' : '#f0f0f0'}` }}>
                  <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 18, fontWeight: 700, flexShrink: 0 }}>
                    {crewForm.name ? crewForm.name[0].toUpperCase() : '?'}
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>{crewForm.name || '—'}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{crewForm.designation || 'No designation'}</div>
                  </div>
                  <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: crewForm.status === 'active' ? '#d1fae5' : '#fee2e2', color: crewForm.status === 'active' ? '#059669' : '#dc2626' }}>
                    {crewForm.status.toUpperCase()}
                  </span>
                </div>
                {infoRow('Airline', airlines.find(a => a.id === crewForm.airlineId)?.name ?? '')}
                {infoRow('Crew ID', crewForm.airlineCrewId, crewForm.airlineCrewId ? undefined : '#dc2626')}
                {infoRow('Phone', crewForm.phone ? `+92 ${crewForm.phone}` : '')}
                {infoRow('City', cities.find(c => c.id === crewForm.cityId)?.name ?? '')}
                <div style={{ borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, margin: '14px 0', paddingTop: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 10 }}>Drop-off Location</div>
                  {infoRow('Stop Name', crewForm.stopName)}
                  {infoRow('Coordinates', crewLat && crewLng ? `${Number(crewLat).toFixed(5)}, ${Number(crewLng).toFixed(5)}` : '')}
                </div>
                <div style={{ borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, margin: '14px 0', paddingTop: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 10 }}>NFC Card</div>
                  {infoRow('NFC Card UID', crewForm.nfcCardUid)}
                </div>
              </>
            ) : (
              <>
                <FormField label="Airline *">
                  <select style={selectStyle} value={crewForm.airlineId} onChange={e => setCrewForm(f => ({ ...f, airlineId: e.target.value }))} disabled={!!editingCrew && view !== 'crews'}>
                    <option value="">Select airline</option>
                    {airlines.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </FormField>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <FormField label="Crew ID *">
                    <input style={inputStyle} value={crewForm.airlineCrewId} onChange={e => setCrewForm(f => ({ ...f, airlineCrewId: e.target.value }))} placeholder="Airline-issued Crew ID" maxLength={100} autoCapitalize="none" />
                  </FormField>
                  <FormField label="Full Name *">
                    <input style={inputStyle} value={crewForm.name} onChange={e => setCrewForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Ali Ahmed" autoFocus />
                  </FormField>
                  <FormField label="Designation">
                    <select style={selectStyle} value={crewForm.designation} onChange={e => setCrewForm(f => ({ ...f, designation: e.target.value }))}>
                      <option value="">Select designation</option>
                      {DESIGNATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </FormField>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <FormField label="Phone">
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--text)', pointerEvents: 'none', userSelect: 'none' }}>+92</span>
                      <input style={{ ...inputStyle, paddingLeft: 40 }} value={crewForm.phone} onChange={e => setCrewForm(f => ({ ...f, phone: formatPakPhone(e.target.value) }))} placeholder="3001234567" maxLength={10} inputMode="numeric" />
                    </div>
                  </FormField>
                  <FormField label="City">
                    <select style={selectStyle} value={crewForm.cityId} onChange={e => setCrewForm(f => ({ ...f, cityId: e.target.value }))}>
                      <option value="">— Select City —</option>
                      {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </FormField>
                </div>
                <div style={{ borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, margin: '16px 0', paddingTop: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 12 }}>Drop-off Location</div>
                  <FormField label="Stop Name">
                    <input style={inputStyle} value={crewForm.stopName} onChange={e => setCrewForm(f => ({ ...f, stopName: e.target.value }))} placeholder="e.g. DHA Phase 5" />
                  </FormField>
                  <FormField label="Coordinates">
                    <input style={inputStyle}
                      value={crewLat && crewLng ? `${crewForm.stopLat}, ${crewForm.stopLng}` : ''}
                      onChange={e => {
                        const val = e.target.value;
                        const match = val.match(/(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)/);
                        if (match) setCrewCoords(parseFloat(match[1]), parseFloat(match[2]));
                        else if (!val.trim()) setCrewForm(f => ({ ...f, stopLat: '', stopLng: '' }));
                      }}
                      placeholder="e.g. 31.521993, 74.356665"
                    />
                  </FormField>
                </div>
                <div style={{ borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, margin: '16px 0', paddingTop: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 12 }}>NFC Card</div>
                  <FormField label="NFC Card UID">
                    <input style={inputStyle} value={crewForm.nfcCardUid} onChange={e => setCrewForm(f => ({ ...f, nfcCardUid: e.target.value }))} placeholder="e.g. 04A32FB1095C80" />
                  </FormField>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: -8 }}>Enter manually, or scan from the tablet app and copy the UID here.</div>
                </div>
                {crewError && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 12 }}>{crewError}</div>}
              </>
            )}
          </div>
          {/* Right: map */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 }}>Stop Location on Map</div>
            {!crewViewOnly && <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>Map pe click karein ya pin drag karein:</div>}
            <div style={{ flex: 1, minHeight: 500 }}>
              <CrewMiniMap lat={crewLat} lng={crewLng} onChange={crewViewOnly ? () => {} : setCrewCoords}
                defaultCenter={(() => { const ap = crewForm.cityId ? airports.find(a => a.cityId === crewForm.cityId) : null; return ap ? [ap.lat, ap.lng] : undefined; })()} />
            </div>
          </div>
        </div>
        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, flexShrink: 0 }}>
          <button type="button" onClick={() => setCrewModal(false)} style={{ padding: '7px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>Close</button>
          {crewViewOnly
            ? <button type="button" onClick={() => setCrewViewOnly(false)} style={{ padding: '7px 20px', minWidth: 120, background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><IconPencil size={13} />Edit</button>
            : <button type="button" onClick={() => void saveCrew({ preventDefault: () => {} } as React.FormEvent)} disabled={crewSaving} style={{ padding: '7px 20px', minWidth: 120, background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: crewSaving ? 'not-allowed' : 'pointer', opacity: crewSaving ? 0.7 : 1 }}>{crewSaving ? 'Saving…' : (editingCrew ? 'Save Changes' : 'Add Crew')}</button>
          }
        </div>
      </div>
    </Modal>
  );

  const deleteConfirmModal$ = deleteConfirmCrew && (
    <Modal open={!!deleteConfirmCrew} title="Confirm Delete" onClose={() => { setDeleteConfirmCrew(null); setDeleteConfirmText(''); }} width={420}>
      <p style={{ fontSize: 13, color: 'var(--text)', marginBottom: 16 }}>
        This will permanently delete <strong>{deleteConfirmCrew.name}</strong>. Type <strong>DELETE</strong> to confirm.
      </p>
      <input
        style={{ ...inputStyle, marginBottom: 16 }}
        value={deleteConfirmText}
        onChange={e => setDeleteConfirmText(e.target.value)}
        placeholder="Type DELETE"
        autoFocus
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" onClick={() => { setDeleteConfirmCrew(null); setDeleteConfirmText(''); }} style={{ padding: '7px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
        <button type="button" disabled={deleteConfirmText !== 'DELETE'} onClick={() => deleteCrew(deleteConfirmCrew)} style={{ padding: '7px 16px', background: deleteConfirmText === 'DELETE' ? '#dc2626' : (dark ? '#333' : '#e8e8e8'), color: deleteConfirmText === 'DELETE' ? '#fff' : 'var(--muted)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: deleteConfirmText === 'DELETE' ? 'pointer' : 'not-allowed' }}>Delete</button>
      </div>
    </Modal>
  );

  const bulkDeleteConfirmModal$ = bulkDeleteConfirm && (
    <Modal open={bulkDeleteConfirm} title="Delete selected crew" onClose={() => { if (!bulkDeleteBusy) { setBulkDeleteConfirm(false); setBulkDeleteText(''); } }} width={460}>
      <p style={{ fontSize: 13, color: 'var(--text)', marginBottom: 10 }}>
        This permanently deletes <strong>{pagedCrews.filter(c => selectedCrewIds.has(c.id)).length} selected crew members</strong>. Type <strong>DELETE</strong> to confirm.
      </p>
      <div style={{ maxHeight: 112, overflowY: 'auto', marginBottom: 14, padding: '8px 10px', borderRadius: 8, background: dark ? '#191919' : '#f8f8f8', color: 'var(--muted)', fontSize: 12, lineHeight: 1.7 }}>
        {pagedCrews.filter(c => selectedCrewIds.has(c.id)).slice(0, 6).map(c => <div key={c.id}>{c.airlineCrewId || 'No Crew ID'} · {c.name} · {c.airlineName}</div>)}
        {selectedCrewIds.size > 6 && <div>and {selectedCrewIds.size - 6} more…</div>}
      </div>
      <input style={{ ...inputStyle, marginBottom: 16 }} value={bulkDeleteText} onChange={e => setBulkDeleteText(e.target.value)} placeholder="Type DELETE" autoFocus disabled={bulkDeleteBusy} />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" disabled={bulkDeleteBusy} onClick={() => { setBulkDeleteConfirm(false); setBulkDeleteText(''); }} style={{ padding: '7px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: bulkDeleteBusy ? 'not-allowed' : 'pointer' }}>Cancel</button>
        <button type="button" disabled={bulkDeleteText !== 'DELETE' || bulkDeleteBusy || selectedCrewIds.size === 0} onClick={() => void deleteSelectedCrews()} style={{ padding: '7px 16px', background: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? '#dc2626' : (dark ? '#333' : '#e8e8e8'), color: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? '#fff' : 'var(--muted)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: bulkDeleteText === 'DELETE' && !bulkDeleteBusy ? 'pointer' : 'not-allowed' }}>{bulkDeleteBusy ? 'Deleting…' : 'Delete selected'}</button>
      </div>
    </Modal>
  );

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Main content */}
      <div style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>

        {/* ── DASHBOARD ──────────────────────────────────────────────────── */}
        {view === 'dashboard' && (
          <div>
            <PageHeader title="Airlines Dashboard" subtitle="Overview of the crew transport module" />
            <div style={{ padding: '0 24px 24px' }}>
              {dashLoading ? <Spinner style={{ height: 200 }} /> : (
                <>
                  {/* Stat cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 28 }}>
                    {[
                      { label: 'Airlines',     value: stats.airlines,    color: '#dc2626', icon: IconPlane },
                      { label: 'Total Crew',   value: stats.crews,       color: '#059669', icon: IconUsers },
                      { label: 'Vehicles',     value: stats.vehicles,    color: '#7c3aed', icon: IconCar },
                      { label: 'Active Trips', value: stats.activeTrips, color: '#f59e0b', icon: IconPlane },
                    ].map(({ label, value, color, icon: Icon }) => (
                      <div key={label} style={{ background: 'var(--card)', borderRadius: 12, padding: '18px 20px', border: `1px solid ${dark ? '#222' : '#f0f0f0'}`, display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 42, height: 42, borderRadius: 10, background: `${color}18`, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                          <Icon size={20} color={color} />
                        </div>
                        <div>
                          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)', lineHeight: 1.1 }}>{value}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{label}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Recent trips */}
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 } as React.CSSProperties}>
                    Recent Trips
                  </div>
                  {recentTrips.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 14 }}>No trips recorded yet.</div>
                  ) : (
                    <TableCard>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            <th>Crew</th>
                            <th>Flight</th>
                            <th>Check-in</th>
                            <th>Check-out</th>
                            <th>KM</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentTrips.map(t => (
                            <tr key={t.t_id}>
                              <td><div style={{ fontWeight: 500 }}>{t.crew_name}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>{t.crew_airline_id || (t.crew_display_id ? `Legacy record ${t.crew_display_id}` : 'Crew ID missing')}</div></td>
                              <td>{t.t_flight_number || '—'}</td>
                              <td><div style={{ fontSize: 12 }}>{fmtDt(t.t_checkin_at)}</div></td>
                              <td><div style={{ fontSize: 12 }}>{fmtDt(t.t_checkout_at)}</div></td>
                              <td>{t.t_km_travelled ? <strong style={{ color: '#059669' }}>{Number(t.t_km_travelled).toFixed(1)} km</strong> : '—'}</td>
                              <td>{t.t_status === 'in_progress' ? 'In Progress' : 'Completed'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableCard>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ── AIRLINES VIEW ──────────────────────────────────────────────── */}
        {view === 'airlines' && !selected && (
          <div>
            <PageHeader title="Airline Clients" subtitle="Manage airline clients and their crew transport">
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={exportAirlines} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}>
                  <IconDownload size={14} /> Export
                </button>
                {can('add') && (
                  <button onClick={openAirlineAdd} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>
                    <IconPlus size={15} /> Add Airline
                  </button>
                )}
              </div>
            </PageHeader>
            <div style={{ padding: '0 24px 24px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 16, alignItems: 'center' }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <IconSearch size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input style={{ height: 34, padding: '0 10px 0 30px', border: '1px solid var(--input-border)', borderRadius: 6, fontSize: 12, color: 'var(--input-color)', background: 'var(--input-bg)', outline: 'none', width: 200 }} placeholder="Search name or IATA…" value={airlineSearch} onChange={e => setAirlineSearch(e.target.value)} />
                </div>
              </div>
              {loading ? <Spinner style={{ height: 300 }} /> : filteredAirlines.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)', fontSize: 14 }}>No airlines found.</div>
              ) : (
                <TableCard>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th>ID</th><th>Logo</th><th>Airline Name</th><th>IATA Code</th><th>Contact Person</th>
                        <th>Client Organization</th><th>Contact Phone</th><th>Crew</th><th>Vehicles</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAirlines.map(a => (
                        <tr key={a.id}>
                          <td><span style={{ color: 'var(--muted)', fontSize: 12 }}>{a.displayId}</span></td>
                          <td>{a.logoData ? <img src={a.logoData} alt="logo" style={{ height: 28, maxWidth: 60, objectFit: 'contain' }} /> : <span style={{ color: 'var(--muted)', fontSize: 11 }}>—</span>}</td>
                          <td><span style={{ fontWeight: 600 }}>{a.name}</span></td>
                          <td>{a.iataCode || '—'}</td>
                          <td>{a.contactPerson || '—'}</td>
                          <td>{clientOrganizations.find(org => org.id === a.organizationId)?.name || (a.organizationId ? `Org ${a.organizationId.slice(0, 8)}` : 'Not linked')}</td>
                          <td>{a.contactPhone || '—'}</td>
                          <td>{a.crewCount}</td>
                          <td>{a.vehicleCount}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                              {can('edit') && <button onClick={() => openAirlineEdit(a)} className="tbl-action"><IconPencil size={14} /></button>}
                              {can('delete') && <button onClick={() => deleteAirline(a)} className="tbl-action danger"><IconTrash size={14} /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableCard>
              )}
            </div>
            <Modal open={airlineModal} title={editingAirline ? 'Edit Airline' : 'Add Airline'} onClose={() => setAirlineModal(false)}>
              <form onSubmit={saveAirline}>
                <FormField label="Airline Name *"><input style={inputStyle} value={airlineForm.name} onChange={e => setAirlineForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. PIA Ground Transport" autoFocus /></FormField>
                <FormField label="IATA Code"><input style={inputStyle} value={airlineForm.iataCode} onChange={e => setAirlineForm(f => ({ ...f, iataCode: e.target.value.toUpperCase() }))} placeholder="e.g. PK" maxLength={10} /></FormField>
                <FormField label="Client organization">
                  <select style={selectStyle} value={airlineForm.organizationId} onChange={e => setAirlineForm(f => ({ ...f, organizationId: e.target.value }))}>
                    <option value="">— Not linked —</option>
                    {clientOrganizations.map(org => <option key={org.id} value={org.id} disabled={!org.isActive && org.id !== airlineForm.organizationId}>{org.name} · {org.type.toUpperCase()}{org.isActive ? '' : ' · Inactive'}</option>)}
                  </select>
                  <div style={{ marginTop: 5, color: 'var(--muted)', fontSize: 11 }}>Link the airline to its client organization to enable duty-sheet imports.</div>
                </FormField>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <FormField label="Contact Person"><input style={inputStyle} value={airlineForm.contactPerson} onChange={e => setAirlineForm(f => ({ ...f, contactPerson: e.target.value }))} placeholder="Name" /></FormField>
                  <FormField label="Contact Phone">
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--text)', pointerEvents: 'none', userSelect: 'none' }}>+92</span>
                      <input style={{ ...inputStyle, paddingLeft: 40 }} value={airlineForm.contactPhone} onChange={e => setAirlineForm(f => ({ ...f, contactPhone: formatPakPhone(e.target.value) }))} placeholder="3001234567" maxLength={10} inputMode="numeric" />
                    </div>
                  </FormField>
                </div>
                <FormField label="City">
                  <select style={selectStyle} value={airlineForm.cityId} onChange={e => setAirlineForm(f => ({ ...f, cityId: e.target.value }))}>
                    <option value="">— Select City —</option>
                    {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </FormField>
                <FormField label="Airline Logo">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {airlineForm.logoData && (
                      <img src={airlineForm.logoData} alt="logo preview" style={{ height: 44, maxWidth: 100, objectFit: 'contain', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 6, padding: 4 }} />
                    )}
                    <label style={{ cursor: 'pointer', fontSize: 13, color: '#dc2626', fontWeight: 500 }}>
                      {airlineForm.logoData ? 'Change logo' : 'Upload logo'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 150 * 1024) { alert('Logo must be under 150 KB'); return; }
                        const reader = new FileReader();
                        reader.onload = ev => setAirlineForm(f => ({ ...f, logoData: (ev.target?.result as string) ?? '' }));
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }} />
                    </label>
                    {airlineForm.logoData && (
                      <button type="button" onClick={() => setAirlineForm(f => ({ ...f, logoData: '' }))} style={{ fontSize: 12, color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>Remove</button>
                    )}
                  </div>
                </FormField>
                {airlineError && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 12 }}>{airlineError}</div>}
                <FormActions onClose={() => setAirlineModal(false)} loading={airlineSaving} />
              </form>
            </Modal>
          </div>
        )}

        {/* ── AIRLINE DETAIL ─────────────────────────────────────────────── */}
        {view === 'airlines' && selected && (
          <div>
            <PageHeader title={selected.name} subtitle={[selected.iataCode, selected.contactPerson].filter(Boolean).join(' · ') || 'Airline Detail'}>
              <button onClick={() => setSelected(null)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>
                <IconArrowLeft size={15} /> All Airlines
              </button>
            </PageHeader>
            <div style={{ borderBottom: `1px solid ${dark ? '#222' : '#f0f0f0'}`, paddingLeft: 24, display: 'flex', gap: 4 }}>
              <button style={tabBtn(tab === 'crews')} onClick={() => setTab('crews')}><IconUsers size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />Crews ({crews.length})</button>
              <button style={tabBtn(tab === 'vehicles')} onClick={() => setTab('vehicles')}><IconCar size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />Vehicles</button>
              <button style={tabBtn(tab === 'trips')} onClick={() => setTab('trips')}><IconPlane size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />Trips</button>
            </div>
            <div style={{ padding: 24 }}>
              {/* Crews tab */}
              {tab === 'crews' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
                    {can('add') && <button onClick={() => openCrewAdd(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}><IconPlus size={15} /> Add Crew</button>}
                  </div>
                  {crewLoading ? <Spinner style={{ height: 200 }} /> : crews.length === 0 ? <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 14 }}>No crew members yet.</div> : (
                    <TableCard>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead><tr><th>Crew ID</th><th>Name</th><th>Designation</th><th>City</th><th>Stop Location</th><th>Coordinates</th><th>NFC Card</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                        <tbody>
                          {crews.map(c => (
                            <tr key={c.id}>
                              <td><span style={{ color: c.airlineCrewId ? 'var(--text)' : '#dc2626', fontSize: 12 }}>{c.airlineCrewId || 'Missing ID'}</span></td>
                              <td><div style={{ fontWeight: 500 }}>{c.name}</div>{c.phone && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{c.phone}</div>}</td>
                              <td>{c.designation || '—'}</td>
                              <td>{cities.find(ct => ct.id === c.cityId)?.name || '—'}</td>
                              <td>{c.stopName ? <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><IconMapPin size={13} color="#dc2626" /><span style={{ fontSize: 12 }}>{c.stopName}</span></div> : '—'}</td>
                              <td>{c.stopLat && c.stopLng ? <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'monospace' }}>{Number(c.stopLat).toFixed(5)}, {Number(c.stopLng).toFixed(5)}</span> : '—'}</td>
                              <td>{c.nfcCardUid ? <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><IconNfc size={13} color="#059669" /><code style={{ fontSize: 11 }}>{c.nfcCardUid}</code><button onClick={() => { navigator.clipboard.writeText(c.nfcCardUid!).catch(() => { const el = document.createElement('textarea'); el.value = c.nfcCardUid!; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el); }); toast('NFC UID copied'); }} style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, background: dark ? '#1e1e1e' : '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }} title="Copy NFC UID"><IconCopy size={12} color="var(--muted)" /></button></div> : <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not assigned</span>}</td>
                              <td><span style={{ fontSize: 11, fontWeight: 500, color: c.status === 'inactive' ? '#dc2626' : '#059669' }}>{c.status === 'inactive' ? 'Inactive' : 'Active'}</span></td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                  <button onClick={() => openCrewView(c)} className="tbl-action" title="View"><IconEye size={14} color="var(--muted)" /></button>
                                  {can('edit') && <button onClick={() => toggleCrewStatus(c)} className="tbl-action" title={c.status === 'inactive' ? 'Mark Active' : 'Mark Inactive'}>{c.status === 'inactive' ? <IconCircleCheck size={14} color="#059669" /> : <IconBan size={14} color="#f59e0b" />}</button>}
                                  {can('delete') && <button onClick={() => { setDeleteConfirmCrew(c); setDeleteConfirmText(''); }} className="tbl-action" title="Delete"><IconTrash size={14} color="#dc2626" /></button>}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableCard>
                  )}
                </>
              )}
              {/* Vehicles tab */}
              {tab === 'vehicles' && (
                <>
                  {canAssignVehicle && (
                    <div style={{ display: 'flex', gap: 10, marginBottom: 20, alignItems: 'center' }}>
                      <select style={{ ...selectStyle, maxWidth: 320 }} value={assigningVehicle} onChange={e => setAssigningVehicle(e.target.value)}>
                        <option value="">Select vehicle to assign…</option>
                        {allVehicles.filter(v => !assignedVehicles.some(av => av.id === v.id)).map(v => <option key={v.id} value={v.id}>{v.license_plate || `#${v.display_id}`}{v.make || v.model ? ` · ${[v.make, v.model].filter(Boolean).join(' ')}` : ''} · {v.name}</option>)}
                      </select>
                      <button onClick={assignVehicle} disabled={!assigningVehicle} style={{ padding: '8px 16px', background: assigningVehicle ? '#dc2626' : '#fca5a5', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: assigningVehicle ? 'pointer' : 'default' }}>Assign</button>
                    </div>
                  )}
                  {vehiclesLoading ? <Spinner style={{ height: 200 }} /> : assignedVehicles.length === 0 ? <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 14 }}>No vehicles assigned yet.</div> : (
                    <TableCard>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead><tr><th>ID</th><th>Vehicle</th><th>Make / Model</th><th>City</th><th>Type</th><th>Status</th><th>Tablet PIN</th><th>Login Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                        <tbody>
                          {assignedVehicles.map(v => {
                            const isLoggedIn = v.has_active_session === true;
                            return (
                            <tr key={v.id}>
                              <td><span style={{ color: 'var(--muted)', fontSize: 12 }}>{v.display_id}</span></td>
                              <td><div style={{ fontWeight: 600 }}>{v.license_plate || '—'}</div></td>
                              <td>{[v.make, v.model].filter(Boolean).join(' ') || '—'}</td>
                              <td>{cities.find(c => c.id === v.city_id)?.name || '—'}</td>
                              <td>{v.type}</td>
                              <td>{v.lifecycle_status}</td>
                              <td>
                                {v.has_pin
                                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#059669' }}><IconLock size={12} /> Set</span>
                                  : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--muted)' }}><IconLock size={12} /> Not set</span>}
                              </td>
                              <td>
                                {isLoggedIn
                                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#059669', fontWeight: 600 }}><IconCircleCheck size={12} /> Signed In</span>
                                  : <span style={{ fontSize: 11, color: 'var(--muted)' }}>{v.last_login_at ? 'Logged out' : 'Never'}</span>}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                                  {canRevokeVehicle && isLoggedIn && <button onClick={() => forceLogoutVehicle(selected!.id, v.id, v.license_plate || v.name)} style={{ minHeight: 30, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: '#dc2626', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}><IconLogout size={14} /> Force Logout</button>}
                                  {canAssignVehicle && <button onClick={() => { setPinModal({ vehicleId: v.id, airlineId: selected!.id, label: v.license_plate || v.name }); setPinValue(''); setPinError(''); }} className="tbl-action" title="Set PIN"><IconKey size={14} /></button>}
                                  {can('delete') && <button onClick={() => unassignVehicle(v.id)} className="tbl-action" title="Unassign"><IconTrash size={14} color="#dc2626" /></button>}
                                </div>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </TableCard>
                  )}
                </>
              )}
              {/* Trips tab */}
              {tab === 'trips' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
                    <button onClick={() => loadTrips(selected.id)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}><IconRefresh size={14} /> Refresh</button>
                  </div>
                  {tripsLoading ? <Spinner style={{ height: 200 }} /> : trips.length === 0 ? <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 14 }}>No trips recorded yet.</div> : (
                    <TableCard>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead><tr><th>Crew</th><th>Flight</th><th>Vehicle</th><th>Check-in</th><th>Check-out</th><th>KM</th><th>Status</th></tr></thead>
                        <tbody>
                          {trips.map(t => (
                            <tr key={t.t_id}>
                              <td><div style={{ fontWeight: 500 }}>{t.crew_name}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>{[t.crew_designation, t.crew_airline_id || (t.crew_display_id ? `Legacy record ${t.crew_display_id}` : 'Crew ID missing')].filter(Boolean).join(' · ')}</div></td>
                              <td>{t.t_flight_number || '—'}</td>
                              <td>{t.vehicle_name}<br /><span style={{ fontSize: 11, color: 'var(--muted)' }}>{t.license_plate || ''}</span></td>
                              <td><div style={{ fontSize: 12 }}>{fmtDt(t.t_checkin_at)}</div>{t.t_checkin_stop && <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4 }}><IconMapPin size={11} />{t.t_checkin_stop}</div>}</td>
                              <td><div style={{ fontSize: 12 }}>{fmtDt(t.t_checkout_at)}</div>{t.t_checkout_stop && <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 4 }}><IconMapPin size={11} />{t.t_checkout_stop}</div>}</td>
                              <td>{t.t_km_travelled ? <strong style={{ color: '#059669' }}>{Number(t.t_km_travelled).toFixed(1)} km</strong> : '—'}</td>
                              <td>{t.t_status === 'in_progress' ? 'In Progress' : 'Completed'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableCard>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ── ALL CREWS VIEW ─────────────────────────────────────────────── */}
        {view === 'crews' && (
          <div>
            <PageHeader title="All Crew Members" subtitle="All crew across all airlines">
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={exportCrews} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}>
                  <IconDownload size={14} /> Export
                </button>
                {can('add') && (
                  <>
                    <button onClick={() => { setImportFile(null); setImportModal('crews'); }} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}>
                      <IconUpload size={14} /> Import
                    </button>
                    <button onClick={() => openCrewAdd()} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}><IconPlus size={15} /> Add Crew</button>
                  </>
                )}
              </div>
            </PageHeader>
            <div style={{ padding: '0 24px 24px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 16, alignItems: 'center' }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <IconSearch size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input style={{ height: 34, padding: '0 10px 0 30px', border: '1px solid var(--input-border)', borderRadius: 6, fontSize: 12, color: 'var(--input-color)', background: 'var(--input-bg)', outline: 'none', width: 200 }} placeholder="Search Crew ID, name or phone…" value={crewSearch} onChange={e => { setCrewSearch(e.target.value); setCrewPage(1); }} />
                </div>
                <CustomSelect value={crewDesignation} onChange={v => { setCrewDesignation(v); setCrewPage(1); }} options={[{ value: '', label: 'All Designations' }, ...DESIGNATIONS.map(d => ({ value: d, label: d }))]} />
                {can('delete') && <div style={{ flex: 1 }} />}
                {can('delete') && selectedCrewIds.size > 0 && <>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{selectedCrewIds.size} selected on this page</span>
                  <button onClick={() => { setBulkDeleteText(''); setBulkDeleteConfirm(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 11px', border: '1px solid #fecaca', borderRadius: 7, background: dark ? '#2a1717' : '#fff7f7', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    <IconTrash size={14} /> Delete selected
                  </button>
                  <button onClick={() => setSelectedCrewIds(new Set())} style={{ padding: '7px 9px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 7, background: 'transparent', color: 'var(--muted)', fontSize: 12, cursor: 'pointer' }}>Clear</button>
                </>}
              </div>
              {allCrewsLoading ? <Spinner style={{ height: 300 }} /> : filteredCrews.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)', fontSize: 14 }}>No crew members found.</div>
              ) : (
                <TableCard>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr>
                      {can('delete') && <th style={{ width: 38 }}><input type="checkbox" aria-label="Select all crew members on this page" aria-checked={somePageCrewsSelected && !allPageCrewsSelected ? 'mixed' : allPageCrewsSelected} checked={allPageCrewsSelected} onChange={e => togglePageCrewSelection(e.currentTarget.checked)} /></th>}
                      <th>Crew ID</th><th>Name</th><th>Phone</th><th>Airline</th><th>Designation</th><th>City</th><th>Stop</th><th>Coordinates</th><th>NFC Card</th><th>Status</th><th style={{ textAlign: 'right' }}>Action</th>
                    </tr></thead>
                    <tbody>
                      {pagedCrews.map(c => (
                        <tr key={c.id}>
                          {can('delete') && <td><input type="checkbox" aria-label={`Select ${c.name}`} checked={selectedCrewIds.has(c.id)} onChange={e => toggleCrewSelection(c.id, e.currentTarget.checked)} /></td>}
                          <td><span style={{ color: c.airlineCrewId ? 'var(--text)' : '#dc2626', fontSize: 12 }}>{c.airlineCrewId || 'Missing ID'}</span></td>
                          <td><div style={{ fontWeight: 500 }}>{c.name}</div></td>
                          <td>
                            {c.phone ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 12 }}>{c.phone}</span>
                                <button
                                  onClick={() => { navigator.clipboard.writeText(c.phone!).catch(() => { const el = document.createElement('textarea'); el.value = c.phone!; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el); }); toast('Phone copied'); }}
                                  style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, background: dark ? '#1e1e1e' : '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}
                                  title="Copy phone"
                                ><IconCopy size={12} color="var(--muted)" /></button>
                              </div>
                            ) : '—'}
                          </td>
                          <td>{c.airlineName}</td>
                          <td>{c.designation || '—'}</td>
                          <td>{cities.find(ct => ct.id === c.cityId)?.name || '—'}</td>
                          <td>{c.stopName ? <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><IconMapPin size={13} color="#dc2626" /><span style={{ fontSize: 12 }}>{c.stopName}</span></div> : '—'}</td>
                          <td>
                            {c.stopLat && c.stopLng ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'monospace' }}>
                                  {Number(c.stopLat).toFixed(5)}, {Number(c.stopLng).toFixed(5)}
                                </span>
                                <button
                                  onClick={() => {
                                    const coords = `${Number(c.stopLat).toFixed(5)}, ${Number(c.stopLng).toFixed(5)}`;
                                    navigator.clipboard.writeText(coords).catch(() => {
                                      const el = document.createElement('textarea');
                                      el.value = coords; document.body.appendChild(el); el.select();
                                      document.execCommand('copy'); document.body.removeChild(el);
                                    });
                                    toast('Coordinates copied', 'success');
                                  }}
                                  style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, background: dark ? '#1e1e1e' : '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}
                                  title="Copy coordinates"
                                >
                                  <IconCopy size={12} color="var(--muted)" />
                                </button>
                              </div>
                            ) : '—'}
                          </td>
                          <td>{c.nfcCardUid ? <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><IconNfc size={13} color="#059669" /><code style={{ fontSize: 11 }}>{c.nfcCardUid}</code><button onClick={() => { navigator.clipboard.writeText(c.nfcCardUid!).catch(() => { const el = document.createElement('textarea'); el.value = c.nfcCardUid!; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el); }); toast('NFC UID copied'); }} style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, background: dark ? '#1e1e1e' : '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }} title="Copy NFC UID"><IconCopy size={12} color="var(--muted)" /></button></div> : <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not assigned</span>}</td>
                          <td><span style={{ fontSize: 11, fontWeight: 500, color: c.status === 'inactive' ? '#dc2626' : '#059669' }}>{c.status === 'inactive' ? 'Inactive' : 'Active'}</span></td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                              <button onClick={() => openCrewView(c)} className="tbl-action" title="View"><IconEye size={14} color="var(--muted)" /></button>
                              {can('edit') && <button onClick={() => toggleCrewStatus(c)} className="tbl-action" title={c.status === 'inactive' ? 'Mark Active' : 'Mark Inactive'}>{c.status === 'inactive' ? <IconCircleCheck size={14} color="#059669" /> : <IconBan size={14} color="#f59e0b" />}</button>}
                              {can('delete') && <button onClick={() => { setDeleteConfirmCrew(c); setDeleteConfirmText(''); }} className="tbl-action" title="Delete"><IconTrash size={14} color="#dc2626" /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableCard>
              )}
              {!allCrewsLoading && filteredCrews.length > CREW_PAGE_SIZE && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 14 }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {(crewPage - 1) * CREW_PAGE_SIZE + 1}–{Math.min(crewPage * CREW_PAGE_SIZE, filteredCrews.length)} of {filteredCrews.length} crew members
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button disabled={crewPage === 1} onClick={() => setCrewPage(1)}
                      style={{ padding: '5px 10px', fontSize: 12, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 6, background: dark ? '#1e1e1e' : '#fff', color: crewPage === 1 ? 'var(--muted)' : 'var(--text)', cursor: crewPage === 1 ? 'default' : 'pointer' }}>«</button>
                    <button disabled={crewPage === 1} onClick={() => setCrewPage(p => p - 1)}
                      style={{ padding: '5px 10px', fontSize: 12, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 6, background: dark ? '#1e1e1e' : '#fff', color: crewPage === 1 ? 'var(--muted)' : 'var(--text)', cursor: crewPage === 1 ? 'default' : 'pointer' }}>‹</button>
                    {Array.from({ length: crewTotalPages }, (_, i) => i + 1).filter(p => p === 1 || p === crewTotalPages || Math.abs(p - crewPage) <= 2).reduce<(number | '…')[]>((acc, p, idx, arr) => {
                      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('…');
                      acc.push(p); return acc;
                    }, []).map((p, i) => p === '…' ? (
                      <span key={`ellipsis-${i}`} style={{ padding: '5px 8px', fontSize: 12, color: 'var(--muted)' }}>…</span>
                    ) : (
                      <button key={p} onClick={() => setCrewPage(p as number)}
                        style={{ padding: '5px 10px', fontSize: 12, border: `1px solid ${crewPage === p ? '#dc2626' : (dark ? '#333' : '#e8e8e8')}`, borderRadius: 6, background: crewPage === p ? '#dc2626' : (dark ? '#1e1e1e' : '#fff'), color: crewPage === p ? '#fff' : 'var(--text)', cursor: 'pointer', fontWeight: crewPage === p ? 600 : 400 }}>{p}</button>
                    ))}
                    <button disabled={crewPage === crewTotalPages} onClick={() => setCrewPage(p => p + 1)}
                      style={{ padding: '5px 10px', fontSize: 12, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 6, background: dark ? '#1e1e1e' : '#fff', color: crewPage === crewTotalPages ? 'var(--muted)' : 'var(--text)', cursor: crewPage === crewTotalPages ? 'default' : 'pointer' }}>›</button>
                    <button disabled={crewPage === crewTotalPages} onClick={() => setCrewPage(crewTotalPages)}
                      style={{ padding: '5px 10px', fontSize: 12, border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 6, background: dark ? '#1e1e1e' : '#fff', color: crewPage === crewTotalPages ? 'var(--muted)' : 'var(--text)', cursor: crewPage === crewTotalPages ? 'default' : 'pointer' }}>»</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TRIPS VIEW ─────────────────────────────────────────────────── */}
        {view === 'trips' && (
          <div>
            <PageHeader title="Trips" subtitle="All crew transport trips grouped by vehicle run">
              <button onClick={() => void loadGroupedTrips()} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}>
                <IconRefresh size={14} /> Refresh
              </button>
            </PageHeader>
            <div style={{ padding: '0 24px 24px' }}>
              {/* Filters */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 0 16px', alignItems: 'center' }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <IconSearch size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    style={{ height: 34, padding: '0 10px 0 30px', border: '1px solid var(--input-border)', borderRadius: 6, fontSize: 12, color: 'var(--input-color)', background: 'var(--input-bg)', outline: 'none', width: 190 }}
                    placeholder="Search crew name…"
                    value={tripSearch}
                    onChange={e => setTripSearch(e.target.value)}
                  />
                </div>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <IconSearch size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input
                    style={{ height: 34, padding: '0 10px 0 30px', border: '1px solid var(--input-border)', borderRadius: 6, fontSize: 12, color: 'var(--input-color)', background: 'var(--input-bg)', outline: 'none', width: 190 }}
                    placeholder="Route / stop name…"
                    value={tripStop}
                    onChange={e => setTripStop(e.target.value)}
                  />
                </div>
                <CustomSelect value={tripStatus} onChange={v => setTripStatus(v)} options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'completed', label: 'Completed' },
                ]} />
                <DateRangePicker value={tripDateRange} onChange={setTripDateRange} placeholder="Date range" />
              </div>
              {/* Table */}
              {tripsListLoading ? <Spinner style={{ height: 300 }} /> : groupedTrips.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)', fontSize: 14 }}>No trips found. Crew check-ins will appear here.</div>
              ) : (
                <TableCard>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th>Trip ID</th>
                        <th>Vehicle</th>
                        <th>Airline</th>
                        <th>Flight No.</th>
                        <th>Crew</th>
                        <th>Crew Count</th>
                        <th>Origin</th>
                        <th>KM</th>
                        <th>Date / Time</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupedTrips.map(t => (
                        <tr key={t.group_id}>
                          <td>
                            <span style={{ fontWeight: 600, color: 'var(--text)' }}>#{t.display_id}</span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{t.license_plate || `#${t.vehicle_display_id}`}</div>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>{[t.make, t.model].filter(Boolean).join(' ') || t.vehicle_name || '—'}</div>
                          </td>
                          <td><div style={{ fontSize: 12 }}>{t.airline_name || '—'}</div></td>
                          <td><div style={{ fontSize: 12 }}>{t.flight_number || '—'}</div></td>
                          <td>
                            <div style={{ fontSize: 12, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.crew_names}>{t.crew_names || '—'}</div>
                          </td>
                          <td>{t.crew_count}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <IconMapPin size={13} color="#dc2626" />
                              <span style={{ fontSize: 12 }}>{t.origin || '—'}</span>
                            </div>
                          </td>
                          <td>{t.km_travelled > 0 ? `${Number(t.km_travelled).toFixed(1)} km` : '—'}</td>
                          <td><div style={{ fontSize: 12 }}>{fmtDt(t.checkin_at)}</div></td>
                          <td><span style={{ color: t.status === 'in_progress' ? '#f59e0b' : '#059669', fontWeight: 500, fontSize: 12 }}>{t.status === 'in_progress' ? 'In Progress' : 'Completed'}</span></td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                              <button onClick={() => void openTripDetail(t.group_id)} title="View detail" className="tbl-action"><IconEye size={14} /></button>
                              {can('delete') && <button onClick={() => deleteTrip(t.trip_ids)} title="Delete trip" className="tbl-action danger"><IconTrash size={14} /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableCard>
              )}
            </div>
          </div>
        )}

        {/* ── SETTINGS VIEW ─────────────────────────────────────────────── */}
        {view === 'settings' && (
          <div>
            <PageHeader title="Settings" subtitle="Configure airlines module settings">
              {settingsTab === 'airports' && can('add') && (
                <button onClick={openAirportAdd} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>
                  <IconPlus size={15} /> Add Airport
                </button>
              )}
            </PageHeader>
            {/* Settings tabs */}
            <div style={{ borderBottom: `1px solid ${dark ? '#222' : '#f0f0f0'}`, paddingLeft: 24, display: 'flex', gap: 4 }}>
              <button style={tabBtn(settingsTab === 'airports')} onClick={() => setSettingsTab('airports')}>
                <IconMapPin size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />Airport Locations
              </button>
              <button style={tabBtn(settingsTab === 'dispatch-rules')} onClick={() => setSettingsTab('dispatch-rules')}>
                <IconSettings size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />Dispatch Readiness
              </button>
            </div>

            {settingsTab === 'dispatch-rules' && (
              <AirlineDispatchRulesPanel airlines={airlines} canCreate={can('add')} canEdit={can('edit')} canDelete={can('delete')} />
            )}

            {/* Airports tab */}
            {settingsTab === 'airports' && (
              <div style={{ padding: '24px' }}>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
                  Configure airport coordinates. These are used as the default map center when crew members are assigned to a city.
                </div>
                {airportsLoading ? <Spinner style={{ height: 200 }} /> : airports.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)', fontSize: 14 }}>
                    No airports configured yet. Click "Add Airport" to get started.
                  </div>
                ) : (
                  <TableCard>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Airport Name</th>
                          <th>IATA Code</th>
                          <th>City</th>
                          <th>Coordinates</th>
                          <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {airports.map(a => (
                          <tr key={a.id}>
                            <td><span style={{ color: 'var(--muted)', fontSize: 12 }}>{a.displayId}</span></td>
                            <td><div style={{ fontWeight: 600 }}>{a.name}</div></td>
                            <td>{a.iataCode || '—'}</td>
                            <td>{cities.find(c => c.id === a.cityId)?.name || '—'}</td>
                            <td>
                              <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'monospace' }}>
                                {Number(a.lat).toFixed(5)}, {Number(a.lng).toFixed(5)}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                {can('edit') && <button onClick={() => openAirportEdit(a)} className="tbl-action"><IconPencil size={14} /></button>}
                                {can('delete') && <button onClick={() => deleteAirport(a)} className="tbl-action danger"><IconTrash size={14} /></button>}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableCard>
                )}
              </div>
            )}

            {/* Airport Add/Edit Modal */}
            <Modal
              open={airportModal}
              title={editingAirport ? 'Edit Airport' : 'Add Airport'}
              onClose={() => setAirportModal(false)}
              width={860}
              height='min(700px, 90vh)'
            >
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, flex: 1, minHeight: 0 }}>
                  {/* Left: fields */}
                  <div style={{ overflowY: 'auto', paddingRight: 4 }}>
                    <FormField label="Airport Name *">
                      <input style={inputStyle} value={airportForm.name} onChange={e => setAirportForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Allama Iqbal International Airport" autoFocus />
                    </FormField>
                    <FormField label="IATA Code">
                      <input style={inputStyle} value={airportForm.iataCode} onChange={e => setAirportForm(f => ({ ...f, iataCode: e.target.value.toUpperCase() }))} placeholder="e.g. LHE" maxLength={10} />
                    </FormField>
                    <FormField label="City">
                      <select style={selectStyle} value={airportForm.cityId} onChange={e => setAirportForm(f => ({ ...f, cityId: e.target.value }))}>
                        <option value="">— Select City —</option>
                        {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </FormField>
                    <FormField label="Coordinates">
                      <input style={inputStyle}
                        value={airportLat && airportLng ? `${airportForm.lat}, ${airportForm.lng}` : ''}
                        onChange={e => {
                          const val = e.target.value;
                          const match = val.match(/(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)/);
                          if (match) setAirportCoords(parseFloat(match[1]), parseFloat(match[2]));
                          else if (!val.trim()) setAirportForm(f => ({ ...f, lat: '', lng: '' }));
                        }}
                        placeholder="e.g. 31.52190, 74.40361"
                      />
                    </FormField>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: -8, marginBottom: 12 }}>Or click on the map to set coordinates.</div>
                    {airportError && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 12 }}>{airportError}</div>}
                  </div>
                  {/* Right: map */}
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 }}>Airport Location on Map</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>Map pe click karein ya pin drag karein:</div>
                    <CrewMiniMap lat={airportLat} lng={airportLng} onChange={setAirportCoords} height={400} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${dark ? '#222' : '#f0f0f0'}`, flexShrink: 0 }}>
                  <button type="button" onClick={() => setAirportModal(false)} style={{ padding: '7px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
                  <button type="button" onClick={() => void saveAirport()} disabled={airportSaving} style={{ padding: '7px 20px', minWidth: 120, background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: airportSaving ? 'not-allowed' : 'pointer', opacity: airportSaving ? 0.7 : 1 }}>{airportSaving ? 'Saving…' : (editingAirport ? 'Save Changes' : 'Add Airport')}</button>
                </div>
              </div>
            </Modal>
          </div>
        )}

        {/* ── PIN MODAL ──────────────────────────────────────────────────── */}
        {pinModal && (
          <Modal open title={`Set Tablet PIN — ${pinModal.label}`} onClose={() => setPinModal(null)} width={360}>
            <div style={{ padding: '0 24px 24px' }}>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>Driver tablet pe yeh vehicle login karne ke liye 4-digit PIN set karein.</p>
              <FormField label="4-Digit PIN">
                <input
                  style={{ ...inputStyle, letterSpacing: 8, fontSize: 20, textAlign: 'center' }}
                  type="text"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  value={pinValue}
                  onChange={e => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  autoFocus
                />
              </FormField>
              {pinError && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 12 }}>{pinError}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
                <button type="button" onClick={() => setPinModal(null)} style={{ padding: '7px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
                <button type="button" onClick={() => void savePin()} disabled={pinSaving || pinValue.length !== 4} style={{ padding: '7px 20px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: (pinSaving || pinValue.length !== 4) ? 'not-allowed' : 'pointer', opacity: (pinSaving || pinValue.length !== 4) ? 0.6 : 1 }}>{pinSaving ? 'Saving…' : 'Set PIN'}</button>
              </div>
            </div>
          </Modal>
        )}

        {/* ── ALL VEHICLES VIEW ──────────────────────────────────────────── */}
        {view === 'vehicles' && (
          <div>
            <PageHeader title="Assigned Vehicles" subtitle="All vehicles assigned across airlines" />
            <div style={{ padding: '0 24px 24px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 16, alignItems: 'center' }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <IconSearch size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  <input style={{ height: 34, padding: '0 10px 0 30px', border: '1px solid var(--input-border)', borderRadius: 6, fontSize: 12, color: 'var(--input-color)', background: 'var(--input-bg)', outline: 'none', width: 200 }} placeholder="Search vehicle or plate…" value={vehicleSearch} onChange={e => setVehicleSearch(e.target.value)} />
                </div>
                <CustomSelect value={vehicleStatus} onChange={setVehicleStatus} options={[{ value: '', label: 'All Statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'maintenance', label: 'Maintenance' }]} />
                <CustomSelect value={vehicleAirlineFilter} onChange={setVehicleAirlineFilter} options={[{ value: '', label: 'All Airlines' }, ...airlines.map(a => ({ value: a.name, label: a.name }))]} />
              </div>
              {allVehiclesLoading ? <Spinner style={{ height: 300 }} /> : filteredVehicles.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)', fontSize: 14 }}>No vehicles assigned to any airline.</div>
              ) : (
                <TableCard>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr><th>ID</th><th>Vehicle</th><th>Make / Model</th><th>Airline</th><th>City</th><th>Type</th><th>Status</th><th>Tablet PIN</th><th>Login Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                    <tbody>
                      {filteredVehicles.map(v => {
                        const isLoggedIn = v.has_active_session === true;
                        return (
                        <tr key={`${v.id}-${v.airlineName}`}>
                          <td><span style={{ color: 'var(--muted)', fontSize: 12 }}>{v.display_id}</span></td>
                          <td><div style={{ fontWeight: 600 }}>{v.license_plate || '—'}</div></td>
                          <td>{[v.make, v.model].filter(Boolean).join(' ') || '—'}</td>
                          <td>{v.airlineName}</td>
                          <td>{cities.find(c => c.id === v.city_id)?.name || '—'}</td>
                          <td>{v.type}</td>
                          <td>{v.lifecycle_status}</td>
                          <td>
                            {v.has_pin
                              ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#16a34a', fontWeight: 600 }}><IconLock size={12} />Set</span>
                              : <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not set</span>}
                          </td>
                          <td>
                            {isLoggedIn
                              ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#059669', fontWeight: 600 }}><IconCircleCheck size={12} /> Signed In</span>
                              : <span style={{ fontSize: 11, color: 'var(--muted)' }}>{v.last_login_at ? 'Logged out' : 'Never'}</span>}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                              {canRevokeVehicle && v.airlineId && isLoggedIn && <button onClick={() => forceLogoutVehicle(v.airlineId!, v.id, v.license_plate || v.name)} style={{ minHeight: 30, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: '#dc2626', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}><IconLogout size={14} /> Force Logout</button>}
                              {canAssignVehicle && v.airlineId && <button onClick={() => { setPinModal({ vehicleId: v.id, airlineId: v.airlineId!, label: v.license_plate || v.name }); setPinValue(''); setPinError(''); }} className="tbl-action" title="Set PIN"><IconKey size={14} /></button>}
                              {can('delete') && <button onClick={() => { const a = airlines.find(al => al.name === v.airlineName); if (a) unassignVehicle(v.id, a.id); }} className="tbl-action danger"><IconTrash size={14} /></button>}
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableCard>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Shared crew modal */}
      {crewModal$}
      {deleteConfirmModal$}
      {bulkDeleteConfirmModal$}

      {/* Import modal */}
      <Modal open={!!importModal} title={importModal === 'airlines' ? 'Import Airlines' : 'Import Crew'} onClose={() => { setImportModal(null); setImportFile(null); setCrewImportPreview(null); }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Step 1: Sample */}
          <div style={{ background: dark ? '#161616' : '#fafafa', border: `1px solid ${dark ? '#222' : '#eee'}`, borderRadius: 10, padding: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Step 1 — Download Sample</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              {importModal === 'airlines'
                ? 'CSV columns: Name, IATA Code, Contact Person, Contact Phone'
                : 'CSV columns: Crew ID, Name, Designation, Airline ID, City, Stop Name, Coordinates, NFC Card UID, Phone, Status. Crew ID must match the airline source exactly. Older files using Client ID are also accepted.'}
            </div>
            <button
              type="button"
              onClick={importModal === 'airlines' ? downloadSampleAirlines : downloadSampleCrews}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: dark ? '#1e1e1e' : '#fff', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>
              <IconDownload size={14} /> Download Sample CSV
            </button>
          </div>

          {/* Step 2: Upload */}
          <div style={{ background: dark ? '#161616' : '#fafafa', border: `1px solid ${dark ? '#222' : '#eee'}`, borderRadius: 10, padding: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Step 2 — Upload CSV File</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>Fill the sample and upload it here.</div>
            <label style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              padding: '24px 16px', border: `2px dashed ${importFile ? '#dc2626' : (dark ? '#333' : '#ddd')}`,
              borderRadius: 10, cursor: 'pointer', color: importFile ? '#dc2626' : 'var(--muted)', fontSize: 13,
              background: importFile ? (dark ? 'rgba(220,38,38,0.05)' : '#fff5f5') : 'transparent',
            }}>
              <IconUpload size={16} />
              {importFile ? importFile.name : 'Click to choose CSV file'}
              <input ref={importFileRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={e => { setImportFile(e.target.files?.[0] ?? null); setCrewImportPreview(null); }} />
            </label>
          </div>

          {importModal === 'crews' && crewImportPreview && (
            <div style={{ border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', fontSize: 12, color: 'var(--muted)', background: dark ? '#161616' : '#fafafa' }}>
                {crewImportPreview.filter(row => !row.issues.length).length} ready · {crewImportPreview.filter(row => row.issues.length).length} need correction. Existing Crew IDs will update the matching record.
              </div>
              <div style={{ maxHeight: 260, overflow: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr><th>Row</th><th>Crew ID</th><th>Name</th><th>Airline</th><th>Import result</th></tr></thead>
                  <tbody>{crewImportPreview.map(row => (
                    <tr key={`${row.sourceRow}-${row.airlineCrewId}`}>
                      <td>{row.sourceRow}</td><td>{row.airlineCrewId || '—'}</td><td>{row.name || '—'}</td><td>{row.airlineName}</td>
                      <td style={{ color: row.issues.length ? '#dc2626' : '#16a34a', maxWidth: 300 }}>
                        {row.issues.length ? row.issues.join('; ') : row.existingCrewRecordId ? 'Update existing crew' : 'Add new crew'}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" onClick={() => { setImportModal(null); setImportFile(null); setCrewImportPreview(null); }} style={{ padding: '8px 16px', border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
            <button type="button" onClick={() => void (importModal === 'crews' && crewImportPreview ? commitCrewImport() : handleImportFile())} disabled={!importFile || importing || (importModal === 'crews' && !!crewImportPreview && crewImportPreview.every(row => row.issues.length))}
              style={{ padding: '8px 18px', background: !importFile || importing ? '#fca5a5' : '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: !importFile || importing ? 'default' : 'pointer' }}>
              {importing ? (crewImportPreview ? 'Importing…' : 'Checking…') : importModal === 'crews' && crewImportPreview ? 'Import valid rows' : importModal === 'crews' ? 'Preview import' : 'Import'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!tripDetail || tripDetailLoading} title="Trip Detail" onClose={closeTripDetail} width={1100}>
        {!tripDetail || !selectedCrewTrip ? <Spinner style={{ height: 300 }} /> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 20, maxHeight: '75vh', overflow: 'auto' }}>
            <div style={{ display: 'grid', alignContent: 'start', gap: 12 }}>
              <label style={{ display: 'grid', gap: 5 }}>
                Crew member
                <select value={selectedCrewTrip.id} disabled={tripDetailLoading}
                  onChange={event => void openTripDetail(tripDetail.groupId, event.target.value)}>
                  {tripDetail.trips.map(trip => <option key={trip.id} value={trip.id}>{trip.crew_name} · {trip.crew_airline_id || (trip.crew_display_id ? `Legacy record ${trip.crew_display_id}` : 'Crew ID missing')}</option>)}
                </select>
              </label>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {[selectedCrewTrip.crew_designation, selectedCrewTrip.crew_phone, selectedCrewTrip.flight_number && `Flight ${selectedCrewTrip.flight_number}`].filter(Boolean).join(' · ')}
              </div>
              <div style={{ border: '1px solid var(--border)', padding: 12, borderRadius: 8 }}>
                <strong>{tripDetail.vehicle.licensePlate || 'Vehicle plate unavailable'}</strong>
                <div>{[tripDetail.vehicle.make, tripDetail.vehicle.model, tripDetail.vehicle.year].filter(Boolean).join(' ') || tripDetail.vehicle.name}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Fleet ID #{tripDetail.vehicle.displayId}{tripDetail.vehicle.type && ` · ${tripDetail.vehicle.type.replaceAll('_', ' ')}`}</div>
              </div>
              {[
                { label: 'Check-in', time: selectedCrewTrip.checkin_at, stop: selectedCrewTrip.checkin_stop, source: selectedCrewTrip.checkin_location_source },
                { label: 'Checkout', time: selectedCrewTrip.checkout_at, stop: selectedCrewTrip.checkout_stop, source: selectedCrewTrip.checkout_location_source },
              ].map(({ label, time, stop, source }) => (
                <div key={label}>
                  <strong>{label}</strong>
                  <div>{time ? `${tripTime.format(new Date(time))} PKT` : 'Awaiting checkout'}</div>
                  {time && <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {scanPoint(label === 'Check-in' ? selectedCrewTrip.checkin_lat : selectedCrewTrip.checkout_lat, label === 'Check-in' ? selectedCrewTrip.checkin_lng : selectedCrewTrip.checkout_lng) ? stop || 'GPS coordinates recorded' : 'Location unavailable'}
                    {source && scanLocationLabel[source] && ` · ${scanLocationLabel[source]}`}
                  </div>}
                </div>
              ))}
              <div><strong>Onboard duration</strong><div>{tripDuration((selectedCrewTrip.checkout_at ? Date.parse(selectedCrewTrip.checkout_at) : Date.now()) - Date.parse(selectedCrewTrip.checkin_at))}{!selectedCrewTrip.checkout_at && ' elapsed'}</div></div>
              <div>
                <strong>GPS distance</strong>
                <div>{tripDetail.distanceKm != null ? `${tripDetail.distanceKm.toFixed(1)} km` : 'Unavailable'}</div>
                {tripDetail.incompleteCoverage ? <div style={{ fontSize: 12, color: 'var(--muted)' }}>Incomplete GPS coverage</div> : null}
              </div>
              <div>
                <strong>Planned drop-off</strong>
                <div>{selectedCrewTrip.planned_stop || (scanPoint(selectedCrewTrip.planned_lat, selectedCrewTrip.planned_lng) ? 'Saved drop-off coordinates' : 'Destination unavailable')}</div>
              </div>
              {selectedCrewTrip.status === 'in_progress' ? <div>
                <strong>Estimated arrival</strong>
                <div>{tripDetail.eta ? `${tripTime.format(new Date(tripDetail.eta.arrivalAt))} PKT · ${tripDetail.eta.remainingKm.toFixed(1)} km remaining` : 'ETA unavailable'}</div>
                {tripDetail.eta && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Updated {tripClock.format(new Date(tripDetail.eta.estimatedAt))} PKT</div>}
                <button type="button" disabled={tripDetailLoading} onClick={() => void openTripDetail(tripDetail.groupId, selectedCrewTrip.id)}>Refresh trip</button>
              </div> : selectedCrewTrip.initial_eta_at && selectedCrewTrip.checkout_at ? <div>
                <strong>ETA at check-in</strong>
                <div>{tripTime.format(new Date(selectedCrewTrip.initial_eta_at))} PKT</div>
                <div>{(() => {
                  const difference = Date.parse(selectedCrewTrip.checkout_at) - Date.parse(selectedCrewTrip.initial_eta_at);
                  if (Math.abs(difference) < 60_000) return 'Arrived within 1 min of estimate';
                  return `${tripDuration(Math.abs(difference))} ${difference > 0 ? 'later' : 'earlier'} than estimated`;
                })()}</div>
              </div> : null}
            </div>
            <div aria-busy={tripDetailLoading}>
              <h3 style={{ marginTop: 0 }}>Route replay</h3>
              <TripReplayMap key={selectedCrewTrip.id} route={tripDetail.route} trip={selectedCrewTrip} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
