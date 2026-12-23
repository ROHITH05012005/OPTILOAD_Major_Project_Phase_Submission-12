import React from 'react';
import { AlertTriangle, Box, CheckCircle, Cpu, Layers, Loader2, MessageSquare, Route as RouteIcon, Send, Sparkles, Truck } from 'lucide-react';
import { BookingRequest, DeliveryData, MessageData } from '../../services/firestoreService';
import { DispatchRecommendation } from '../../services/dispatchAi';
import { TRUCK_OPTIONS } from '../../constants';

interface DeliveryFormState {
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  dropLocation: string;
  packageWeight: number;
  packageNotes: string;
  scheduledTime: string;
}

interface DriverFormState {
  username: string;
  password: string;
  email: string;
  name: string;
  phone: string;
  licenseNumber: string;
  truckId: string;
}

interface AdminModalsProps {
  showEditForm: boolean;
  setShowEditForm: (v: boolean) => void;
  selectedDelivery: DeliveryData | null;
  formData: DeliveryFormState;
  setFormData: React.Dispatch<React.SetStateAction<DeliveryFormState>>;
  onUpdateDelivery: () => void;
  showMessageModal: boolean;
  setShowMessageModal: (v: boolean) => void;
  messages: MessageData[];
  newMessage: string;
  setNewMessage: (v: string) => void;
  onSendMessage: () => void;
  showAddDriverForm: boolean;
  setShowAddDriverForm: (v: boolean) => void;
  showEditDriverForm: boolean;
  setShowEditDriverForm: (v: boolean) => void;
  driverFormData: DriverFormState;
  setDriverFormData: React.Dispatch<React.SetStateAction<DriverFormState>>;
  onAddDriver: () => void;
  onUpdateDriver: () => void;
  showBookingItemsModal: boolean;
  setShowBookingItemsModal: (v: boolean) => void;
  selectedBooking: BookingRequest | null;
  onApproveBooking: (booking: BookingRequest) => void;
  // Consolidated / Single AI Dispatch Approval Modal
  approvalBookings: BookingRequest[];
  approvalLoading: boolean;
  approvalRecommendation: DispatchRecommendation | null;
  selectedVehicleId: string;
  setSelectedVehicleId: (id: string) => void;
  selectedAssignDriverId: string;
  setSelectedAssignDriverId: (id: string) => void;
  onOpenIn3DOptimizer: () => void;
  onOpenInRoutePlanner: () => void;
  onCloseApprovalModal: () => void;
  onConfirmApproval: () => void;
}

