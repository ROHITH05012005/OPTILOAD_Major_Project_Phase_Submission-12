import { ApiClient } from './apiClient';
import { BookingRequest, DeliveryData, DeliveryPriority, DriverData, TransportModality } from './auth';
import { AIRCRAFT_OPTIONS, TRUCK_OPTIONS, VESSEL_OPTIONS } from '../constants';
import { runHybridOptimization } from './hybridOptimizer';
import { packCargo, PackingMode } from './packer';
import { optimizeAirRoute, optimizeRoute, optimizeSeaRoute } from './routing';
import { Item, LoadResult, RouteStop, Truck } from '../types';

export interface CustomerEtaRecommendation {
  distanceKm: number;
  baseTransitMinutes: number;
  transitDurationLabel: string;
  delayBufferMinutes: number;
  queueWaitMinutes: number;
  totalEstimatedMinutes: number;
  recommendedDeliveryIso: string;
  recommendedWindowLabel: string;
  availableDriversCount: number;
  totalDriversCount: number;
  activeQueueCount: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  engineNote: string;
  updatedAtLabel: string;
}

export interface VehicleFitEvaluation {
  vehicle: Truck;
  placedCount: number;
  unplacedCount: number;
  totalItemsCount: number;
  volumeUtilization: number;
  weightUtilization: number;
  lifoScore: number;
  fitsAll: boolean;
  estimatedCostInr: number;
  dispatchScore: number;
  loadResult: LoadResult;
}

export interface DispatchRecommendation {
  bookings: BookingRequest[];
  combinedItems: Item[];
  totalWeightKg: number;
  recommendedVehicle: Truck;
  vehicleEvaluations: VehicleFitEvaluation[];
  recommendedDriver: DriverData | null;
  anyDriverFitsAll: boolean;
  fleetConstraintWarning?: string;
  driverCandidates: Array<{
    driver: DriverData;
    truckId: string | null;
    truckName: string;
    maxWeightKg: number;
    fitsAllCargo: boolean;
    placedCount: number;
    totalItemsCount: number;
    volumeUtilization: number;
    weightUtilization: number;
    lifoScore: number;
    overflowReason?: string;
    activeTrips: number;
    distanceToPickupKm: number;
    availabilityStatus: 'available' | 'busy' | 'offline';
    score: number;
    reason: string;
  }>;
  routeSummary: string;
  estimatedDistanceKm: number;
  estimatedTransitMinutes: number;
  estimatedCostInr: number;
  batchSavingsPct: number;
  aiSelectionReason: string;
  aiAlgorithmUsed: string;
  optimizedStopOrder: string[];
  lifoScore: number;
  volumeUtilization: number;
  weightUtilization: number;
}

export interface ConsolidationCluster {
  id: string;
  mode: TransportModality;
  label: string;
  bookings: BookingRequest[];
  totalWeightKg: number;
  pickupWindowLabel: string;
  estimatedSavingsPct: number;
  driverFitSummary: string;
  corridorReason: string;
}

