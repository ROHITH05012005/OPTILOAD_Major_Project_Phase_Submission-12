import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Box, ChevronRight, FileSpreadsheet, MapPin, MessageSquare, Navigation, Sparkles, Truck } from 'lucide-react';
import { BookingRequest, DeliveryData, DriverData } from '../../services/firestoreService';
import { TRUCK_OPTIONS } from '../../constants';
import { getStatusBadge } from './AdminHelpers';

interface AdminOverviewTabProps {
  deliveries: DeliveryData[];
  drivers: DriverData[];
  bookings: BookingRequest[];
  pendingBookingsCount: number;
  onSwitchTab: (tab: 'overview' | 'deliveries' | 'drivers' | 'bookings' | 'map' | 'messages') => void;
  onOpenMessageModal: (deliveryId: string) => void;
  onApproveBooking: (booking: BookingRequest) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  deliveries,
  drivers,
  bookings,
  pendingBookingsCount,
  onSwitchTab,
  onOpenMessageModal,
  onApproveBooking,
}) => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div className="lg:col-span-2 space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-brand-400" />
            Active Operations Feed
          </h3>
          <button
            onClick={() => onSwitchTab('deliveries')}
            className="text-xs text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1"
          >
            View All Deliveries <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-3">
          {deliveries.slice(0, 5).map((delivery) => {
            const driver = drivers.find((d) => d.id === delivery.assignedDriverId);
            return (
              <div
                key={delivery.id}
                className="bg-slate-950/60 border border-slate-800 hover:border-slate-700 p-3.5 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white">{delivery.customerName}</span>
                    <span className="text-xs text-slate-500 font-mono">({delivery.id.slice(-6)})</span>
                    {getStatusBadge(delivery.status)}
                  </div>
                  <p className="text-xs text-slate-400 flex items-center gap-1.5">
                    <MapPin className="h-3 w-3 text-slate-500" />
                    <span>{delivery.pickupLocation}</span>
                    <span className="text-slate-600">→</span>
                    <span className="text-slate-300">{delivery.dropLocation}</span>
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-400 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                  <div className="text-right">
                    <span className="block font-medium text-slate-300">{delivery.packageWeight} kg</span>
                    <span className="text-[11px] text-slate-500">{driver ? driver.name : 'Unassigned'}</span>
                  </div>
                  <button
                    onClick={() => onOpenMessageModal(delivery.id)}
                    className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    title="Chat with Driver"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-white mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand-400" />
          Integrated Optimization Suites
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Link to="/optimizer" className="bg-slate-950/70 border border-slate-800 hover:border-brand-500/50 p-4 rounded-xl transition group flex flex-col justify-between">
            <div>
              <div className="bg-blue-500/10 text-blue-400 p-2 rounded-lg w-fit mb-2"><Truck className="h-5 w-5" /></div>
              <h4 className="font-semibold text-sm text-white group-hover:text-brand-400 transition">3D Truck Load</h4>
              <p className="text-xs text-slate-400 mt-1">Volumetric packing with Center of Gravity balancing.</p>
            </div>
            <span className="text-xs text-brand-400 font-medium flex items-center gap-1 mt-3">Launch 3D <ArrowUpRight className="h-3 w-3" /></span>
          </Link>

          <Link to="/air-optimizer" className="bg-slate-950/70 border border-slate-800 hover:border-brand-500/50 p-4 rounded-xl transition group flex flex-col justify-between">
            <div>
              <div className="bg-emerald-500/10 text-emerald-400 p-2 rounded-lg w-fit mb-2"><Box className="h-5 w-5" /></div>
              <h4 className="font-semibold text-sm text-white group-hover:text-brand-400 transition">Air Cargo ULD</h4>
              <p className="text-xs text-slate-400 mt-1">Boeing 777-F and Airbus A330 unit load containerization.</p>
            </div>
            <span className="text-xs text-emerald-400 font-medium flex items-center gap-1 mt-3">Launch Air <ArrowUpRight className="h-3 w-3" /></span>
          </Link>

          <Link to="/route" className="bg-slate-950/70 border border-slate-800 hover:border-brand-500/50 p-4 rounded-xl transition group flex flex-col justify-between">
            <div>
              <div className="bg-purple-500/10 text-purple-400 p-2 rounded-lg w-fit mb-2"><Navigation className="h-5 w-5" /></div>
              <h4 className="font-semibold text-sm text-white group-hover:text-brand-400 transition">GNN Route Planner</h4>
              <p className="text-xs text-slate-400 mt-1">Reinforcement learning dynamic sequence solver.</p>
            </div>
            <span className="text-xs text-purple-400 font-medium flex items-center gap-1 mt-3">Plan Routes <ArrowUpRight className="h-3 w-3" /></span>
          </Link>
        </div>
      </div>
    </div>

    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Truck className="h-4 w-4 text-brand-400" />
            Fleet Roster
          </h3>
          <button onClick={() => onSwitchTab('drivers')} className="text-xs text-brand-400 hover:text-brand-300 font-semibold">
            Manage ({drivers.length})
          </button>
        </div>
        <div className="space-y-2.5">
          {drivers.slice(0, 4).map((driver) => {
            const truck = TRUCK_OPTIONS.find((t) => t.id === driver.truckId);
            const isAssigned = deliveries.some((d) => d.assignedDriverId === driver.id && !['completed', 'cancelled'].includes(d.status));
            return (
              <div key={driver.id} className="bg-slate-950/50 border border-slate-800/80 p-3 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 border border-slate-700">
                    {driver.name.charAt(0)}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">{driver.name}</p>
                    <p className="text-[11px] text-slate-400">{truck ? truck.name : 'No truck assigned'}</p>
                  </div>
                </div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${isAssigned ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                  {isAssigned ? 'On Trip' : 'Available'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-amber-400" />
            Pending Requests
          </h3>
          <button onClick={() => onSwitchTab('bookings')} className="text-xs text-amber-400 hover:text-amber-300 font-semibold">
            View ({pendingBookingsCount})
          </button>
        </div>
        {pendingBookingsCount === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">No pending quote requests.</p>
        ) : (
          <div className="space-y-2">
            {bookings.filter((b) => b.status === 'pending').slice(0, 3).map((b) => (
              <div key={b.id} className="bg-slate-950/60 border border-slate-800 p-3 rounded-lg flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-white">{b.customerName}</p>
                  <p className="text-[11px] text-slate-400">{b.pickupLocation.split(',')[0]} → {b.dropLocation.split(',')[0]}</p>
                </div>
                <button
                  onClick={() => onApproveBooking(b)}
                  className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-2.5 py-1 rounded transition shadow-sm"
                >
                  Approve
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  </div>
);
