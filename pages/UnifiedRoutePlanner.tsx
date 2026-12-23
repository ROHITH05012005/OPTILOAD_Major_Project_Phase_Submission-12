import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Anchor,
  Compass,
  Cpu,
  CreditCard,
  Locate,
  MapPin,
  Navigation,
  Plane,
  Plus,
  Route as RouteIcon,
  Search,
  ShieldCheck,
  Truck,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { LocationAutocomplete } from '../components/LocationAutocomplete';
import { RouteMap } from '../components/RouteMap';
import { ApiClient, RouteOptimizationResult } from '../services/apiClient';
import { BookingRequest, DeliveryData, FirestoreService } from '../services/firestoreService';
import {
  buildStopsFromBookings,
  buildStopsFromDelivery,
  clearSyncedRoutePayload,
  loadSyncedRoutePayload,
  saveSyncedRoutePayload,
} from '../services/routeSync';
import {
  calculateBearing,
  getJetStreamData,
  optimizeAirRoute,
  optimizeRoute,
  optimizeSeaRoute,
  reverseGeocodeAddress,
} from '../services/routing';
import { TollCalculationResult, TollService } from '../services/tollCalculator';
import { RouteResult, RouteStop } from '../types';

export type RouteModality = 'road' | 'air' | 'sea';

interface CustomerRouteOptSummary {
  bookingId: string;
  customerName: string;
  mode: RouteModality;
  pickupShort: string;
  dropShort: string;
  distanceKm: number;
  durationMins: number;
  costInr: number;
  algorithmLabel: string;
  loading?: boolean;
}

const DEFAULT_STOPS: Record<RouteModality, RouteStop[]> = {
  road: [
    { id: '1', address: 'Nariman Point', city: 'Mumbai, Maharashtra' },
    { id: '2', address: 'Shivaji Nagar', city: 'Pune, Maharashtra' },
  ],
  air: [
    { id: '1', address: 'London Heathrow (LHR)', city: 'London, UK', lat: 51.47, lng: -0.4543 },
    { id: '2', address: 'JFK Airport (JFK)', city: 'New York, USA', lat: 40.6413, lng: -73.7781 },
  ],
  sea: [
    { id: '1', address: 'Port of Singapore', city: 'Singapore', lat: 1.2644, lng: 103.84 },
    { id: '2', address: 'Port of Rotterdam', city: 'Rotterdam, Netherlands', lat: 51.95, lng: 4.14 },
  ],
};

