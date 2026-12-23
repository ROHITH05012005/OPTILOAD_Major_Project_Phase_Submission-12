import React, { useMemo, useState } from 'react';
import { Mail, Package, Phone, Route as RouteIcon, Search, UserCheck } from 'lucide-react';
import { BookingRequest, CustomerProfile, DeliveryData } from '../../services/firestoreService';

interface AdminCustomersTabProps {
  customers: CustomerProfile[];
  bookings: BookingRequest[];
  deliveries: DeliveryData[];
  onSwitchToOrders: () => void;
  onOpenBookingRoute: (booking: BookingRequest) => void;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customers,
  bookings,
  deliveries,
  onSwitchToOrders,
  onOpenBookingRoute,
}) => {
  const [query, setQuery] = useState('');

  const mergedCustomers = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        email: string;
        phone: string;
        isRegistered: boolean;
        totalOrders: number;
        activeOrders: number;
        lastOrderStatus: string;
        latestBooking?: BookingRequest;
      }
    >();

    for (const c of customers) {
      map.set(c.uid, {
        key: c.uid,
        name: c.displayName || c.email?.split('@')[0] || 'Customer',
        email: c.email || '—',
        phone: '—',
        isRegistered: true,
        totalOrders: 0,
        activeOrders: 0,
        lastOrderStatus: 'Registered',
      });
    }

    const sortedBookings = [...bookings].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    for (const b of sortedBookings) {
      const k = b.customerId && b.customerId !== 'guest-customer' ? b.customerId : `phone:${b.customerPhone || b.customerName}`;
      const existing = map.get(k);
      const isPendingOrActive = b.status !== 'rejected';
      if (existing) {
        existing.totalOrders += 1;
        if (isPendingOrActive) existing.activeOrders += 1;
        if (!existing.phone || existing.phone === '—') existing.phone = b.customerPhone || '—';
        existing.lastOrderStatus = b.status.toUpperCase();
        existing.latestBooking = b;
      } else {
        map.set(k, {
          key: k,
          name: b.customerName,
          email: b.customerEmail || 'Booking Customer',
          phone: b.customerPhone || '—',
          isRegistered: false,
          totalOrders: 1,
          activeOrders: isPendingOrActive ? 1 : 0,
          lastOrderStatus: b.status.toUpperCase(),
          latestBooking: b,
        });
      }
    }

    for (const d of deliveries) {
      const k = d.customerId || `phone:${d.customerPhone || d.customerName}`;
      const existing = map.get(k);
      if (existing) {
        if (!existing.phone || existing.phone === '—') existing.phone = d.customerPhone || '—';
        if (existing.totalOrders === 0) existing.totalOrders = 1;
        existing.lastOrderStatus = d.status.toUpperCase();
      }
    }

    const q = query.trim().toLowerCase();
    return Array.from(map.values()).filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customers, bookings, deliveries, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Registered Customers &amp; Order Accounts</h3>
          <p className="text-xs text-slate-400">
            All self-registered customer accounts and booking clients visible to Fleet Admin.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer name, email, phone..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      {mergedCustomers.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center text-slate-500">
          <UserCheck className="w-10 h-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm font-semibold text-slate-300">No customer accounts found</p>
          <p className="text-xs mt-1">Customers who register or place bookings will appear here automatically.</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800">
              <thead className="bg-slate-950/80">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Customer</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Contact</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Account Type</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Orders</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Latest Status</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                {mergedCustomers.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-xs font-bold text-indigo-300">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="font-semibold text-sm text-white">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-300 space-y-0.5">
                      <div className="flex items-center gap-1.5"><Mail className="w-3 h-3 text-slate-500" /> {c.email}</div>
                      <div className="flex items-center gap-1.5 font-mono text-slate-400"><Phone className="w-3 h-3 text-slate-500" /> {c.phone}</div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          c.isRegistered
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {c.isRegistered ? 'REGISTERED ACCOUNT' : 'GUEST BOOKING'}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-xs text-white font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Package className="w-3.5 h-3.5 text-brand-400" /> {c.totalOrders}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
                        {c.lastOrderStatus}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        {c.latestBooking && (
                          <button
                            onClick={() => onOpenBookingRoute(c.latestBooking!)}
                            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600 hover:text-white border border-indigo-500/30 transition"
                          >
                            <RouteIcon className="w-3.5 h-3.5" /> Route Map
                          </button>
                        )}
                        <button
                          onClick={onSwitchToOrders}
                          className="text-xs font-semibold text-brand-400 hover:text-brand-300"
                        >
                          View Orders →
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
