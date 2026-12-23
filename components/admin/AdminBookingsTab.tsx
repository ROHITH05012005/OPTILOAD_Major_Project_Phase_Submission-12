import React, { useMemo, useState } from 'react';
import { CheckCircle, Eye, FileSpreadsheet, Layers, Route as RouteIcon, Sparkles, XCircle } from 'lucide-react';
import { BookingRequest, DeliveryData, DriverData } from '../../services/firestoreService';
import { findConsolidationClusters } from '../../services/dispatchAi';

interface AdminBookingsTabProps {
  bookings: BookingRequest[];
  drivers: DriverData[];
  deliveries: DeliveryData[];
  isAdmin: boolean;
  onInspectItems: (booking: BookingRequest) => void;
  onApproveBooking: (booking: BookingRequest) => void;
  onApproveBatch: (bookings: BookingRequest[]) => void;
  onOpenBookingRoute: (booking: BookingRequest) => void;
  onRejectBooking: (id: string) => void;
}

export const AdminBookingsTab: React.FC<AdminBookingsTabProps> = ({
  bookings,
  drivers,
  deliveries,
  isAdmin,
  onInspectItems,
  onApproveBooking,
  onApproveBatch,
  onOpenBookingRoute,
  onRejectBooking,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const pendingBookings = useMemo(() => bookings.filter((b) => b.status === 'pending'), [bookings]);
  const clusters = useMemo(
    () => findConsolidationClusters(pendingBookings, drivers, deliveries),
    [pendingBookings, drivers, deliveries]
  );

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedBookings = useMemo(
    () => pendingBookings.filter((b) => selectedIds.includes(b.id)),
    [pendingBookings, selectedIds]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Customer Orders &amp; LTL Load Consolidation</h3>
          <p className="text-xs text-slate-400">
            Select multiple orders along similar corridors to pool cargo into one optimal truck, route, and 3D LIFO load.
          </p>
        </div>

        {selectedBookings.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedIds([])}
              className="px-3 py-2 rounded-lg text-xs text-slate-300 bg-slate-800 hover:bg-slate-700"
            >
              Clear ({selectedBookings.length})
            </button>
            <button
              onClick={() => {
                onApproveBatch(selectedBookings);
                setSelectedIds([]);
              }}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white shadow-lg flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              Consolidate &amp; AI Dispatch ({selectedBookings.length} Orders)
            </button>
          </div>
        )}
      </div>

      {/* AI Corridor Consolidation Suggestions */}
      {clusters.length > 0 && (
        <div className="bg-indigo-950/50 border border-indigo-500/40 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-300 uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-amber-300" />
            AI LTL Consolidation Opportunities Detected
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {clusters.map((cluster) => (
              <div
                key={cluster.id}
                className="bg-slate-900/80 border border-indigo-500/30 rounded-xl p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-bold text-white truncate">{cluster.label}</p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Save ~{cluster.estimatedSavingsPct}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Combined: <span className="text-emerald-400 font-semibold">{cluster.totalWeightKg} kg</span> · Pickup Window: <span className="text-indigo-300">{cluster.pickupWindowLabel}</span>
                  </p>
                  <p className="text-[10px] text-emerald-300/90 mt-0.5">{cluster.driverFitSummary}</p>
                </div>
                <button
                  onClick={() => onApproveBatch(cluster.bookings)}
                  className="shrink-0 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition"
                >
                  Consolidate ({cluster.bookings.length})
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800">
            <thead className="bg-slate-950/80">
              <tr>
                <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  <input
                    type="checkbox"
                    aria-label="Select all pending bookings"
                    checked={pendingBookings.length > 0 && selectedBookings.length === pendingBookings.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? pendingBookings.map((b) => b.id) : [])}
                    className="rounded border-slate-700 bg-slate-900"
                  />
                </th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Customer Info</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Pickup &amp; Drop Location</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Pickup Window</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Cargo Items</th>
                <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                <th className="px-5 py-3.5 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-900/50">
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    <FileSpreadsheet className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    <p className="text-sm font-medium text-slate-400">No booking requests submitted yet</p>
                  </td>
                </tr>
              ) : (
                bookings.map((booking) => {
                  const isPending = booking.status === 'pending';
                  const checked = selectedIds.includes(booking.id);
                  return (
                    <tr key={booking.id} className={`hover:bg-slate-800/40 transition ${checked ? 'bg-indigo-950/25' : ''}`}>
                      <td className="px-4 py-4">
                        {isPending && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection(booking.id)}
                            className="rounded border-slate-700 bg-slate-900"
                          />
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="font-semibold text-sm text-white flex items-center gap-2 flex-wrap">
                          {booking.customerName}
                          {booking.transportMode && (
                            <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {booking.transportMode}
                            </span>
                          )}
                          {booking.deliveryPriority && (
                            <span
                              className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${
                                booking.deliveryPriority === 'express'
                                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                  : booking.deliveryPriority === 'economy'
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    : 'bg-slate-800 text-slate-300 border-slate-700'
                              }`}
                            >
                              {booking.deliveryPriority}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 font-mono">{booking.customerPhone}</div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="text-xs font-medium text-slate-200">{booking.pickupLocation}</div>
                        <div className="text-xs text-slate-400">→ {booking.dropLocation}</div>
                        {booking.optimizedRoute ? (
                          <div className="text-[10px] text-indigo-300 font-medium mt-0.5">
                            Route: {booking.optimizedRoute.distanceKm} km · {Math.round(booking.optimizedRoute.durationMins)}m · ₹{booking.optimizedRoute.costInr.toLocaleString('en-IN')} ({booking.optimizedRoute.algorithmUsed})
                          </div>
                        ) : booking.recommendedDeliveryWindow ? (
                          <div className="text-[10px] text-emerald-400 mt-0.5">AI ETA: {booking.recommendedDeliveryWindow}</div>
                        ) : null}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-300">
                        {new Date(booking.scheduledTime).toLocaleString()}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <button
                          onClick={() => onInspectItems(booking)}
                          className="inline-flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300 bg-brand-500/10 border border-brand-500/20 px-2.5 py-1 rounded-md transition font-medium"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{booking.items.length} Items</span>
                        </button>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            booking.status === 'approved'
                              ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                              : booking.status === 'rejected'
                                ? 'bg-rose-950/60 text-rose-400 border-rose-500/30'
                                : 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {booking.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-right text-xs">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => onOpenBookingRoute(booking)}
                            title="Open this customer's route in Route Optimizer"
                            className="flex items-center gap-1 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white px-2.5 py-1.5 rounded-md font-semibold border border-indigo-500/30 transition"
                          >
                            <RouteIcon className="h-3.5 w-3.5" />
                            <span>Route Map</span>
                          </button>
                          {isPending && (
                            <>
                              <button
                                onClick={() => onApproveBooking(booking)}
                                className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-md font-semibold transition shadow-sm"
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              {isAdmin ? (
                                <button
                                  onClick={() => onRejectBooking(booking.id)}
                                  className="flex items-center gap-1 bg-slate-800 hover:bg-rose-900/60 text-rose-300 px-3 py-1.5 rounded-md font-medium border border-slate-700 transition"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Reject</span>
                                </button>
                              ) : (
                                <span
                                  title="Rejection requires Admin access"
                                  className="flex items-center gap-1 text-slate-600 px-3 py-1.5 rounded-md font-medium border border-slate-800 cursor-not-allowed select-none"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Reject</span>
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
