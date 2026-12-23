import React from 'react';
import { Edit, Filter, MessageSquare, Package, Route as RouteIcon, Search, Trash2, User } from 'lucide-react';
import { DeliveryData, DriverData } from '../../services/firestoreService';
import { TRUCK_OPTIONS } from '../../constants';
import { getStatusBadge } from './AdminHelpers';

interface AdminDeliveriesTabProps {
  deliveries: DeliveryData[];
  drivers: DriverData[];
  isAdmin: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  statusFilter: string;
  setStatusFilter: (f: string) => void;
  selectedDriverIds: Record<string, string>;
  onDriverSelectChange: (deliveryId: string, driverId: string) => void;
  onAssignDriver: (deliveryId: string, driverId: string) => void;
  onStatusChange: (deliveryId: string, status: DeliveryData['status']) => void;
  onOpenMessageModal: (deliveryId: string) => void;
  onOpenRoutePlanner: (delivery: DeliveryData) => void;
  onOpenEditForm: (delivery: DeliveryData) => void;
  onDeleteDelivery: (id: string) => void;
}

export const AdminDeliveriesTab: React.FC<AdminDeliveriesTabProps> = ({
  deliveries,
  drivers,
  isAdmin,
  searchQuery,
  setSearchQuery,
  statusFilter,
  setStatusFilter,
  selectedDriverIds,
  onDriverSelectChange,
  onAssignDriver,
  onStatusChange,
  onOpenMessageModal,
  onOpenRoutePlanner,
  onOpenEditForm,
  onDeleteDelivery,
}) => (
  <div className="space-y-4">
    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
      <div className="relative flex-1">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          placeholder="Search by customer name, phone, pickup, or destination..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 transition"
        />
      </div>
      <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
        <span className="text-xs text-slate-400 font-medium flex items-center gap-1 pl-1">
          <Filter className="h-3.5 w-3.5" /> Filter:
        </span>
        {[
          { id: 'all', label: 'All' },
          { id: 'pending', label: 'Pending' },
          { id: 'in-progress', label: 'In Transit' },
          { id: 'completed', label: 'Completed' },
          { id: 'cancelled', label: 'Cancelled' },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setStatusFilter(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              statusFilter === f.id ? 'bg-brand-600 text-white shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>

    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-800">
          <thead className="bg-slate-950/80">
            <tr>
              <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Customer & Order ID</th>
              <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Route Corridor</th>
              <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Payload Dims</th>
              <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
              <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Assigned Driver</th>
              <th className="px-5 py-3.5 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-900/50">
            {deliveries.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                  <Package className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-medium text-slate-400">No matching deliveries found</p>
                  <p className="text-xs text-slate-500 mt-0.5">Try adjusting your search query or status filter.</p>
                </td>
              </tr>
            ) : (
              deliveries.map((delivery) => {
                const driver = drivers.find((d) => d.id === delivery.assignedDriverId);
                const truck = driver?.truckId ? TRUCK_OPTIONS.find((t) => t.id === driver.truckId) : null;
                const selectedDriverId = selectedDriverIds[delivery.id] || '';
                return (
                  <tr key={delivery.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-semibold text-sm text-white">{delivery.customerName}</div>
                      <div className="text-xs text-slate-400 font-mono">{delivery.customerPhone}</div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">{delivery.id}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="text-xs font-medium text-slate-200">{delivery.pickupLocation}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        <span className="text-slate-500">→</span> {delivery.dropLocation}
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="text-xs font-bold text-white">{delivery.packageWeight} kg</div>
                      {delivery.packageDimensions &&
                        delivery.packageDimensions.length > 0 &&
                        delivery.packageDimensions.width > 0 &&
                        delivery.packageDimensions.height > 0 && (
                          <div className="text-[11px] text-slate-400">
                            {delivery.packageDimensions.length} × {delivery.packageDimensions.width} × {delivery.packageDimensions.height} cm
                          </div>
                        )}
                      {delivery.transportMode && (
                        <span className="inline-block mt-0.5 text-[10px] uppercase font-bold text-brand-400">
                          {delivery.transportMode}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">{getStatusBadge(delivery.status)}</td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {driver ? (
                        <div>
                          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                            <User className="h-3 w-3 text-brand-400" />
                            {driver.name}
                          </div>
                          {truck && <div className="text-[11px] text-slate-400">{truck.name}</div>}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={selectedDriverId}
                            onChange={(e) => onDriverSelectChange(delivery.id, e.target.value)}
                            className="text-xs bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-brand-500"
                          >
                            <option value="">Select Driver</option>
                            {drivers.map((d) => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => onAssignDriver(delivery.id, selectedDriverId)}
                            disabled={!selectedDriverId}
                            className="text-xs bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white px-2 py-1 rounded font-medium transition"
                          >
                            Assign
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right text-xs">
                      <div className="flex items-center justify-end gap-1.5">
                        {delivery.status === 'pending' && (
                          <button
                            onClick={() => onStatusChange(delivery.id, 'approved')}
                            className="px-2 py-1 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 rounded border border-emerald-500/30 transition font-medium"
                          >
                            Approve
                          </button>
                        )}
                        <button onClick={() => onOpenRoutePlanner(delivery)} className="p-1.5 text-indigo-400 hover:text-white bg-indigo-950/50 hover:bg-indigo-600 rounded transition border border-indigo-500/30" title="Open Customer Route in Route Planner">
                          <RouteIcon className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => onOpenMessageModal(delivery.id)} className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded transition" title="Dispatch Chat">
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => onOpenEditForm(delivery)} className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded transition" title="Edit Delivery">
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        {isAdmin && (
                          <button onClick={() => onDeleteDelivery(delivery.id)} className="p-1.5 text-rose-400 hover:text-rose-300 bg-slate-800 hover:bg-rose-950/40 rounded transition" title="Delete Delivery (Admin only)">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
