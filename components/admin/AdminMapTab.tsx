import React from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Radio, Route as RouteIcon } from 'lucide-react';
import { DeliveryData, DriverData } from '../../services/firestoreService';
import { LiveTelemetryItem, getStatusBadge } from './AdminHelpers';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface AdminMapTabProps {
  liveTelemetry: LiveTelemetryItem[];
  deliveries: DeliveryData[];
  drivers: DriverData[];
  onOpenMessageModal: (deliveryId: string) => void;
  onOpenDeliveryRoute?: (delivery: DeliveryData) => void;
}

export const AdminMapTab: React.FC<AdminMapTabProps> = ({
  liveTelemetry,
  deliveries,
  drivers,
  onOpenMessageModal,
  onOpenDeliveryRoute,
}) => {
  const activeDeliveries = deliveries.filter((d) => ['in-progress', 'on-the-way', 'picked-up', 'assigned'].includes(d.status));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-emerald-500 animate-pulse" />
            Live Regional Dispatch & Smartphone GPS Telemetry
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time GPS coordinates streamed directly from driver phones and fleet sensors.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          {liveTelemetry.length} Active Phone GPS Beacons
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden h-[520px] shadow-sm relative z-0">
          <MapContainer
            {...({
              center: liveTelemetry.length > 0 ? [liveTelemetry[0].lat, liveTelemetry[0].lng] : [19.076, 72.8777],
              zoom: 11,
              style: { height: '100%', width: '100%' },
            } as any)}
          >
            <TileLayer
              {...({
                url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
              } as any)}
            />
            {liveTelemetry.map((tel) => (
              <Marker key={`telemetry-${tel.driver_id}`} position={[tel.lat, tel.lng]}>
                <Popup>
                  <div className="p-2 min-w-[200px] font-sans">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 mb-1">
                      <Radio className="w-3.5 h-3.5" />
                      <span>LIVE SMARTPHONE GPS</span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-900">{tel.driver_name}</h4>
                    <p className="text-xs text-slate-500 font-mono">Vehicle: {tel.vehicle_id}</p>
                    <div className="mt-2 pt-2 border-t border-slate-200 text-xs space-y-1">
                      <div className="flex justify-between"><span className="text-slate-500">Live Speed:</span><span className="font-bold text-blue-600">{tel.speed || 0} km/h</span></div>
                      <div className="flex justify-between"><span className="text-slate-500">GPS Accuracy:</span><span className="font-semibold text-slate-700">±{Math.round(tel.accuracy || 10)}m</span></div>
                      <div className="flex justify-between text-[10px] text-slate-400"><span>Source:</span><span>{tel.source}</span></div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
            {activeDeliveries.map((delivery, idx) => {
              const lat = delivery.pickupCoords?.lat ?? 19.076 + idx * 0.02;
              const lng = delivery.pickupCoords?.lng ?? 72.8777 + idx * 0.02;
              return (
                <Marker key={delivery.id} position={[lat, lng]}>
                  <Popup>
                    <div className="p-1 space-y-1.5">
                      <h4 className="font-bold text-slate-900">{delivery.customerName}</h4>
                      <p className="text-xs text-slate-600">{delivery.pickupLocation} → {delivery.dropLocation}</p>
                      <p className="text-xs font-semibold text-brand-600">Status: {delivery.status}</p>
                      {onOpenDeliveryRoute && (
                        <button
                          type="button"
                          onClick={() => onOpenDeliveryRoute(delivery)}
                          className="mt-1 px-2.5 py-1 rounded bg-indigo-600 text-white text-[11px] font-bold"
                        >
                          Open Customer Route Map →
                        </button>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 overflow-y-auto h-[520px] space-y-3">
          {liveTelemetry.length > 0 && (
            <div className="mb-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                Active Phone Transmitters ({liveTelemetry.length})
              </h4>
              {liveTelemetry.map((tel) => (
                <div key={tel.driver_id} className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 p-3 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-bold text-xs text-slate-900 dark:text-white">{tel.driver_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">ID: {tel.driver_id}</p>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500 text-white">
                      {tel.speed > 0 ? `${tel.speed} km/h` : 'Idling'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300 flex justify-between">
                    <span>Lat: {tel.lat.toFixed(4)}</span>
                    <span>Lng: {tel.lng.toFixed(4)}</span>
                  </div>
                  <p className="text-[9px] text-slate-400 italic truncate">{tel.source} · Accuracy ±{Math.round(tel.accuracy)}m</p>
                </div>
              ))}
            </div>
          )}

          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Active Dispatches ({activeDeliveries.length})
          </h4>
          {activeDeliveries.map((del) => {
            const driver = drivers.find((d) => d.id === del.assignedDriverId);
            return (
              <div key={del.id} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 rounded-xl space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{del.customerName}</p>
                    <p className="text-xs text-brand-600 dark:text-brand-400 font-medium">{driver ? driver.name : 'Unassigned'}</p>
                  </div>
                  {getStatusBadge(del.status)}
                </div>
                <p className="text-xs text-slate-500">{del.pickupLocation} → {del.dropLocation}</p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-2">
                  <span>Payload: {del.packageWeight} kg</span>
                  <div className="flex items-center gap-3">
                    {onOpenDeliveryRoute && (
                      <button
                        onClick={() => onOpenDeliveryRoute(del)}
                        className="text-indigo-500 hover:text-indigo-400 font-semibold flex items-center gap-1"
                      >
                        <RouteIcon className="w-3 h-3" /> Route Map
                      </button>
                    )}
                    <button onClick={() => onOpenMessageModal(del.id)} className="text-brand-600 dark:text-brand-400 hover:text-brand-500 font-semibold">
                      Message Driver →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AdminMapTab;
