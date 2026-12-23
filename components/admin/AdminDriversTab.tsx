import React from 'react';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { DeliveryData, DriverData, FirestoreService } from '../../services/firestoreService';
import { TRUCK_OPTIONS } from '../../constants';

interface AdminDriversTabProps {
  drivers: DriverData[];
  deliveries: DeliveryData[];
  isAdmin: boolean;
  onAddDriver: () => void;
  onEditDriver: (driver: DriverData) => void;
  onDeleteDriver: (id: string) => void;
}

export const AdminDriversTab: React.FC<AdminDriversTabProps> = ({
  drivers,
  deliveries,
  isAdmin,
  onAddDriver,
  onEditDriver,
  onDeleteDriver,
}) => (
  <div className="space-y-4">
    <div className="flex justify-between items-center">
      <div>
        <h3 className="text-lg font-bold text-white">Commercial Drivers & Fleet Roster</h3>
        <p className="text-xs text-slate-400">Manage verified CDL drivers and vehicle assignments.</p>
      </div>
      <button
        onClick={onAddDriver}
        className="flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 transition"
      >
        <Plus className="h-4 w-4" />
        <span>Add Driver</span>
      </button>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {drivers.map((driver) => {
        const truck = TRUCK_OPTIONS.find((t) => t.id === driver.truckId);
        const stats = FirestoreService.getDriverStats(driver.id, deliveries);
        const activeTrips = deliveries.filter((d) => d.assignedDriverId === driver.id && !['completed', 'cancelled'].includes(d.status));
        return (
          <div key={driver.id} className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-5 shadow-sm transition flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-600/20 border border-brand-500/30 flex items-center justify-center font-bold text-brand-400">
                    {driver.name.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-white flex items-center gap-2">
                      {driver.name}
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                          (driver.availabilityStatus || 'available') === 'available'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : driver.availabilityStatus === 'busy'
                              ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {(driver.availabilityStatus || 'available').toUpperCase()}
                      </span>
                    </h4>
                    <p className="text-xs text-slate-400 font-mono">@{driver.username}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => onEditDriver(driver)} className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition" title="Edit Driver">
                    <Edit className="h-3.5 w-3.5" />
                  </button>
                  {isAdmin && (
                    <button onClick={() => onDeleteDriver(driver.id)} className="p-1.5 text-rose-400 hover:text-rose-300 rounded hover:bg-rose-950/40 transition" title="Delete Driver (Admin only)">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 space-y-1.5 text-xs text-slate-300 mb-4">
                <p className="flex justify-between"><span className="text-slate-500">Phone:</span><span className="font-mono">{driver.phone}</span></p>
                <p className="flex justify-between"><span className="text-slate-500">License:</span><span className="font-mono">{driver.licenseNumber}</span></p>
                <p className="flex justify-between"><span className="text-slate-500">Assigned Truck:</span><span className="font-medium text-brand-400">{truck ? truck.name : 'Unassigned'}</span></p>
                <p className="flex justify-between"><span className="text-slate-500">Active Deliveries:</span><span className="font-semibold text-emerald-400">{activeTrips.length} Load(s)</span></p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 text-center">
              <div><p className="text-base font-bold text-white">{stats.totalJobs}</p><p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Total Jobs</p></div>
              <div><p className="text-base font-bold text-emerald-400">{stats.completedJobs}</p><p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Done</p></div>
              <div><p className="text-base font-bold text-brand-400">{stats.completionRate}%</p><p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Rate</p></div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