const CUSTOMER_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDurationShort(mins: number): string {
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const remMins = Math.round(mins % 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${remMins}m`;
  return `${remMins}m`;
}

export function extractBookingWeightKg(items: any[]): number {
  if (!items || items.length === 0) return 150;
  const total = items.reduce((sum, it) => {
    const qty = Number(it.quantity ?? it.Quantity ?? 1) || 1;
    const wt = Number(it.weight ?? it.Weight ?? it.weight_kg ?? 25) || 25;
    return sum + qty * wt;
  }, 0);
  return Math.max(10, Math.round(total));
}

export function extractBookingVolumeM3(items: any[]): number {
  if (!items || items.length === 0) return 0.25;
  const totalCm3 = items.reduce((sum, it) => {
    const dims = it.dimensions || {};
    const l = Number(dims.length ?? it.length ?? it.Length ?? it.length_cm ?? 60) || 60;
    const w = Number(dims.width ?? it.width ?? it.Width ?? it.width_cm ?? 50) || 50;
    const h = Number(dims.height ?? it.height ?? it.Height ?? it.height_cm ?? 40) || 40;
    const qty = Math.max(1, Number(it.quantity ?? it.Quantity ?? 1) || 1);
    return sum + l * w * h * qty;
  }, 0);
  return totalCm3 / 1_000_000;
}

/**
 * Converts a booking's manual or Excel cargo entries into normalized 3D Item[]
 * tagged with destination city and distinct customer color for LIFO packing.
 */
export function normalizeBookingItems(booking: BookingRequest, customerIdx = 0): Item[] {
  const rawItems = booking.items || [];
  const dropCity = (booking.dropLocation || '').split(',')[0].trim() || 'Destination';
  const color = CUSTOMER_PALETTE[customerIdx % CUSTOMER_PALETTE.length];

  if (rawItems.length === 0) {
    return [
      {
        id: `${booking.id}-default`,
        name: `${booking.customerName} Cargo`,
        quantity: 1,
        dimensions: { length: 80, width: 60, height: 60 },
        weight: 150,
        color,
        isFragile: false,
        isStackable: true,
        city: dropCity,
      },
    ];
  }

  return rawItems.map((it, idx) => {
    const dims = it.dimensions || {};
    const length = Number(dims.length ?? it.length ?? it.Length ?? it.length_cm ?? 60) || 60;
    const width = Number(dims.width ?? it.width ?? it.Width ?? it.width_cm ?? 50) || 50;
    const height = Number(dims.height ?? it.height ?? it.Height ?? it.height_cm ?? 40) || 40;
    const weight = Number(it.weight ?? it.Weight ?? it.weight_kg ?? 30) || 30;
    const quantity = Math.max(1, Number(it.quantity ?? it.Quantity ?? 1) || 1);
    const name = String(it.name ?? it.Name ?? it.item ?? `Cargo ${idx + 1}`);
    const fragile = Boolean(it.isFragile ?? it.fragile ?? it.Fragile ?? false);
    const stackable = it.isStackable !== undefined ? Boolean(it.isStackable) : it.stackable !== undefined ? Boolean(it.stackable) : !fragile;

    return {
      id: `${booking.id}-${idx}-${Date.now()}`,
      name: `[${booking.customerName.split(' ')[0]}] ${name}`,
      quantity,
      dimensions: { length, width, height },
      weight,
      color,
      isFragile: fragile,
      isStackable: stackable,
      city: dropCity,
    };
  });
}

/**
 * Finds groups of >= 2 pending customer orders sharing the same transport mode and
 * compatible directional/geographic corridors so Admin can consolidate them in 1 click.
 */
export function findConsolidationClusters(
  pendingBookings: BookingRequest[],
  drivers: DriverData[] = [],
  deliveries: DeliveryData[] = []
): ConsolidationCluster[] {
  const byMode: Record<TransportModality, BookingRequest[]> = { road: [], air: [], sea: [] };
  for (const b of pendingBookings) {
    if (b.status !== 'pending') continue;
    const m = (b.transportMode || 'road') as TransportModality;
    byMode[m].push(b);
  }

  // Compute max available/registered driver truck bounds so LTL batches fit a real driver truck
  const driverTrucks = drivers
    .filter((d) => (d.availabilityStatus || 'available') !== 'offline' && Boolean(d.truckId))
    .map((d) => ({
      driver: d,
      truck: TRUCK_OPTIONS.find((t) => t.id === d.truckId),
    }))
    .filter((x): x is { driver: DriverData; truck: Truck } => Boolean(x.truck));

  const maxFleetWeightKg =
    driverTrucks.length > 0 ? Math.max(...driverTrucks.map((x) => x.truck.maxWeight)) : Infinity;
  const maxFleetVolumeM3 =
    driverTrucks.length > 0
      ? Math.max(
          ...driverTrucks.map(
            (x) => (x.truck.dimensions.length * x.truck.dimensions.width * x.truck.dimensions.height) / 1_000_000
          )
        )
      : Infinity;

  const clusters: ConsolidationCluster[] = [];

  (['road', 'air', 'sea'] as TransportModality[]).forEach((mode) => {
    const pool = byMode[mode];
    if (pool.length < 2) return;

    const visited = new Set<string>();
    for (let i = 0; i < pool.length; i++) {
      if (visited.has(pool[i].id)) continue;
      const anchor = pool[i];
      const group: BookingRequest[] = [anchor];
      visited.add(anchor.id);
      let runningWeightKg = extractBookingWeightKg(anchor.items || []);
      let runningVolumeM3 = extractBookingVolumeM3(anchor.items || []);

      const aPickLat = anchor.pickupCoords?.lat;
      const aPickLng = anchor.pickupCoords?.lng;
      const aDropLat = anchor.dropCoords?.lat;
      const aDropLng = anchor.dropCoords?.lng;
      const aPickCity = (anchor.pickupLocation || '').split(',')[0].trim().toLowerCase();
      const aDropCity = (anchor.dropLocation || '').split(',')[0].trim().toLowerCase();

      for (let j = i + 1; j < pool.length; j++) {
        if (visited.has(pool[j].id)) continue;
        const cand = pool[j];

        const candWeightKg = extractBookingWeightKg(cand.items || []);
        const candVolumeM3 = extractBookingVolumeM3(cand.items || []);
        if (
          mode === 'road' &&
          driverTrucks.length > 0 &&
          (runningWeightKg + candWeightKg > maxFleetWeightKg ||
            runningVolumeM3 + candVolumeM3 > maxFleetVolumeM3 * 0.9)
        ) {
          continue;
        }

        // Swiggy/Zomato time-window compatibility check
        const aTimeMs = anchor.scheduledTime ? new Date(anchor.scheduledTime).getTime() : NaN;
        const cTimeMs = cand.scheduledTime ? new Date(cand.scheduledTime).getTime() : NaN;
        const isExpressBatch = anchor.deliveryPriority === 'express' || cand.deliveryPriority === 'express';
        const maxGapHours = isExpressBatch ? 2 : mode === 'sea' ? 24 : mode === 'air' ? 6 : 5;
        if (!isNaN(aTimeMs) && !isNaN(cTimeMs)) {
          const gapHours = Math.abs(aTimeMs - cTimeMs) / (1000 * 60 * 60);
          if (gapHours > maxGapHours) continue;
        }

        const cPickCity = (cand.pickupLocation || '').split(',')[0].trim().toLowerCase();
        const cDropCity = (cand.dropLocation || '').split(',')[0].trim().toLowerCase();
        let compatible = aPickCity === cPickCity || aDropCity === cDropCity;

        if (
          !compatible &&
          aPickLat !== undefined &&
          aPickLng !== undefined &&
          aDropLat !== undefined &&
          aDropLng !== undefined &&
          cand.pickupCoords &&
          cand.dropCoords
        ) {
          const pickupDist = haversineKm(aPickLat, aPickLng, cand.pickupCoords.lat, cand.pickupCoords.lng);
          const dropDist = haversineKm(aDropLat, aDropLng, cand.dropCoords.lat, cand.dropCoords.lng);

          // Directional vector similarity (same heading corridor)
          const v1Lat = aDropLat - aPickLat;
          const v1Lng = aDropLng - aPickLng;
          const v2Lat = cand.dropCoords.lat - cand.pickupCoords.lat;
          const v2Lng = cand.dropCoords.lng - cand.pickupCoords.lng;
          const mag1 = Math.hypot(v1Lat, v1Lng) || 1;
          const mag2 = Math.hypot(v2Lat, v2Lng) || 1;
          const cosSim = (v1Lat * v2Lat + v1Lng * v2Lng) / (mag1 * mag2);

          if ((pickupDist <= 200 && cosSim >= 0.65) || dropDist <= 180) {
            compatible = true;
          }
        }

        if (compatible) {
          group.push(cand);
          visited.add(cand.id);
          runningWeightKg += candWeightKg;
          runningVolumeM3 += candVolumeM3;
        }
      }

      if (group.length >= 2) {
        const totalWeightKg = group.reduce((s, b) => s + extractBookingWeightKg(b.items || []), 0);
        const validTimes = group
          .map((b) => new Date(b.scheduledTime).getTime())
          .filter((ms) => !isNaN(ms))
          .sort((a, b) => a - b);
        const fmt = (ms: number) =>
          new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        const pickupWindowLabel =
          validTimes.length >= 2
            ? `${fmt(validTimes[0])} – ${fmt(validTimes[validTimes.length - 1])}`
            : validTimes.length === 1
              ? fmt(validTimes[0])
              : 'Aligned window';
        const estimatedSavingsPct = Math.min(42, 16 + (group.length - 1) * 11);

        const activeTripSet = new Set(
          deliveries
            .filter((d) => !['completed', 'delivered', 'cancelled'].includes(d.status))
            .map((d) => d.assignedDriverId)
        );
        const capableDrivers = driverTrucks.filter(
          (x) =>
            x.truck.maxWeight >= totalWeightKg &&
            (x.truck.dimensions.length * x.truck.dimensions.width * x.truck.dimensions.height) / 1_000_000 >=
              runningVolumeM3
        );
        const readyCapable = capableDrivers.filter(
          (x) => (x.driver.availabilityStatus || 'available') === 'available' && !activeTripSet.has(x.driver.id)
        );
        const driverFitSummary =
          drivers.length === 0
            ? 'No drivers registered yet'
            : capableDrivers.length === 0
              ? 'Exceeds single driver truck capacity — inspect before dispatch'
              : `${readyCapable.length || capableDrivers.length} driver(s) with compatible truck capacity (${capableDrivers[0].truck.name})`;

        clusters.push({
          id: `cluster-${mode}-${anchor.id}`,
          mode,
          label: `${group.length} ${mode.toUpperCase()} Orders · ${anchor.pickupLocation.split(',')[0]} → ${anchor.dropLocation.split(',')[0]} Corridor`,
          bookings: group,
          totalWeightKg,
          pickupWindowLabel,
          estimatedSavingsPct,
          driverFitSummary,
          corridorReason: 'Matched pickup window, shared hub / highway heading & cargo capacity',
        });
      }
    }
  });

  return clusters;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms)),
  ]);
}

/**
 * Customer-side dynamic AI Delivery Time Recommendation.
 */
export async function estimateCustomerDeliveryWindow(params: {
  mode: TransportModality;
  deliveryPriority?: DeliveryPriority;
  pickup: { address: string; city: string; lat: number; lng: number };
  drop: { address: string; city: string; lat: number; lng: number };
  pickupTimeIso?: string;
  totalWeightKg: number;
  drivers: DriverData[];
  deliveries: DeliveryData[];
}): Promise<CustomerEtaRecommendation> {
  const { mode, deliveryPriority = 'balanced', pickup, drop, pickupTimeIso, totalWeightKg, drivers, deliveries } = params;

  const stops: RouteStop[] = [
    { id: 'pickup', address: pickup.address, city: pickup.city, lat: pickup.lat, lng: pickup.lng },
    { id: 'drop', address: drop.address, city: drop.city, lat: drop.lat, lng: drop.lng },
  ];

  let distanceKm = Math.max(5, Math.round(haversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng) * 10) / 10);
  let baseTransitMinutes = Math.round((distanceKm / 55) * 60);

  try {
    if (mode === 'road') {
      const res = await withTimeout(optimizeRoute(pickup.address, stops, 'fastest'), 4500);
      distanceKm = res.totalDistanceKm || distanceKm;
      baseTransitMinutes = res.totalDurationMins || baseTransitMinutes;
    } else if (mode === 'air') {
      const res = await withTimeout(optimizeAirRoute(stops, 'eco'), 4500);
      distanceKm = res.totalDistanceKm || distanceKm;
      baseTransitMinutes = Math.round((distanceKm / 820) * 60) + 120;
    } else {
      const res = await withTimeout(optimizeSeaRoute(stops, 'eco'), 4500);
      distanceKm = res.totalDistanceKm || distanceKm;
      baseTransitMinutes = Math.round((distanceKm / (18 * 1.852)) * 60) + 360;
    }
  } catch {
    if (mode === 'road') {
      distanceKm = Math.round(distanceKm * 1.18 * 10) / 10; // Realistic highway winding factor
      baseTransitMinutes = Math.round((distanceKm / 52) * 60);
    } else if (mode === 'air') {
      baseTransitMinutes = Math.round((distanceKm / 820) * 60) + 120;
    } else {
      distanceKm = Math.round(distanceKm * 1.25 * 10) / 10;
      baseTransitMinutes = Math.round((distanceKm / (18 * 1.852)) * 60) + 360;
    }
  }

  const activeDeliveries = deliveries.filter((d) => !['completed', 'delivered', 'cancelled'].includes(d.status));
  const pendingQueue = deliveries.filter((d) => d.status === 'pending').length;

  const availableDrivers = drivers.filter((d) => {
    const status = d.availabilityStatus || 'available';
    if (status !== 'available') return false;
    const assignedActive = activeDeliveries.filter((del) => del.assignedDriverId === d.id).length;
    return assignedActive === 0;
  });

  const nonOfflineDrivers = drivers.filter((d) => (d.availabilityStatus || 'available') !== 'offline');
  const baseQueueWait =
    availableDrivers.length > 0
      ? 45 + pendingQueue * 15
      : nonOfflineDrivers.length > 0
        ? 180 + activeDeliveries.length * 45
        : 480;
  const queueWaitMinutes =
    deliveryPriority === 'express'
      ? Math.max(20, Math.round(baseQueueWait * 0.55))
      : deliveryPriority === 'economy'
        ? baseQueueWait + 35
        : baseQueueWait;

  let delayBufferMinutes = Math.round(distanceKm * 0.04 + (mode === 'road' ? 15 : 10));
  let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  let engineNote = 'Route physics + live fleet availability';

  try {
    const pred = await withTimeout(
      ApiClient.predictDelay({
        distance_km: Math.max(1, distanceKm),
        traffic_level: mode === 'road' ? 1.25 : 1.0,
        weather_impact: 0.1,
        number_of_stops: Math.max(1, 1 + Math.min(3, pendingQueue)),
        cargo_weight_kg: Math.max(50, totalWeightKg),
        is_fragile: false,
      }),
      3000
    );
    const rawDelay = Math.max(5, Math.round(pred.predicted_delay_minutes));
    delayBufferMinutes =
      mode === 'air'
        ? Math.max(15, Math.round(rawDelay * 0.45))
        : mode === 'sea'
          ? Math.max(30, Math.round(rawDelay * 1.4))
          : rawDelay;
    riskLevel = mode === 'air' && pred.risk_level === 'HIGH' ? 'MEDIUM' : pred.risk_level;
    engineNote = `${pred.model_name} + Live Fleet Status`;
  } catch {
    if (availableDrivers.length === 0) riskLevel = 'MEDIUM';
  }

  const parsedPickupMs = pickupTimeIso ? new Date(pickupTimeIso).getTime() : NaN;
  const pickupStartMs = !isNaN(parsedPickupMs) ? Math.max(Date.now(), parsedPickupMs) : Date.now();
  const totalEstimatedMinutes = Math.max(45, baseTransitMinutes + delayBufferMinutes + queueWaitMinutes);
  const etaDate = new Date(pickupStartMs + totalEstimatedMinutes * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const recommendedDeliveryIso = `${etaDate.getFullYear()}-${pad(etaDate.getMonth() + 1)}-${pad(etaDate.getDate())}T${pad(etaDate.getHours())}:${pad(etaDate.getMinutes())}`;

  const recommendedWindowLabel = `${etaDate.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })}, ${etaDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (~${formatDurationShort(totalEstimatedMinutes)})`;

  return {
    distanceKm: Math.round(distanceKm * 10) / 10,
    baseTransitMinutes,
    transitDurationLabel: formatDurationShort(baseTransitMinutes),
    delayBufferMinutes,
    queueWaitMinutes,
    totalEstimatedMinutes,
    recommendedDeliveryIso,
    recommendedWindowLabel,
    availableDriversCount: availableDrivers.length,
    totalDriversCount: drivers.length,
    activeQueueCount: activeDeliveries.length,
    riskLevel,
    engineNote,
    updatedAtLabel: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
}

/**
 * Single-order OR Multi-Customer LTL Consolidated Dispatch Recommender:
 * 1. Combines all selected customers' items (3D dimensions + weight + stop city)
 * 2. Evaluates vehicles smallest-to-largest using Hybrid LIFO + 3D Packer to find the Optimal Truck
 * 3. Optimizes the multi-stop corridor sequence via GNN + PPO (with Haversine/OSRM fallback)
 * 4. Ranks available drivers by availability, capacity fit, truck match, and proximity
 */
export async function recommendConsolidatedBatchDispatch(params: {
  bookings: BookingRequest[];
  drivers: DriverData[];
  deliveries: DeliveryData[];
}): Promise<DispatchRecommendation> {
  const { bookings, drivers, deliveries } = params;
  const primary = bookings[0];
  const mode = (primary.transportMode || 'road') as TransportModality;
  const packingMode: PackingMode = mode === 'air' ? 'air' : mode === 'sea' ? 'sea' : 'truck';

  const combinedItems: Item[] = bookings.flatMap((b, idx) => normalizeBookingItems(b, idx));
  const totalItemsCount = combinedItems.reduce((s, it) => s + (it.quantity || 1), 0);
  const totalWeightKg = combinedItems.reduce((s, it) => s + (it.weight || 0) * (it.quantity || 1), 0);

  // Build unique drop stops across all pooled bookings
  const stops: RouteStop[] = [];
  bookings.forEach((b, idx) => {
    const city = (b.dropLocation || '').split(',')[0].trim() || `Stop ${idx + 1}`;
    if (!stops.some((s) => s.city.toLowerCase() === city.toLowerCase())) {
      stops.push({
        id: `drop-${b.id}`,
        address: b.dropLocation,
        city,
        lat: b.dropCoords?.lat,
        lng: b.dropCoords?.lng,
      });
    }
  });

  // Route optimization across pickups & drops first so distance feeds vehicle cost scoring
  const pickupLat = primary.pickupCoords?.lat ?? 19.076;
  const pickupLng = primary.pickupCoords?.lng ?? 72.8777;
  const lastBooking = bookings[bookings.length - 1];
  const dropLat = lastBooking.dropCoords?.lat ?? 18.5204;
  const dropLng = lastBooking.dropCoords?.lng ?? 73.8567;

  let estimatedDistanceKm = bookings.reduce((s, b) => s + (b.distanceKm || 0), 0);
  if (estimatedDistanceKm <= 0) {
    estimatedDistanceKm = Math.round(haversineKm(pickupLat, pickupLng, dropLat, dropLng));
  }
  let estimatedTransitMinutes = Math.round((estimatedDistanceKm / 55) * 60);
  let aiAlgorithmUsed =
    bookings.length > 1 ? 'LTL Multi-Customer Hybrid LIFO + Corridor TSP' : 'Fleet Proximity + Capacity Heuristic';
  let optimizedStopOrder = [
    ...Array.from(new Set(bookings.map((b) => b.pickupLocation.split(',')[0].trim()))),
    ...stops.map((s) => s.city),
  ];

  try {
    const origin = {
      id: 'origin',
      address: primary.pickupLocation,
      city: primary.pickupLocation.split(',')[0].trim(),
      lat: pickupLat,
      lng: pickupLng,
    };
    const routeNodes = bookings.map((b, i) => ({
      id: `stop-${b.id}`,
      address: b.dropLocation,
      city: b.dropLocation.split(',')[0].trim() || `Stop ${i + 1}`,
      lat: b.dropCoords?.lat ?? dropLat + i * 0.05,
      lng: b.dropCoords?.lng ?? dropLng + i * 0.05,
    }));

    const opt = await ApiClient.optimizeRoute(origin, routeNodes, 'gnn_ppo');
    if (opt?.optimized_stops?.length) {
      estimatedDistanceKm = opt.total_distance_km || estimatedDistanceKm;
      estimatedTransitMinutes = opt.estimated_time_mins || estimatedTransitMinutes;
      aiAlgorithmUsed =
        bookings.length > 1
          ? `Consolidated LTL (${bookings.length} Customers) · ${opt.algorithm_used}`
          : opt.algorithm_used;
      optimizedStopOrder = [origin.city, ...opt.optimized_stops.map((s) => s.city || s.address)];
    }
  } catch {
    // Offline fallback uses corridor distances
  }

  // Evaluate candidate vehicles sorted by volume (smallest-sufficient first)
  const fleetPool =
    mode === 'air' ? [...AIRCRAFT_OPTIONS] : mode === 'sea' ? [...VESSEL_OPTIONS] : [...TRUCK_OPTIONS];
  fleetPool.sort(
    (a, b) =>
      a.dimensions.length * a.dimensions.width * a.dimensions.height -
      b.dimensions.length * b.dimensions.width * b.dimensions.height
  );

  const baseRatePerKm = mode === 'air' ? 95 : mode === 'sea' ? 22 : 34;
  const maxPoolCapacityKg = Math.max(...fleetPool.map((v) => v.maxWeight || 1), 1);

  const vehicleEvaluations: VehicleFitEvaluation[] = [];
  for (const vehicle of fleetPool) {
    let loadRes: LoadResult;
    let lifo = 100;
    if (packingMode === 'truck' && stops.length > 1) {
      const hybrid = await runHybridOptimization(vehicle, combinedItems, stops, primary.pickupLocation);
      loadRes = hybrid.loadResult;
      lifo = Math.round(hybrid.lifoScore);
    } else {
      loadRes = packCargo(vehicle, combinedItems, packingMode);
    }

    const volUtil = Math.round(loadRes.volumeUtilization * 10) / 10;
    const wtUtil = Math.round((loadRes.weightUtilization || 0) * 10) / 10;
    const fitsAll = loadRes.unplacedItems.length === 0;
    const capacityTierFactor = 0.72 + ((vehicle.maxWeight || 1000) / maxPoolCapacityKg) * 0.55;
    const estimatedCostInr = Math.round(
      (mode === 'air' ? 8500 : mode === 'sea' ? 6000 : 1800) +
        Math.max(15, estimatedDistanceKm) * baseRatePerKm * capacityTierFactor
    );

    // Unified Swiggy/Zomato Dispatch Score (0-100): fit all > high fill > LIFO > cost efficiency
    const fitBonus = fitsAll ? 55 : Math.round((loadRes.placedItems.length / Math.max(1, totalItemsCount)) * 35);
    const fillScore = Math.min(25, Math.round(volUtil * 0.25));
    const lifoPart = Math.round(lifo * 0.12);
    const rightSizingPenalty = Math.max(0, Math.round((100 - Math.max(volUtil, wtUtil)) * 0.08));
    const dispatchScore = Math.max(10, Math.min(99, fitBonus + fillScore + lifoPart + 10 - rightSizingPenalty));

    vehicleEvaluations.push({
      vehicle,
      placedCount: loadRes.placedItems.length,
      unplacedCount: loadRes.unplacedItems.length,
      totalItemsCount,
      volumeUtilization: volUtil,
      weightUtilization: wtUtil,
      lifoScore: lifo,
      fitsAll,
      estimatedCostInr,
      dispatchScore,
      loadResult: loadRes,
    });
  }

  vehicleEvaluations.sort(
    (a, b) =>
      Number(b.fitsAll) - Number(a.fitsAll) ||
      b.dispatchScore - a.dispatchScore ||
      b.volumeUtilization - a.volumeUtilization
  );

  let bestVehicleEval = vehicleEvaluations[0];
  let recommendedVehicle = bestVehicleEval.vehicle;

  const soloSumCost = bookings.reduce((sum, b) => {
    const soloDist = Math.max(25, b.distanceKm || Math.round(estimatedDistanceKm / Math.max(1, bookings.length)));
    return sum + (mode === 'air' ? 8500 : mode === 'sea' ? 6000 : 1800) + soloDist * baseRatePerKm * 0.85;
  }, 0);
  const batchSavingsPct =
    bookings.length > 1 && soloSumCost > bestVehicleEval.estimatedCostInr
      ? Math.min(42, Math.max(12, Math.round(((soloSumCost - bestVehicleEval.estimatedCostInr) / soloSumCost) * 100)))
      : 0;

  const evalByVehicleId = new Map(vehicleEvaluations.map((ev) => [ev.vehicle.id, ev]));

  // Evaluate every registered driver against their OWN assigned truck (3D box dimensions + weight + LIFO + availability)
  const activeDeliveries = deliveries.filter((d) => !['delivered', 'completed', 'cancelled'].includes(d.status));
  const scoredDrivers = drivers.map((driver) => {
    const driverTruck = driver.truckId ? TRUCK_OPTIONS.find((t) => t.id === driver.truckId) : undefined;
    const availability = (driver.availabilityStatus || 'available') as 'available' | 'busy' | 'offline';
    const driverActiveTrips = activeDeliveries.filter((d) => d.assignedDriverId === driver.id);
    const dLat = driver.currentLat ?? pickupLat;
    const dLng = driver.currentLng ?? pickupLng;
    const distToPickup = Math.round(haversineKm(dLat, dLng, pickupLat, pickupLng));

    let driverTruckEval: VehicleFitEvaluation | undefined;
    if (driverTruck) {
      if (mode === 'road') {
        driverTruckEval = evalByVehicleId.get(driverTruck.id);
      } else {
        // For Air/Sea feeder pickup trucks, verify all loads fit inside the driver's truck
        const feederPack = packCargo(driverTruck, combinedItems, 'truck');
        driverTruckEval = {
          vehicle: driverTruck,
          placedCount: feederPack.placedItems.length,
          unplacedCount: feederPack.unplacedItems.length,
          totalItemsCount,
          volumeUtilization: Math.round(feederPack.volumeUtilization * 10) / 10,
          weightUtilization: Math.round((feederPack.weightUtilization || 0) * 10) / 10,
          lifoScore: 100,
          fitsAll: feederPack.unplacedItems.length === 0,
          estimatedCostInr: 0,
          dispatchScore: 0,
          loadResult: feederPack,
        };
      }
    }

    const fitsWeight = Boolean(driverTruck && driverTruck.maxWeight >= totalWeightKg);
    const fits3D = Boolean(driverTruckEval?.fitsAll);
    const fitsAllCargo = Boolean(driverTruck && fitsWeight && fits3D);

    let overflowReason: string | undefined;
    if (!driverTruck) {
      overflowReason = 'No truck assigned to driver profile';
    } else if (!fitsWeight) {
      overflowReason = `${Math.round(totalWeightKg)} kg exceeds ${driverTruck.name} limit (${driverTruck.maxWeight} kg)`;
    } else if (!fits3D) {
      overflowReason = `${driverTruckEval?.unplacedCount ?? 0} of ${totalItemsCount} unit(s) do not fit 3D box (${driverTruck.dimensions.length}×${driverTruck.dimensions.width}×${driverTruck.dimensions.height} cm)`;
    }

    let score = fitsAllCargo ? 200 : 20;
    const reasons: string[] = [];

    if (!driverTruck) {
      reasons.push('No truck assigned');
    } else if (fitsAllCargo) {
      reasons.push(
        `Fits 100% in ${driverTruck.name} (${driverTruckEval?.placedCount}/${totalItemsCount} units · ${driverTruckEval?.volumeUtilization}% vol · ${Math.round(totalWeightKg)}/${driverTruck.maxWeight}kg)`
      );
      score += Math.round((driverTruckEval?.volumeUtilization || 0) * 0.25);
      score += Math.round((driverTruckEval?.lifoScore || 100) * 0.1);
    } else {
      reasons.push(`CANNOT FIT in ${driverTruck.name}: ${overflowReason}`);
    }

    if (availability === 'available') {
      score += 50;
      reasons.push('Available now');
    } else if (availability === 'busy') {
      score -= 25;
      reasons.push('Currently busy');
    } else {
      score -= 120;
      reasons.push('Offline');
    }

    if (driverActiveTrips.length === 0) {
      score += 30;
      reasons.push('0 active trips');
    } else {
      score -= driverActiveTrips.length * 20;
      reasons.push(`${driverActiveTrips.length} active trip(s)`);
    }

    score -= Math.min(40, distToPickup * 0.05);
    reasons.push(`${distToPickup} km from pickup`);

    return {
      driver,
      truckId: driverTruck?.id || null,
      truckName: driverTruck ? driverTruck.name : 'No Truck Assigned',
      maxWeightKg: driverTruck ? driverTruck.maxWeight : 0,
      fitsAllCargo,
      placedCount: driverTruckEval?.placedCount ?? 0,
      totalItemsCount,
      volumeUtilization: driverTruckEval?.volumeUtilization ?? 0,
      weightUtilization: driverTruckEval?.weightUtilization ?? 0,
      lifoScore: driverTruckEval?.lifoScore ?? 0,
      overflowReason,
      activeTrips: driverActiveTrips.length,
      distanceToPickupKm: distToPickup,
      availabilityStatus: availability,
      score: Math.round(score),
      reason: reasons.join(' · '),
    };
  });

  scoredDrivers.sort(
    (a, b) => Number(b.fitsAllCargo) - Number(a.fitsAllCargo) || b.score - a.score
  );

  const anyDriverFitsAll = scoredDrivers.some((c) => c.fitsAllCargo);
  const topDriver = scoredDrivers[0];

  // For Road mode, sync recommendedVehicle to the top eligible driver's actual registered truck
  if (mode === 'road' && topDriver?.fitsAllCargo && topDriver.truckId) {
    const syncedEval = evalByVehicleId.get(topDriver.truckId);
    if (syncedEval) {
      bestVehicleEval = syncedEval;
      recommendedVehicle = syncedEval.vehicle;
    }
  }

  let fleetConstraintWarning: string | undefined;
  if (drivers.length === 0) {
    fleetConstraintWarning =
      'No drivers are registered yet. Register a driver in Fleet & Drivers with a suitable truck before dispatching.';
  } else if (!anyDriverFitsAll) {
    fleetConstraintWarning = `Constraint Alert: None of your ${drivers.length} registered driver(s)' trucks can fit all ${totalItemsCount} unit(s) / ${Math.round(totalWeightKg)} kg together. Remove 1 order from this batch, split across 2 drivers, or assign a larger fleet truck to a driver.`;
  }

  const aiSelectionReason =
    bookings.length > 1
      ? `Batched ${bookings.length} ${mode.toUpperCase()} orders (${Math.round(totalWeightKg)} kg) into ${recommendedVehicle.name}: ${bestVehicleEval.volumeUtilization}% 3D fill, ${bestVehicleEval.lifoScore}% LIFO stop order${batchSavingsPct > 0 ? `, ~${batchSavingsPct}% cheaper than separate dispatches` : ''}.`
      : `Best fit for ${Math.round(totalWeightKg)} kg: ${recommendedVehicle.name} (${bestVehicleEval.placedCount}/${totalItemsCount} units packed · ${bestVehicleEval.volumeUtilization}% 3D fill · est. ₹${bestVehicleEval.estimatedCostInr.toLocaleString('en-IN')}).`;

  return {
    bookings,
    combinedItems,
    totalWeightKg: Math.round(totalWeightKg),
    recommendedVehicle,
    vehicleEvaluations,
    recommendedDriver: topDriver?.driver || null,
    anyDriverFitsAll,
    fleetConstraintWarning,
    driverCandidates: scoredDrivers,
    routeSummary: `${optimizedStopOrder.join(' → ')} (${estimatedDistanceKm} km)`,
    estimatedDistanceKm,
    estimatedTransitMinutes,
    estimatedCostInr: bestVehicleEval.estimatedCostInr,
    batchSavingsPct,
    aiSelectionReason,
    aiAlgorithmUsed,
    optimizedStopOrder,
    lifoScore: bestVehicleEval.lifoScore,
    volumeUtilization: bestVehicleEval.volumeUtilization,
    weightUtilization: bestVehicleEval.weightUtilization,
  };
}

export async function recommendOptimalDispatch(params: {
  booking: BookingRequest;
  drivers: DriverData[];
  deliveries: DeliveryData[];
}): Promise<DispatchRecommendation> {
  return recommendConsolidatedBatchDispatch({
    bookings: [params.booking],
    drivers: params.drivers,
    deliveries: params.deliveries,
  });
}
