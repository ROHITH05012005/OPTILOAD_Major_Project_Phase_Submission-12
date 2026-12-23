import { doc, setDoc } from 'firebase/firestore';
import { BookingRequest, DeliveryData } from './auth';
import { db } from './firebase';
import { RouteStop } from '../types';

export type SyncedRouteMode = 'road' | 'air' | 'sea';

export interface SyncedRoutePayload {
  id: string;
  label: string;
  mode: SyncedRouteMode;
  stops: RouteStop[];
}

// In-memory + Firestore cloud route handoff (zero browser sessionStorage/localStorage)
let activeSyncedRoute: SyncedRoutePayload | null = null;

export function saveSyncedRoutePayload(payload: SyncedRoutePayload): void {
  activeSyncedRoute = payload;
  void setDoc(
    doc(db, 'workspaces', 'admin_route'),
    {
      ...payload,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  ).catch(() => {});
}

export function loadSyncedRoutePayload(): SyncedRoutePayload | null {
  if (activeSyncedRoute && Array.isArray(activeSyncedRoute.stops) && activeSyncedRoute.stops.length >= 2) {
    return activeSyncedRoute;
  }
  return null;
}

export function clearSyncedRoutePayload(): void {
  activeSyncedRoute = null;
}

export function buildStopsFromBookings(bookings: BookingRequest[]): RouteStop[] {
  if (!bookings || bookings.length === 0) return [];
  const primary = bookings[0];
  const stops: RouteStop[] = [
    {
      id: `pickup-${primary.id}`,
      address: primary.pickupLocation,
      city: primary.pickupLocation.split(',')[0].trim(),
      lat: primary.pickupCoords?.lat,
      lng: primary.pickupCoords?.lng,
    },
  ];

  // Add distinct pickup waypoints if consolidating multiple origins
  for (const b of bookings.slice(1)) {
    const pCity = b.pickupLocation.split(',')[0].trim().toLowerCase();
    if (!stops.some((s) => s.city.toLowerCase() === pCity)) {
      stops.push({
        id: `pickup-${b.id}`,
        address: b.pickupLocation,
        city: b.pickupLocation.split(',')[0].trim(),
        lat: b.pickupCoords?.lat,
        lng: b.pickupCoords?.lng,
      });
    }
  }

  // Add distinct customer drop destinations
  for (const b of bookings) {
    const dCity = b.dropLocation.split(',')[0].trim().toLowerCase();
    if (!stops.some((s) => s.city.toLowerCase() === dCity)) {
      stops.push({
        id: `drop-${b.id}`,
        address: b.dropLocation,
        city: b.dropLocation.split(',')[0].trim(),
        lat: b.dropCoords?.lat,
        lng: b.dropCoords?.lng,
      });
    }
  }

  return stops;
}

export function buildStopsFromDelivery(delivery: DeliveryData, allBookings: BookingRequest[]): RouteStop[] {
  const linked = allBookings.filter(
    (b) =>
      b.id === delivery.bookingId ||
      (Array.isArray(delivery.bookingIds) && delivery.bookingIds.includes(b.id)) ||
      b.deliveryId === delivery.id
  );
  if (linked.length > 0) {
    return buildStopsFromBookings(linked);
  }

  return [
    {
      id: `pickup-${delivery.id}`,
      address: delivery.pickupLocation,
      city: delivery.pickupLocation.split(',')[0].trim(),
      lat: delivery.pickupCoords?.lat,
      lng: delivery.pickupCoords?.lng,
    },
    {
      id: `drop-${delivery.id}`,
      address: delivery.dropLocation,
      city: delivery.dropLocation.split(',')[0].trim(),
      lat: delivery.dropCoords?.lat,
      lng: delivery.dropCoords?.lng,
    },
  ];
}
