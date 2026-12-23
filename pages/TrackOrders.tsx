import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, CheckCircle, MapPin, Package, Plus, Search, Truck } from 'lucide-react';
import {
  BookingRequest,
  DeliveryData,
  DriverData,
  FirestoreService,
} from '../services/firestoreService';
import { useAuth } from '../contexts/AuthContext';

const ORDER_MILESTONES = [
  { key: 'pending', label: 'Order Placed' },
  { key: 'assigned', label: 'Driver Assigned' },
  { key: 'on-the-way-to-pickup', label: 'En Route to Pickup' },
  { key: 'picked-up', label: 'Picked Up & Loaded' },
  { key: 'on-the-way', label: 'In Transit' },
  { key: 'delivered', label: 'Delivered' },
];

function getMilestoneIndex(bookingStatus: string, deliveryStatus?: string): number {
  if (!deliveryStatus) {
    return bookingStatus === 'rejected' ? -1 : 0;
  }
  switch (deliveryStatus) {
    case 'pending':
    case 'approved':
      return 0;
    case 'assigned':
      return 1;
    case 'on-the-way-to-pickup':
    case 'reached-pickup':
      return 2;
    case 'picked-up':
    case 'loaded':
      return 3;
    case 'on-the-way':
    case 'in-progress':
      return 4;
    case 'delivered':
    case 'completed':
      return 5;
    default:
      return 0;
  }
}

export const TrackOrders: React.FC = () => {
  const location = useLocation();
  const { isLoggedIn, userRole, customerId } = useAuth();
  const placedBanner = (location.state as { placedBanner?: string } | null)?.placedBanner || '';

  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryData[]>([]);
  const [drivers, setDrivers] = useState<DriverData[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'customer' || !customerId || customerId === 'guest-customer') {
      setBookings([]);
      setDeliveries([]);
      setDrivers([]);
      return;
    }
    const unsubDrivers = FirestoreService.subscribeDrivers(setDrivers);
    const unsubDeliveries = FirestoreService.subscribeDeliveries(setDeliveries);
    const unsubBookings = FirestoreService.subscribeCustomerBookings(customerId, setBookings);
    return () => {
      unsubDrivers();
      unsubDeliveries();
      unsubBookings();
    };
  }, [isLoggedIn, userRole, customerId]);

  const myBookings = useMemo(() => {
    if (!isLoggedIn || userRole !== 'customer' || !customerId || customerId === 'guest-customer') {
      return [];
    }
    const filtered = bookings.filter((b) => Boolean(b.customerId) && b.customerId === customerId);

    const q = searchQuery.trim().toLowerCase();
    return [...filtered]
      .filter(
        (b) =>
          !q ||
          b.id.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          (b.customerPhone || '').toLowerCase().includes(q) ||
          b.pickupLocation.toLowerCase().includes(q) ||
          b.dropLocation.toLowerCase().includes(q)
      )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [bookings, customerId, isLoggedIn, userRole, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/15 border border-white/20 rounded-full px-3 py-1 text-xs font-semibold mb-3">
              <Truck className="w-3.5 h-3.5" />
              <span>Live Shipment Tracking</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight">My Orders &amp; Delivery Milestones</h1>
            <p className="text-blue-100 text-sm mt-1">
              Real-time status updates as Admin assigns your consolidated vehicle and your Driver progresses along the route.
            </p>
          </div>

          <Link
            to="/book"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-indigo-700 font-bold text-xs shadow-lg hover:bg-blue-50 transition self-start md:self-center"
          >
            <Plus className="w-4 h-4" />
            Book New Order
          </Link>
        </div>

        {placedBanner && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-2xl p-4 flex items-center gap-3 text-sm font-medium">
            <CheckCircle className="w-5 h-5 shrink-0" />
            <span>{placedBanner}</span>
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order ID, city, pickup/drop address, or phone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>

        {myBookings.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-500 space-y-3">
            <Package className="w-12 h-12 mx-auto opacity-40" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No orders found</p>
            <p className="text-xs">Place an order from the Book Order page to track it live here.</p>
            <Link
              to="/book"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
            >
              <Plus className="w-3.5 h-3.5" /> Place an Order
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {myBookings.map((booking) => {
              const linkedDelivery = deliveries.find(
                (d) =>
                  d.id === booking.deliveryId ||
                  d.bookingId === booking.id ||
                  (Array.isArray(d.bookingIds) && d.bookingIds.includes(booking.id))
              );
              const driver = linkedDelivery?.assignedDriverId
                ? drivers.find((drv) => drv.id === linkedDelivery.assignedDriverId)
                : undefined;
              const activeStep = getMilestoneIndex(booking.status, linkedDelivery?.status);

              return (
                <div
                  key={booking.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-base">Order #{booking.id.slice(-6)}</span>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          {(booking.transportMode || 'road').toUpperCase()}
                        </span>
                        <span
                          className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                            booking.status === 'approved'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : booking.status === 'rejected'
                                ? 'bg-red-500/10 text-red-500'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {booking.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                        <span>
                          {booking.pickupLocation} → {booking.dropLocation}
                          {booking.distanceKm ? ` (${booking.distanceKm} km)` : ''}
                        </span>
                      </p>
                    </div>

                    <div className="text-left sm:text-right text-xs">
                      {booking.recommendedDeliveryWindow && (
                        <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                          ETA: {booking.recommendedDeliveryWindow}
                        </p>
                      )}
                      {driver && (
                        <p className="text-slate-500 mt-0.5">
                          Driver: <span className="font-semibold text-slate-800 dark:text-slate-200">{driver.name}</span> ({driver.phone})
                        </p>
                      )}
                      {linkedDelivery?.recommendedTruckName && (
                        <p className="text-indigo-500 dark:text-indigo-400 font-semibold mt-0.5">
                          Vehicle: {linkedDelivery.recommendedTruckName}
                          {linkedDelivery.bookingIds && linkedDelivery.bookingIds.length > 1 ? ' (Consolidated LTL)' : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {booking.status === 'rejected' ? (
                    <p className="text-xs text-red-500 font-medium">This order was rejected by dispatch operations.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {ORDER_MILESTONES.map((step, idx) => {
                        const completed = idx <= activeStep;
                        const current = idx === activeStep;
                        return (
                          <div
                            key={step.key}
                            className={`p-2.5 rounded-xl border text-center transition ${
                              current
                                ? 'bg-brand-600/15 border-brand-500 text-brand-700 dark:text-brand-300'
                                : completed
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="w-5 h-5 mx-auto mb-1 rounded-full flex items-center justify-center text-[10px] font-bold bg-current/10">
                              {completed ? <Check className="w-3 h-3" /> : idx + 1}
                            </div>
                            <p className="text-[10px] font-bold leading-tight">{step.label}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
