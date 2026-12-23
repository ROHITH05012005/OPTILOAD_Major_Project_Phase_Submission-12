import React from 'react';
import { DeliveryData, DriverData, MessageData } from '../../services/firestoreService';

interface AdminMessagesTabProps {
  deliveries: DeliveryData[];
  drivers: DriverData[];
  messagesMap: Record<string, MessageData[]>;
  onOpenMessageModal: (deliveryId: string) => void;
}

export const AdminMessagesTab: React.FC<AdminMessagesTabProps> = ({
  deliveries,
  drivers,
  messagesMap,
  onOpenMessageModal,
}) => (
  <div className="space-y-4">
    <div>
      <h3 className="text-lg font-bold text-white">Dispatcher Communications Log</h3>
      <p className="text-xs text-slate-400">Live operational messaging stream with fleet drivers and customers.</p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {deliveries.map((delivery) => {
        const deliveryMessages = messagesMap[delivery.id] || [];
        if (deliveryMessages.length === 0) return null;
        const driver = drivers.find((d) => d.id === delivery.assignedDriverId);
        return (
          <div key={delivery.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex justify-between items-start border-b border-slate-800 pb-2 mb-3">
                <div>
                  <h4 className="font-bold text-sm text-white">{delivery.customerName}</h4>
                  <p className="text-xs text-slate-400">{driver ? `Driver: ${driver.name}` : 'No driver assigned'}</p>
                </div>
                <button
                  onClick={() => onOpenMessageModal(delivery.id)}
                  className="text-xs bg-brand-600/20 text-brand-400 hover:bg-brand-600/30 px-2.5 py-1 rounded-md border border-brand-500/20 font-medium transition"
                >
                  Open Chat
                </button>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {deliveryMessages.slice(-3).map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-2.5 rounded-lg text-xs ${
                      msg.senderRole === 'admin'
                        ? 'bg-brand-600/10 text-brand-200 border border-brand-500/20 ml-4'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 mr-4'
                    }`}
                  >
                    <div className="flex justify-between font-semibold text-[10px] text-slate-400 mb-1">
                      <span>{msg.senderRole === 'admin' ? 'Dispatcher' : 'Driver'}</span>
                      <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p>{msg.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