export const UnifiedRoutePlanner: React.FC<{ defaultMode?: RouteModality }> = ({ defaultMode = 'road' }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryBookingId = searchParams.get('bookingId') || '';
  const queryDeliveryId = searchParams.get('deliveryId') || '';
  const [mode, setMode] = useState<RouteModality>(defaultMode);
  const [stops, setStops] = useState<RouteStop[]>(DEFAULT_STOPS[defaultMode]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [aiResult, setAiResult] = useState<RouteOptimizationResult | null>(null);
  const [error, setError] = useState('');

  // Live Customer Bookings & Deliveries Sync
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryData[]>([]);
  const [syncedSourceId, setSyncedSourceId] = useState<string>('');
  const [syncedLabel, setSyncedLabel] = useState<string>('');
  const [customerRouteMap, setCustomerRouteMap] = useState<Record<string, CustomerRouteOptSummary>>({});
  const [optimizingAllCustomers, setOptimizingAllCustomers] = useState(false);
  const [showAllModesBoard, setShowAllModesBoard] = useState(true);

  // Road controls
  const [roadPolicy, setRoadPolicy] = useState<'fastest' | 'eco' | 'gnn_ppo'>('gnn_ppo');
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; address: string } | null>(null);

  // Air controls
  const [airPolicy, setAirPolicy] = useState<'fastest' | 'eco'>('eco');
  const [windData, setWindData] = useState<{ tailwind: number; speed: number; direction: number } | null>(null);

  // Sea controls
  const [seaPolicy, setSeaPolicy] = useState<'express' | 'eco' | 'heavy'>('eco');

  useEffect(() => {
    const unsubBookings = FirestoreService.subscribeBookings(setBookings);
    const unsubDeliveries = FirestoreService.subscribeDeliveries(setDeliveries);
    return () => {
      unsubBookings();
      unsubDeliveries();
    };
  }, []);

  useEffect(() => {
    const preset = loadSyncedRoutePayload();
    if (preset && preset.mode === defaultMode) {
      clearSyncedRoutePayload();
      setMode(preset.mode);
      setStops(preset.stops);
      setSyncedSourceId(preset.id);
      setSyncedLabel(preset.label);
      setAiResult(null);
      setError('');
      if (preset.mode === 'road') detectUserLocation();
      handleOptimize(preset.stops, preset.mode);
      return;
    }

    setMode(defaultMode);
    if (!queryBookingId && !queryDeliveryId) {
      setSyncedSourceId('');
      setSyncedLabel('');
      setStops(DEFAULT_STOPS[defaultMode]);
      setResult(null);
      setAiResult(null);
      setError('');
      if (defaultMode === 'road') detectUserLocation();
      handleOptimize(DEFAULT_STOPS[defaultMode], defaultMode);
    }
  }, [defaultMode, queryBookingId, queryDeliveryId]);

  // Keep synced directly to ?bookingId= or ?deliveryId= from Command Center (or latest order if none passed)
  useEffect(() => {
    if (queryBookingId) {
      const target = bookings.find((b) => b.id === queryBookingId);
      if (target) {
        const targetId = `booking:${target.id}`;
        if (syncedSourceId !== targetId) {
          const nextStops = buildStopsFromBookings([target]);
          setSyncedSourceId(targetId);
          setSyncedLabel(`${target.customerName}: ${target.pickupLocation.split(',')[0]} → ${target.dropLocation.split(',')[0]}`);
          setStops(nextStops);
          handleOptimize(nextStops, mode);
        }
        return;
      }
    }

    if (queryDeliveryId) {
      const targetDel = deliveries.find((d) => d.id === queryDeliveryId);
      if (targetDel) {
        const targetId = `delivery:${targetDel.id}`;
        if (syncedSourceId !== targetId) {
          const nextStops = buildStopsFromDelivery(targetDel, bookings);
          setSyncedSourceId(targetId);
          setSyncedLabel(`${targetDel.customerName}: ${targetDel.pickupLocation.split(',')[0]} → ${targetDel.dropLocation.split(',')[0]}`);
          setStops(nextStops);
          handleOptimize(nextStops, mode);
        }
        return;
      }
    }

    if (syncedSourceId) return;
    const modeBookings = bookings
      .filter((b) => (b.transportMode || 'road') === mode)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    if (modeBookings.length > 0) {
      const latest = modeBookings[0];
      const nextStops = buildStopsFromBookings([latest]);
      setSyncedSourceId(`booking:${latest.id}`);
      setSyncedLabel(`${latest.customerName}: ${latest.pickupLocation.split(',')[0]} → ${latest.dropLocation.split(',')[0]}`);
      setStops(nextStops);
      handleOptimize(nextStops, mode);
      return;
    }

    const modeDeliveries = deliveries
      .filter((d) => (d.transportMode || 'road') === mode)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    if (modeDeliveries.length > 0) {
      const latestDel = modeDeliveries[0];
      const nextStops = buildStopsFromDelivery(latestDel, bookings);
      setSyncedSourceId(`delivery:${latestDel.id}`);
      setSyncedLabel(`${latestDel.customerName}: ${latestDel.pickupLocation.split(',')[0]} → ${latestDel.dropLocation.split(',')[0]}`);
      setStops(nextStops);
      handleOptimize(nextStops, mode);
    }
  }, [bookings, deliveries, mode, syncedSourceId, queryBookingId, queryDeliveryId]);

  useEffect(() => {
    if (result && stops.length >= 1) {
      handleOptimize(stops, mode);
    }
  }, [roadPolicy, airPolicy, seaPolicy]);

  // Compute & keep updated route optimization for EACH individual customer booking
  const optimizeAllCustomerBookings = async (forceRefresh = false) => {
    if (bookings.length === 0) return;
    setOptimizingAllCustomers(true);
    try {
      await Promise.all(
        bookings.map(async (b) => {
          const bMode = (b.transportMode || 'road') as RouteModality;
          const activePolicy = bMode === 'air' ? airPolicy : bMode === 'sea' ? seaPolicy : roadPolicy;
          const cacheKey = `${b.id}:${bMode}:${activePolicy}`;
          if (!forceRefresh && customerRouteMap[cacheKey]) return;

          const bStops = buildStopsFromBookings([b]);
          if (bStops.length < 2) return;

          const pickupShort = b.pickupLocation.split(',')[0].trim();
          const dropShort = b.dropLocation.split(',')[0].trim();
          let distanceKm = b.distanceKm || 0;
          let durationMins = b.recommendedEtaMinutes || 0;
          let costInr = 0;
          let algorithmLabel = bMode === 'air' ? `Air (${airPolicy})` : bMode === 'sea' ? `Sea (${seaPolicy})` : `Road (${roadPolicy})`;

          try {
            if (bMode === 'road') {
              if (roadPolicy === 'gnn_ppo') {
                try {
                  const aiOpt = await ApiClient.optimizeRoute(
                    {
                      id: `orig-${b.id}`,
                      address: b.pickupLocation,
                      city: pickupShort,
                      lat: b.pickupCoords?.lat ?? 19.076,
                      lng: b.pickupCoords?.lng ?? 72.8777,
                    },
                    [
                      {
                        id: `drop-${b.id}`,
                        address: b.dropLocation,
                        city: dropShort,
                        lat: b.dropCoords?.lat ?? 18.5204,
                        lng: b.dropCoords?.lng ?? 73.8567,
                      },
                    ],
                    'gnn_ppo'
                  );
                  if (aiOpt?.total_distance_km) {
                    distanceKm = Math.round(aiOpt.total_distance_km * 10) / 10;
                    durationMins = Math.round(aiOpt.estimated_time_mins);
                    costInr = Math.round(aiOpt.estimated_cost_inr);
                    algorithmLabel = aiOpt.algorithm_used || 'GNN + PPO';
                  }
                } catch {
                  // Fallback to OSRM
                }
              }
              if (distanceKm <= 0 || roadPolicy !== 'gnn_ppo') {
                const res = await optimizeRoute('Start', bStops, roadPolicy === 'gnn_ppo' ? 'fastest' : roadPolicy);
                distanceKm = Math.round(res.totalDistanceKm * 10) / 10;
                durationMins = Math.round(res.totalDurationMins);
                const tolls = TollService.calculateRouteTolls(pickupShort, dropShort, distanceKm, 'tata-1109');
                costInr = Math.round(tolls.totalTollCostInr + distanceKm * 28);
              }
            } else if (bMode === 'air') {
              const res = await optimizeAirRoute(bStops, airPolicy);
              distanceKm = Math.round(res.totalDistanceKm * 10) / 10;
              durationMins = Math.round(res.totalDurationMins);
              costInr = Math.round(8500 + distanceKm * 92);
            } else {
              const res = await optimizeSeaRoute(bStops, seaPolicy);
              const speedKnots = seaPolicy === 'express' ? 22 : seaPolicy === 'heavy' ? 14 : 18;
              distanceKm = Math.round(res.totalDistanceKm * 10) / 10;
              durationMins = Math.round((distanceKm / (speedKnots * 1.852)) * 60);
              costInr = Math.round(6000 + distanceKm * 22);
            }
          } catch {
            if (distanceKm <= 0) distanceKm = 120;
            if (durationMins <= 0) durationMins = Math.round((distanceKm / 55) * 60);
            if (costInr <= 0) costInr = Math.round(1800 + distanceKm * 30);
          }

          if (costInr <= 0) {
            const tolls = bMode === 'road' ? TollService.calculateRouteTolls(pickupShort, dropShort, distanceKm, 'tata-1109').totalTollCostInr : 0;
            costInr = Math.round((bMode === 'air' ? 8500 : bMode === 'sea' ? 6000 : 1800) + distanceKm * (bMode === 'air' ? 92 : bMode === 'sea' ? 22 : 30) + tolls);
          }

          setCustomerRouteMap((prev) => ({
            ...prev,
            [cacheKey]: {
              bookingId: b.id,
              customerName: b.customerName,
              mode: bMode,
              pickupShort,
              dropShort,
              distanceKm,
              durationMins,
              costInr,
              algorithmLabel,
            },
          }));

          // Sync each customer's optimized route back to Firestore so Command Center & Route Planner match 1:1
          if (
            forceRefresh ||
            !b.optimizedRoute ||
            b.optimizedRoute.policy !== activePolicy ||
            Math.abs(b.optimizedRoute.distanceKm - distanceKm) > 0.5
          ) {
            FirestoreService.updateBookingRoute(b.id, {
              distanceKm,
              durationMins,
              costInr,
              policy: activePolicy,
              algorithmUsed: algorithmLabel,
              updatedAt: new Date().toISOString(),
            });
          }
        })
      );
    } finally {
      setOptimizingAllCustomers(false);
    }
  };

  useEffect(() => {
    optimizeAllCustomerBookings(false);
  }, [bookings, roadPolicy, airPolicy, seaPolicy]);

  const handleSelectSyncedSource = (value: string) => {
    if (!value) {
      setSyncedSourceId('');
      setSyncedLabel('');
      setSearchParams({});
      setStops(DEFAULT_STOPS[mode]);
      handleOptimize(DEFAULT_STOPS[mode], mode);
      return;
    }
    if (value.startsWith('booking:')) {
      const id = value.slice('booking:'.length);
      const b = bookings.find((x) => x.id === id);
      if (!b) return;
      const targetMode = (b.transportMode || 'road') as RouteModality;
      const nextStops = buildStopsFromBookings([b]);
      if (targetMode !== mode) {
        saveSyncedRoutePayload({
          id: value,
          label: `${b.customerName}: ${b.pickupLocation.split(',')[0]} → ${b.dropLocation.split(',')[0]}`,
          mode: targetMode,
          stops: nextStops,
        });
        const base = targetMode === 'air' ? '/air-route' : targetMode === 'sea' ? '/sea-route' : '/route';
        navigate(`${base}?bookingId=${encodeURIComponent(b.id)}`);
        return;
      }
      setSearchParams({ bookingId: b.id });
      setSyncedSourceId(value);
      setSyncedLabel(`${b.customerName}: ${b.pickupLocation.split(',')[0]} → ${b.dropLocation.split(',')[0]}`);
      setStops(nextStops);
      handleOptimize(nextStops, mode);
    } else if (value.startsWith('delivery:')) {
      const id = value.slice('delivery:'.length);
      const d = deliveries.find((x) => x.id === id);
      if (!d) return;
      const targetMode = (d.transportMode || 'road') as RouteModality;
      const nextStops = buildStopsFromDelivery(d, bookings);
      if (targetMode !== mode) {
        saveSyncedRoutePayload({
          id: value,
          label: `${d.customerName}: ${d.pickupLocation.split(',')[0]} → ${d.dropLocation.split(',')[0]}`,
          mode: targetMode,
          stops: nextStops,
        });
        const base = targetMode === 'air' ? '/air-route' : targetMode === 'sea' ? '/sea-route' : '/route';
        navigate(`${base}?deliveryId=${encodeURIComponent(d.id)}`);
        return;
      }
      setSearchParams({ deliveryId: d.id });
      setSyncedSourceId(value);
      setSyncedLabel(`${d.customerName}: ${d.pickupLocation.split(',')[0]} → ${d.dropLocation.split(',')[0]}`);
      setStops(nextStops);
      handleOptimize(nextStops, mode);
    }
  };

  const tollData: TollCalculationResult | null = useMemo(() => {
    if (mode !== 'road' || !result || stops.length < 2) return null;
    const origin = stops[0].city || stops[0].address || 'Mumbai';
    const dest = stops[stops.length - 1].city || stops[stops.length - 1].address || 'Pune';
    return TollService.calculateRouteTolls(origin, dest, result.totalDistanceKm, 'tata-1109');
  }, [mode, result, stops]);

  const detectUserLocation = () => {
    if (!navigator.geolocation) return;
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const address = await reverseGeocodeAddress(latitude, longitude);
          setUserLocation({ lat: latitude, lng: longitude, address });
        } catch {
          setUserLocation({ lat: latitude, lng: longitude, address: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` });
        }
        setDetectingLocation(false);
      },
      () => setDetectingLocation(false),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleOptimize = async (targetStops: RouteStop[] = stops, activeMode: RouteModality = mode) => {
    const minStops = activeMode === 'road' ? 1 : 2;
    if (targetStops.length < minStops) {
      setError(`Please add at least ${minStops} waypoint(s).`);
      return;
    }
    if (targetStops.some((s) => !s.address?.trim() && !s.city?.trim())) {
      setError('Please search and select a location for every stop.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (activeMode === 'road') {
        let stopsToRoute = targetStops;
        if (roadPolicy === 'gnn_ppo' && targetStops.length >= 2) {
          try {
            const originNode = {
              id: 'orig',
              address: targetStops[0].address || 'Origin',
              city: targetStops[0].city || 'Mumbai',
              lat: targetStops[0].lat || 19.076,
              lng: targetStops[0].lng || 72.8777,
            };
            const stopNodes = targetStops.slice(1).map((s, idx) => ({
              id: s.id || `stop-${idx}`,
              address: s.address || `Stop ${idx + 1}`,
              city: s.city || 'City',
              lat: s.lat || 18.5204 + idx * 0.1,
              lng: s.lng || 73.8567 + idx * 0.1,
            }));
            const aiOpt = await ApiClient.optimizeRoute(originNode, stopNodes, 'gnn_ppo');
            setAiResult(aiOpt);
            if (aiOpt?.optimized_stops?.length) {
              const reordered: RouteStop[] = [targetStops[0]];
              for (const optStop of aiOpt.optimized_stops) {
                const matched = targetStops
                  .slice(1)
                  .find((s) => s.id === optStop.id || s.city.toLowerCase().includes(optStop.city.toLowerCase()));
                if (matched) reordered.push(matched);
              }
              for (const s of targetStops.slice(1)) {
                if (!reordered.some((rs) => rs.id === s.id)) reordered.push(s);
              }
              stopsToRoute = reordered;
            }
          } catch {
            // Fall back to OSRM client optimizer
          }
        }
        const res = await optimizeRoute('Start', stopsToRoute, roadPolicy === 'gnn_ppo' ? 'fastest' : roadPolicy);
        setResult(res);
      } else if (activeMode === 'air') {
        const res = await optimizeAirRoute(targetStops, airPolicy);
        const midIdx = Math.floor(res.stops.length / 2);
        const liveWind = await getJetStreamData(res.stops[midIdx].lat!, res.stops[midIdx].lng!);
        const bearing = calculateBearing(
          [res.stops[0].lat!, res.stops[0].lng!],
          [res.stops[res.stops.length - 1].lat!, res.stops[res.stops.length - 1].lng!]
        );
        const rad = (liveWind.direction - bearing) * (Math.PI / 180);
        const tailwindKmh = Math.round(liveWind.speed * Math.cos(rad));
        setWindData({ tailwind: tailwindKmh, speed: liveWind.speed, direction: liveWind.direction });
        const effectiveSpeed = Math.max(500, 880 + tailwindKmh);
        const fuelRate = airPolicy === 'eco' ? Math.max(8.0, 10.0 - tailwindKmh / 100) : 11.5;
        setResult({
          ...res,
          totalDurationMins: Math.round((res.totalDistanceKm / effectiveSpeed) * 60),
          fuelRequirement: Math.round(res.totalDistanceKm * fuelRate),
        } as RouteResult);
      } else {
        const res = await optimizeSeaRoute(targetStops, seaPolicy);
        const speedKnots = seaPolicy === 'express' ? 22 : seaPolicy === 'heavy' ? 14 : 18;
        const speedKmh = speedKnots * 1.852;
        const fuelPerKm = seaPolicy === 'heavy' ? 240 : seaPolicy === 'express' ? 210 : 180;
        setResult({
          ...res,
          totalDurationMins: Math.round((res.totalDistanceKm / speedKmh) * 60),
          fuelRequirement: Math.round((res.totalDistanceKm * fuelPerKm) / 1000),
        } as RouteResult);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to optimize route.');
    } finally {
      setLoading(false);
    }
  };

  const switchModality = (next: RouteModality) => {
    navigate(next === 'air' ? '/air-route' : next === 'sea' ? '/sea-route' : '/route');
  };

  const addStop = () => setStops([...stops, { id: Date.now().toString(), address: '', city: '' }]);
  const deleteStop = (idx: number) => setStops(stops.filter((_, i) => i !== idx));

  return (
    <div className="max-w-6xl mx-auto p-4 py-6 space-y-6">
      {/* Header & Modality Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            {mode === 'air' ? (
              <Plane className="w-6 h-6 text-blue-500" />
            ) : mode === 'sea' ? (
              <Anchor className="w-6 h-6 text-cyan-500" />
            ) : (
              <Navigation className="w-6 h-6 text-brand-500" />
            )}
            {mode === 'air' ? 'Global Air Route Optimizer' : mode === 'sea' ? 'Maritime Route Intelligence' : 'Intelligent Road Route Planning'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {mode === 'air'
              ? 'Great-circle geodesic corridors with live Open-Meteo 250hPa jet-stream vectors'
              : mode === 'sea'
                ? 'Offline Eurostat maritime shipping lanes via searoute-ts'
                : 'GNN + PPO sequencing with OSRM road geometry & NHAI FASTag toll matrix'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 self-start">
          {([
            { id: 'road', label: 'Road', icon: Truck },
            { id: 'air', label: 'Air', icon: Plane },
            { id: 'sea', label: 'Sea', icon: Waves },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => switchModality(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                mode === id ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Customer Order / Delivery Sync Bar */}
      <div className="bg-white dark:bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-500 shrink-0">
            <RouteIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-500">
              Live Customer Route Sync
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {syncedLabel
                ? `Showing customer From → To: ${syncedLabel}`
                : bookings.length === 0 && deliveries.length === 0
                  ? 'No customer orders placed yet — showing sample corridor until an order arrives.'
                  : 'Select a customer order or active delivery to plot & optimize its exact From → To corridor.'}
            </p>
          </div>
        </div>

        <select
          value={syncedSourceId}
          onChange={(e) => handleSelectSyncedSource(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 min-w-[260px]"
        >
          <option value="">Sample Route ({mode.toUpperCase()} Default)</option>
          {syncedSourceId.startsWith('batch-') && syncedLabel && (
            <option value={syncedSourceId}>Synced Batch: {syncedLabel}</option>
          )}
          {bookings.length > 0 && (
            <optgroup label="Customer Orders (Bookings)">
              {bookings.map((b) => (
                <option key={b.id} value={`booking:${b.id}`}>
                  [{(b.transportMode || 'road').toUpperCase()} · {b.status}] {b.customerName}: {b.pickupLocation.split(',')[0]} → {b.dropLocation.split(',')[0]}
                </option>
              ))}
            </optgroup>
          )}
          {deliveries.length > 0 && (
            <optgroup label="Active / Dispatched Deliveries">
              {deliveries.map((d) => (
                <option key={d.id} value={`delivery:${d.id}`}>
                  [{(d.transportMode || 'road').toUpperCase()} · {d.status}] {d.customerName}: {d.pickupLocation.split(',')[0]} → {d.dropLocation.split(',')[0]}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {/* Per-Customer Route Optimization Board (Individual route per customer) */}
      {bookings.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-500" />
                Individual Customer Route Optimizations ({bookings.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Each customer order has its own computed corridor, distance, ETA &amp; policy cost. Click any customer card to inspect on the map.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllModesBoard((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {showAllModesBoard ? 'Showing All Modes' : `Only ${mode.toUpperCase()}`}
              </button>
              <button
                type="button"
                disabled={optimizingAllCustomers}
                onClick={() => optimizeAllCustomerBookings(true)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                {optimizingAllCustomers ? 'Updating...' : 'Re-Optimize All'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {bookings
              .filter((b) => showAllModesBoard || (b.transportMode || 'road') === mode)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
              .map((b) => {
                const bMode = (b.transportMode || 'road') as RouteModality;
                const activePolicy = bMode === 'air' ? airPolicy : bMode === 'sea' ? seaPolicy : roadPolicy;
                const summary = customerRouteMap[`${b.id}:${bMode}:${activePolicy}`];
                const isActive = syncedSourceId === `booking:${b.id}`;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectSyncedSource(`booking:${b.id}`)}
                    className={`text-left p-3 rounded-xl border transition space-y-1.5 ${
                      isActive
                        ? 'bg-indigo-600/15 border-indigo-500 ring-1 ring-indigo-500'
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-indigo-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{b.customerName}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 border border-indigo-500/20">
                          {bMode}
                        </span>
                        <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500">
                          {b.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                      {b.pickupLocation.split(',')[0]} → {b.dropLocation.split(',')[0]}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                      {summary ? (
                        <>
                          <span className="font-mono font-semibold text-brand-500">
                            {summary.distanceKm} km · {Math.round(summary.durationMins)}m
                          </span>
                          <span className="font-semibold text-emerald-500">
                            ₹{summary.costInr.toLocaleString('en-IN')} · {summary.algorithmLabel}
                          </span>
                        </>
                      ) : (
                        <span>Calculating optimized route...</span>
                      )}
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Policy Pills */}
      <div className="flex flex-wrap gap-2">
        {mode === 'road' &&
          (['gnn_ppo', 'fastest', 'eco'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setRoadPolicy(p)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
                roadPolicy === p
                  ? 'bg-brand-600 border-brand-500 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {p === 'gnn_ppo' && <Cpu className="w-3.5 h-3.5" />}
              {p === 'gnn_ppo' ? 'GNN + PPO AI Policy' : p === 'fastest' ? 'Fastest (OSRM)' : 'Eco Route'}
            </button>
          ))}
        {mode === 'air' &&
          (['fastest', 'eco'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setAirPolicy(p)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border ${
                airPolicy === p
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {p}
            </button>
          ))}
        {mode === 'sea' &&
          (['express', 'eco', 'heavy'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setSeaPolicy(p)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border ${
                seaPolicy === p
                  ? 'bg-cyan-600 border-cyan-500 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {p}
            </button>
          ))}
      </div>

      {aiResult && mode === 'road' && roadPolicy === 'gnn_ppo' && (
        <div className="p-4 bg-gradient-to-r from-purple-900/40 to-indigo-900/40 border border-purple-500/40 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Cpu className="w-6 h-6 text-purple-400" />
            <div>
              <p className="text-sm font-bold text-white">GNN Corridor & PPO Optimization Active</p>
              <p className="text-xs text-purple-200">
                Predicted Transit Distance: {aiResult.total_distance_km} km | Est. Transport Cost: ₹{aiResult.estimated_cost_inr.toLocaleString()}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-purple-500/20 border border-purple-400/40 rounded-full text-xs font-extrabold text-purple-300">
            {aiResult.improvement_vs_baseline_pct > 0 ? `+${aiResult.improvement_vs_baseline_pct}% AI Gain` : 'Optimal Route'}
          </span>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-xl flex items-center gap-3 text-red-600 dark:text-red-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <p className="font-medium flex-1">{error}</p>
          <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Waypoints Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-900 dark:text-white">
                {mode === 'air' ? 'Flight Leg Sequence' : mode === 'sea' ? 'Vessel Port Calls' : 'Delivery Stops'}
              </h2>
              <div className="flex items-center gap-2">
                {mode === 'road' && userLocation && (
                  <button
                    onClick={() =>
                      setStops([
                        {
                          id: Date.now().toString(),
                          address: userLocation.address,
                          city: userLocation.address.split(',').slice(-2).join(',').trim() || 'Current Location',
                          lat: userLocation.lat,
                          lng: userLocation.lng,
                        },
                        ...stops,
                      ])
                    }
                    className="flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-200"
                  >
                    <Locate className="w-3.5 h-3.5" /> Use GPS
                  </button>
                )}
                <button
                  onClick={addStop}
                  className="p-1.5 bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 rounded-lg border border-brand-500/20"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mode === 'road' && detectingLocation && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-2.5 text-xs text-blue-700 dark:text-blue-300">
                Detecting your GPS location...
              </div>
            )}

            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1 custom-scrollbar">
              {stops.map((stop, idx) => (
                <div key={stop.id} className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      {mode === 'air' ? `Waypoint ${idx + 1}` : mode === 'sea' ? `Port Call ${idx + 1}` : `Stop ${idx + 1}`}
                    </span>
                    {stops.length > (mode === 'road' ? 1 : 2) && (
                      <button onClick={() => deleteStop(idx)} className="text-slate-400 hover:text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <LocationAutocomplete
                    value={stop.address}
                    onChange={(address, city, lat, lng) => {
                      const next = [...stops];
                      next[idx] = { ...next[idx], address, city, lat, lng };
                      setStops(next);
                    }}
                    placeholder={mode === 'air' ? 'Search Airport or City...' : mode === 'sea' ? 'Search Port or City...' : 'Search address, city...'}
                    global={true}
                    category={mode === 'air' ? 'airport' : mode === 'sea' ? 'port' : 'any'}
                  />
                  {stop.city && (
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 truncate">
                      {mode === 'sea' ? <Compass className="w-3 h-3 text-cyan-500" /> : <MapPin className="w-3 h-3 text-brand-500" />}
                      {stop.city}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={() => handleOptimize(stops, mode)}
              disabled={loading}
              className="w-full bg-brand-600 hover:bg-brand-700 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <Zap className="w-4 h-4 animate-pulse" /> : <Navigation className="w-4 h-4" />}
              {loading ? 'Optimizing...' : 'Generate Optimal Route'}
            </button>
          </div>

          {mode === 'air' && (
            <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/20 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Wind className="w-4 h-4 text-indigo-500" />
                <h3 className="font-bold text-sm">Jet Stream Conditions</h3>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Tailwind Factor</span>
                <span className={`font-mono font-bold ${(windData?.tailwind || 0) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                  {(windData?.tailwind || 0) >= 0 ? '+' : ''}{windData?.tailwind || 0} km/h
                </span>
              </div>
              <p className="text-[10px] text-slate-500">
                {windData ? `Wind from ${windData.direction}° at ${windData.speed} km/h (250 hPa cruise).` : 'Open-Meteo cruise wind telemetry ready.'}
              </p>
            </div>
          )}

          {mode === 'sea' && (
            <div className="bg-white dark:bg-slate-900 border border-cyan-200 dark:border-cyan-500/20 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Waves className="w-4 h-4 text-cyan-500" />
                <h3 className="font-bold text-sm">Maritime Corridor Status</h3>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Significant Wave Height</span>
                <span className="font-mono font-bold text-cyan-500">1.2m</span>
              </div>
            </div>
          )}
        </div>

        {/* Main Map & Telemetry */}
        <div className="lg:col-span-8 space-y-5">
          {result ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-900 text-white p-4 rounded-xl">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">Total Distance</p>
                  <p className="text-xl font-bold">{result.totalDistanceKm.toFixed(mode === 'road' ? 1 : 0)} km</p>
                </div>
                <div className="bg-slate-900 text-white p-4 rounded-xl">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">Est. Transit Time</p>
                  <p className="text-xl font-bold">
                    {mode === 'sea'
                      ? `${Math.floor(result.totalDurationMins / 1440)}D ${Math.floor((result.totalDurationMins % 1440) / 60)}H`
                      : `${Math.floor(result.totalDurationMins / 60)}h ${result.totalDurationMins % 60}m`}
                  </p>
                </div>
                {mode !== 'road' && (
                  <>
                    <div className="bg-slate-900 text-white p-4 rounded-xl">
                      <p className="text-slate-400 text-[10px] uppercase font-bold">Fuel Est.</p>
                      <p className="text-xl font-bold text-amber-400">
                        {((result as any).fuelRequirement ?? 0).toLocaleString()} {mode === 'air' ? 'L' : 'MT'}
                      </p>
                    </div>
                    <div className="bg-slate-900 text-white p-4 rounded-xl">
                      <p className="text-slate-400 text-[10px] uppercase font-bold">Stability Index</p>
                      <p className="text-xl font-bold text-emerald-400">{mode === 'air' ? '99.4%' : '94.8%'}</p>
                    </div>
                  </>
                )}
              </div>

              {mode === 'road' && tollData && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-emerald-500" />
                      <div>
                        <h4 className="font-bold text-sm">NHAI FASTag & Toll Expense</h4>
                        <p className="text-xs text-slate-500">
                          {tollData.tollPlazaCount} Plazas · {tollData.highwayCorridors.join(', ')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase text-slate-400 font-semibold">FASTag Deductible</p>
                      <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        ₹ {tollData.totalTollCostInr.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                      <span className="text-[10px] text-slate-400 block">Cash Penalty Avoided</span>
                      <span className="font-bold font-mono">+₹ {tollData.fastagSavingsInr.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                      <span className="text-[10px] text-slate-400 block">Avg Toll / KM</span>
                      <span className="font-bold font-mono">₹ {tollData.costPerKmInr}/km</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                      <span className="text-[10px] text-slate-400 block">FASTag Mode</span>
                      <span className="font-bold text-emerald-600 inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Auto</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
                <RouteMap
                  stops={result.stops}
                  geometry={result.overviewPolyline}
                  geometryPointCount={result.geometryPointCount}
                />
              </div>

              {result.hubSequence && result.hubSequence.length > 0 && (
                <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-700 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-300">
                    <RouteIcon className="w-4 h-4 text-brand-400" />
                    {result.sequenceAlgorithm || 'Optimized Corridor Sequence'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {result.hubSequence.map((node, i) => (
                      <React.Fragment key={i}>
                        <span className="text-[10px] bg-slate-800 px-2 py-1 rounded border border-slate-600">{node}</span>
                        {i < result.hubSequence!.length - 1 && <span className="text-slate-500 text-xs">→</span>}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="h-full bg-slate-100 dark:bg-slate-900/40 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 min-h-[450px]">
              <Search className="w-12 h-12 mb-3 opacity-50" />
              <p className="text-sm">Select waypoints to generate an optimized route.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