export const AdminModals: React.FC<AdminModalsProps> = ({
  showEditForm,
  setShowEditForm,
  selectedDelivery,
  formData,
  setFormData,
  onUpdateDelivery,
  showMessageModal,
  setShowMessageModal,
  messages,
  newMessage,
  setNewMessage,
  onSendMessage,
  showAddDriverForm,
  setShowAddDriverForm,
  showEditDriverForm,
  setShowEditDriverForm,
  driverFormData,
  setDriverFormData,
  onAddDriver,
  onUpdateDriver,
  showBookingItemsModal,
  setShowBookingItemsModal,
  selectedBooking,
  onApproveBooking,
  approvalBookings,
  approvalLoading,
  approvalRecommendation,
  selectedVehicleId,
  setSelectedVehicleId,
  selectedAssignDriverId,
  setSelectedAssignDriverId,
  onOpenIn3DOptimizer,
  onOpenInRoutePlanner,
  onCloseApprovalModal,
  onConfirmApproval,
}) => {
  const activeVehicleEval =
    approvalRecommendation?.vehicleEvaluations.find((v) => v.vehicle.id === selectedVehicleId) ||
    approvalRecommendation?.vehicleEvaluations[0];
  const selectedDriverCand = approvalRecommendation?.driverCandidates.find(
    (c) => c.driver.id === selectedAssignDriverId
  );
  const dispatchMode = (approvalBookings[0]?.transportMode || 'road') as 'road' | 'air' | 'sea';
  const driverTruckBlocked = Boolean(
    dispatchMode === 'road' &&
      selectedDriverCand &&
      !selectedDriverCand.fitsAllCargo &&
      (!selectedDriverCand.truckId || selectedVehicleId === selectedDriverCand.truckId)
  );

  return (
    <>
      {/* AI OPTIMAL TRUCK, ROUTE & CONSOLIDATED DISPATCH MODAL */}
      {approvalBookings.length > 0 && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex justify-between items-start border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                  {approvalBookings.length > 1 ? <Layers className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {approvalBookings.length > 1
                      ? `LTL Consolidated AI Dispatch (${approvalBookings.length} Customers)`
                      : 'AI Optimal Dispatch & Route Assignment'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {(approvalBookings[0].transportMode || 'road').toUpperCase()} Freight ·{' '}
                    {approvalBookings.map((b) => b.customerName).join(', ')}
                  </p>
                </div>
              </div>
              <button onClick={onCloseApprovalModal} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">×</button>
            </div>

            {/* Pooled Customer Manifests */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2 max-h-36 overflow-y-auto">
              {approvalBookings.map((b, i) => (
                <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-1 border-b border-slate-800/70 last:border-0 pb-1.5 last:pb-0">
                  <span className="font-semibold text-white">
                    {i + 1}. {b.customerName} ({b.items.length} item entries)
                  </span>
                  <span className="text-slate-400">
                    {b.pickupLocation.split(',')[0]} → <span className="text-emerald-300">{b.dropLocation.split(',')[0]}</span>
                  </span>
                </div>
              ))}
            </div>

            {approvalLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-indigo-300 text-xs">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>Evaluating optimal vehicle fit, 3D LIFO packing utilization, GNN+PPO route, and driver availability...</span>
              </div>
            ) : approvalRecommendation ? (
              <div className="space-y-4">
                {approvalRecommendation.fleetConstraintWarning && (
                  <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p>{approvalRecommendation.fleetConstraintWarning}</p>
                  </div>
                )}

                {/* Optimal Vehicle + 3D Packing + Cost/Batch Scorecard (Admin Final Say) */}
                <div className="bg-emerald-950/25 border border-emerald-500/35 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <p className="text-xs text-emerald-200/90 leading-relaxed flex-1">
                      <span className="font-bold text-emerald-300">AI Dispatch Recommendation:</span> {approvalRecommendation.aiSelectionReason}
                    </p>
                    {approvalRecommendation.batchSavingsPct > 0 && (
                      <span className="shrink-0 text-[11px] font-black px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        Batch Saves ~{approvalRecommendation.batchSavingsPct}%
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-emerald-500/20">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                        AI Recommended Vehicle (Admin Can Override)
                      </span>
                      <select
                        value={selectedVehicleId}
                        onChange={(e) => setSelectedVehicleId(e.target.value)}
                        className="mt-1 bg-slate-950 border border-emerald-500/40 rounded-lg px-3 py-1.5 text-sm font-bold text-white focus:outline-none"
                      >
                        {approvalRecommendation.vehicleEvaluations.map((ev) => (
                          <option key={ev.vehicle.id} value={ev.vehicle.id}>
                            {ev.vehicle.name} {ev.vehicle.id === approvalRecommendation.recommendedVehicle.id ? '★ AI Best' : ''} — Score {ev.dispatchScore}/100 · {ev.placedCount}/{ev.totalItemsCount} fit ({ev.volumeUtilization}% vol · ₹{ev.estimatedCostInr.toLocaleString('en-IN')})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={onOpenInRoutePlanner}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                      >
                        <RouteIcon className="w-3.5 h-3.5" />
                        Preview Route on Map
                      </button>
                      <button
                        type="button"
                        onClick={onOpenIn3DOptimizer}
                        className="px-3 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                      >
                        <Box className="w-3.5 h-3.5" />
                        Preview Consolidated 3D Load
                      </button>
                    </div>
                  </div>

                  {activeVehicleEval && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                      <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-400 block">Combined Weight</span>
                        <span className="font-bold text-white">{approvalRecommendation.totalWeightKg} kg ({activeVehicleEval.weightUtilization}%)</span>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-400 block">3D Volume Fill</span>
                        <span className="font-bold text-blue-400">{activeVehicleEval.volumeUtilization}%</span>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-400 block">Items Fitted</span>
                        <span className={`font-bold ${activeVehicleEval.unplacedCount === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {activeVehicleEval.placedCount} / {activeVehicleEval.totalItemsCount}
                        </span>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-400 block">LIFO Stop Order</span>
                        <span className="font-bold text-purple-400">{activeVehicleEval.lifoScore}%</span>
                      </div>
                      <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-400 block">Est. Dispatch Cost</span>
                        <span className="font-bold text-emerald-300">₹{activeVehicleEval.estimatedCostInr.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optimal Route */}
                <div className="bg-indigo-950/40 border border-indigo-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                      <Cpu className="w-4 h-4" />
                      {approvalRecommendation.aiAlgorithmUsed}
                    </span>
                    <span className="text-xs font-mono text-emerald-300 font-bold">
                      {approvalRecommendation.estimatedDistanceKm} km · ~{Math.round(approvalRecommendation.estimatedTransitMinutes / 60)}h
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300 pt-1">
                    <RouteIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    {approvalRecommendation.optimizedStopOrder.map((stop, idx) => (
                      <React.Fragment key={idx}>
                        <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-700">{stop}</span>
                        {idx < approvalRecommendation.optimizedStopOrder.length - 1 && <span className="text-slate-500">→</span>}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Ranked Drivers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                      Assign Driver (Verified Against Driver&apos;s Registered Truck 3D + Weight Limits)
                    </label>
                    <span className="text-[11px] font-semibold text-emerald-400">
                      {approvalRecommendation.driverCandidates.filter((c) => c.fitsAllCargo).length} / {approvalRecommendation.driverCandidates.length} eligible
                    </span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {approvalRecommendation.driverCandidates.map((cand, idx) => {
                      const selected = selectedAssignDriverId === cand.driver.id;
                      return (
                        <button
                          key={cand.driver.id}
                          type="button"
                          onClick={() => {
                            setSelectedAssignDriverId(cand.driver.id);
                            if (dispatchMode === 'road' && cand.truckId) {
                              setSelectedVehicleId(cand.truckId);
                            }
                          }}
                          className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                            selected
                              ? cand.fitsAllCargo
                                ? 'bg-emerald-950/30 border-emerald-500 ring-1 ring-emerald-500'
                                : 'bg-rose-950/30 border-rose-500 ring-1 ring-rose-500'
                              : cand.fitsAllCargo
                                ? 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                                : 'bg-slate-950/40 border-rose-900/40 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Truck className="w-4 h-4 text-brand-400 shrink-0" />
                              <span className="font-bold text-sm text-white">{cand.driver.name}</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                {cand.truckName}
                              </span>
                              {cand.fitsAllCargo ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  Fits 100% ({cand.placedCount}/{cand.totalItemsCount} · {cand.volumeUtilization}% vol)
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                  Cannot Fit ({cand.placedCount}/{cand.totalItemsCount})
                                </span>
                              )}
                              {idx === 0 && cand.fitsAllCargo && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                  AI Best Match
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  cand.availabilityStatus === 'available'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : cand.availabilityStatus === 'busy'
                                      ? 'bg-amber-500/15 text-amber-400'
                                      : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {cand.availabilityStatus.toUpperCase()}
                              </span>
                            </div>
                            <p className={`text-[11px] truncate ${cand.fitsAllCargo ? 'text-slate-400' : 'text-rose-300'}`}>
                              {cand.reason}
                            </p>
                          </div>
                          <span className="text-xs font-mono font-bold text-indigo-300 shrink-0">Score {cand.score}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {driverTruckBlocked && (
              <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  Selected driver&apos;s registered truck ({selectedDriverCand?.truckName}) cannot hold all loads ({selectedDriverCand?.overflowReason}). Choose an eligible driver above, remove an order from this batch, or override to a larger pool vehicle.
                </span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <button type="button" onClick={onCloseApprovalModal} className="px-4 py-2 border border-slate-700 rounded-lg text-sm text-slate-300 hover:bg-slate-800">
                Cancel
              </button>
              <button
                type="button"
                disabled={approvalLoading || !selectedAssignDriverId || driverTruckBlocked}
                onClick={onConfirmApproval}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                {approvalBookings.length > 1
                  ? `Confirm & Dispatch ${approvalBookings.length} Consolidated Orders`
                  : 'Approve & Dispatch Driver'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DELIVERY MODAL */}
      {showEditForm && selectedDelivery && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex justify-between items-center mb-5 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">Edit Delivery Order</h3>
                <p className="text-xs text-slate-400">Modify dispatch parameters for {selectedDelivery.id}.</p>
              </div>
              <button onClick={() => setShowEditForm(false)} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition">×</button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateDelivery();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Customer / Consignee Name</label>
                  <input type="text" value={formData.customerName} onChange={(e) => setFormData({ ...formData, customerName: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Customer Contact Phone</label>
                  <input type="text" value={formData.customerPhone} onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Pickup Facility / Location</label>
                  <input type="text" value={formData.pickupLocation} onChange={(e) => setFormData({ ...formData, pickupLocation: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Destination Facility / City</label>
                  <input type="text" value={formData.dropLocation} onChange={(e) => setFormData({ ...formData, dropLocation: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Total Payload Weight (kg)</label>
                  <input type="number" value={formData.packageWeight || ''} onChange={(e) => setFormData({ ...formData, packageWeight: Number(e.target.value) })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Scheduled Window</label>
                  <input type="datetime-local" value={formData.scheduledTime} onChange={(e) => setFormData({ ...formData, scheduledTime: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Notes</label>
                <textarea value={formData.packageNotes} onChange={(e) => setFormData({ ...formData, packageNotes: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" rows={2} />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button type="button" onClick={() => setShowEditForm(false)} className="px-4 py-2 border border-slate-700 rounded-lg text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-brand-600 hover:bg-brand-500">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMessageModal && selectedDelivery && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full h-[580px] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950/80 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-brand-600/20 border border-brand-500/30 flex items-center justify-center text-brand-400 font-bold text-xs">
                  {selectedDelivery.customerName.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">{selectedDelivery.customerName}</h3>
                  <p className="text-[11px] text-slate-400 font-mono">Trip #{selectedDelivery.id.slice(-6)}</p>
                </div>
              </div>
              <button onClick={() => setShowMessageModal(false)} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-950/40">
              {messages.length === 0 ? (
                <div className="text-center text-slate-500 py-12 text-xs">
                  <MessageSquare className="h-6 w-6 mx-auto mb-1 opacity-30" />
                  No message history yet. Send a direct operational update below.
                </div>
              ) : (
                messages.map((message) => (
                  <div key={message.id} className={`flex ${message.senderRole === 'admin' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[82%] rounded-xl p-3 text-xs leading-relaxed ${message.senderRole === 'admin' ? 'bg-brand-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-200'}`}>
                      <p>{message.content}</p>
                      <p className={`text-[10px] mt-1 text-right ${message.senderRole === 'admin' ? 'text-brand-200' : 'text-slate-500'}`}>
                        {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="p-3.5 border-t border-slate-800 bg-slate-900">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type an operational update..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
                  onKeyDown={(e) => e.key === 'Enter' && onSendMessage()}
                />
                <button onClick={onSendMessage} className="bg-brand-600 hover:bg-brand-500 text-white p-2 rounded-lg transition">
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {(showAddDriverForm || showEditDriverForm) && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full shadow-2xl p-6">
            <div className="flex justify-between items-center mb-5 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">{showAddDriverForm ? 'Register Commercial Driver' : 'Update Driver Profile'}</h3>
                <p className="text-xs text-slate-400">Set up credentials and assign default fleet vehicle.</p>
              </div>
              <button onClick={() => { setShowAddDriverForm(false); setShowEditDriverForm(false); }} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">×</button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                showAddDriverForm ? onAddDriver() : onUpdateDriver();
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
                <input type="text" value={driverFormData.name} onChange={(e) => setDriverFormData({ ...driverFormData, name: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Driver Login Email</label>
                <input type="email" value={driverFormData.email} onChange={(e) => setDriverFormData({ ...driverFormData, email: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
                <input type="text" value={driverFormData.username} onChange={(e) => setDriverFormData({ ...driverFormData, username: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password {showEditDriverForm ? '(Leave blank to keep unchanged)' : '(min 6 chars)'}</label>
                <input type="password" minLength={6} value={driverFormData.password} onChange={(e) => setDriverFormData({ ...driverFormData, password: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required={showAddDriverForm} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Phone Number (Indian Mobile)</label>
                <input type="tel" placeholder="+91 98765 43210" value={driverFormData.phone} onChange={(e) => setDriverFormData({ ...driverFormData, phone: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Indian Driving License (State-RTO Format)</label>
                <input type="text" placeholder="e.g. MH1220200012345" value={driverFormData.licenseNumber} onChange={(e) => setDriverFormData({ ...driverFormData, licenseNumber: e.target.value.toUpperCase() })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white font-mono uppercase" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Assigned Commercial Truck</label>
                <select value={driverFormData.truckId} onChange={(e) => setDriverFormData({ ...driverFormData, truckId: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white">
                  <option value="">Select a truck model</option>
                  {TRUCK_OPTIONS.map((truck) => (
                    <option key={truck.id} value={truck.id}>{truck.name} ({truck.maxWeight} kg payload)</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button type="button" onClick={() => { setShowAddDriverForm(false); setShowEditDriverForm(false); }} className="px-4 py-2 border border-slate-700 rounded-lg text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-brand-600 hover:bg-brand-500">
                  {showAddDriverForm ? 'Register Driver' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBookingItemsModal && selectedBooking && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950/80">
              <div>
                <h3 className="text-base font-bold text-white">Cargo Manifest Inspection</h3>
                <p className="text-xs text-slate-400">Quote request from {selectedBooking.customerName} ({selectedBooking.items.length} unit items)</p>
              </div>
              <button onClick={() => setShowBookingItemsModal(false)} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">×</button>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="min-w-full divide-y divide-slate-800">
                  <thead className="bg-slate-950">
                    <tr>
                      {selectedBooking.items.length > 0 && Object.keys(selectedBooking.items[0]).map((key) => (
                        <th key={key} className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">{key}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900">
                    {selectedBooking.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        {Object.values(item).map((value: any, i) => (
                          <td key={i} className="px-4 py-3 text-xs text-slate-300 font-mono">
                            {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button onClick={() => setShowBookingItemsModal(false)} className="px-4 py-2 border border-slate-700 rounded-lg text-sm text-slate-300 hover:bg-slate-800">Close</button>
              {selectedBooking.status === 'pending' && (
                <button onClick={() => { setShowBookingItemsModal(false); onApproveBooking(selectedBooking); }} className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-semibold">
                  AI Recommend &amp; Approve Dispatch
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
