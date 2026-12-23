import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { MessageSquare, X, Send, Bot, Sparkles, HelpCircle, FileSpreadsheet, CheckCircle, Package, Trash2 } from 'lucide-react';
import { OpenRouterService } from '../services/openrouter';
import { useAuth } from '../contexts/AuthContext';
import { BookingRequest, DeliveryData, DeliveryPriority, DriverData, FirestoreService, TransportModality } from '../services/firestoreService';
import {
  AiOrderDraft,
  createEmptyOrderDraft,
  getMissingDraftFields,
  getNextMissingSlot,
  isBookingIntent,
  mergeDraftPatch,
  normalizeSpreadsheetLoads,
  parseOrderFieldsFromText,
  prepareVerifiedBookingPreview,
  VerifiedBookingPreview,
} from '../services/aiOrderAgent';

interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
  trackShortcut?: boolean;
}

interface CustomerAiMemory {
  savedPhone?: string;
  preferredMode?: TransportModality;
  preferredPriority?: DeliveryPriority;
  lastFocusedOrderId?: string;
  recentRoutes?: string[];
}

export const LandingChatbot: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoggedIn, userRole, customerId, username, userEmail } = useAuth();
  const welcomeMsg = useMemo<ChatMessage>(
    () => ({
      sender: 'bot',
      text: `Namaste${username ? ` ${username}` : ''}! I am OptiLoad AI — your Customer Portal Assistant with conversation memory. I can answer follow-ups about your live orders, explain OptiLoad features & RBAC, and place shipments directly from your chat or Excel cargo files.`,
    }),
    [username]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMsg]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryData[]>([]);
  const [drivers, setDrivers] = useState<DriverData[]>([]);
  const [orderDraft, setOrderDraft] = useState<AiOrderDraft>(createEmptyOrderDraft);
  const [customerMemory, setCustomerMemory] = useState<CustomerAiMemory>({});
  const [pendingPreview, setPendingPreview] = useState<VerifiedBookingPreview | null>(null);
  const [memoryHydrated, setMemoryHydrated] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Hydrate per-customer conversation history, draft, and memory strictly from Cloud Firestore
  useEffect(() => {
    if (!isLoggedIn || userRole !== 'customer' || !customerId) {
      setMemoryHydrated(false);
      return;
    }

    let cancelled = false;
    FirestoreService.loadCustomerAiState(customerId).then((cloud) => {
      if (cancelled) return;
      if (cloud?.history && cloud.history.length > 0) {
        setMessages(cloud.history);
      } else {
        setMessages([welcomeMsg]);
      }
      if (cloud?.memory) {
        setCustomerMemory(cloud.memory);
      }
      if (cloud?.orderDraft) {
        setOrderDraft(cloud.orderDraft);
      }
      setMemoryHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, userRole, customerId, welcomeMsg]);

  // Persist per-customer conversation history, memory & draft strictly in Cloud Firestore
  useEffect(() => {
    if (!memoryHydrated || !customerId || userRole !== 'customer') return;
    void FirestoreService.saveCustomerAiState(customerId, {
      history: messages.slice(-30),
      memory: customerMemory,
      orderDraft: orderDraft.active ? orderDraft : null,
    });
  }, [messages, customerMemory, orderDraft, memoryHydrated, customerId, userRole]);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'customer' || !customerId) {
      setBookings([]);
      setDeliveries([]);
      setDrivers([]);
      return;
    }
    const unsubBookings = FirestoreService.subscribeCustomerBookings(customerId, setBookings);
    const unsubDeliveries = FirestoreService.subscribeDeliveries(setDeliveries);
    const unsubDrivers = FirestoreService.subscribeDrivers(setDrivers);
    return () => {
      unsubBookings();
      unsubDeliveries();
      unsubDrivers();
    };
  }, [isLoggedIn, userRole, customerId]);

  const customerContext = useMemo(() => {
    const orders = bookings
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map((b) => {
        const linkedDelivery = deliveries.find(
          (d) =>
            d.id === b.deliveryId ||
            d.bookingId === b.id ||
            (Array.isArray(d.bookingIds) && d.bookingIds.includes(b.id))
        );
        const driver = linkedDelivery?.assignedDriverId
          ? drivers.find((drv) => drv.id === linkedDelivery.assignedDriverId)
          : undefined;
        return {
          id: b.id,
          shortId: b.id.slice(-6),
          status: b.status,
          milestoneLabel: linkedDelivery?.status || b.status,
          mode: b.transportMode || 'road',
          priority: b.deliveryPriority || 'balanced',
          pickup: b.pickupLocation,
          drop: b.dropLocation,
          pickupTime: b.scheduledTime,
          distanceKm: b.distanceKm,
          etaWindow: b.recommendedDeliveryWindow,
          itemsCount: (b.items || []).length,
          assignedVehicle: linkedDelivery?.recommendedTruckName || null,
          consolidatedBatch: Boolean(linkedDelivery?.bookingIds && linkedDelivery.bookingIds.length > 1),
          driverName: driver?.name || null,
          driverPhone: driver?.phone || null,
        };
      });

    return {
      customerId,
      customerName: username || 'Customer',
      customerEmail: userEmail || '',
      currentPage: location.pathname,
      memory: customerMemory,
      orderDraft: orderDraft.active ? orderDraft : null,
      orders,
    };
  }, [bookings, deliveries, drivers, customerId, username, userEmail, location.pathname, customerMemory, orderDraft]);

  const quickQuestions = [
    'Place a road order Mumbai to Pune tomorrow 10am phone 9876543210, loads: 4 pallets Steel Coils 120kg 100x80x60',
    'What is the status & ETA of my orders?',
    'Who is my assigned driver & vehicle?',
    'Explain OptiLoad features & RBAC privacy',
  ];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  if (!isLoggedIn || userRole !== 'customer' || !customerId) {
    return null;
  }

  const getBotResponse = (input: string): string => {
    const q = input.toLowerCase();
    const parts: string[] = [];

    if (
      q.includes('order') ||
      q.includes('status') ||
      q.includes('track') ||
      q.includes('eta') ||
      q.includes('driver') ||
      q.includes('vehicle') ||
      q.includes('truck') ||
      q.includes('ship') ||
      q.includes('flight') ||
      q.includes('my ')
    ) {
      if (customerContext.orders.length === 0) {
        parts.push(
          `Hi ${customerContext.customerName}, you have 0 orders under your account right now. Use Book Order to submit a Road, Air, or Sea shipment and I can track its live status, vehicle, driver, and ETA for you.`
        );
      } else {
        const summary = customerContext.orders
          .slice(0, 5)
          .map((o) => {
            const drv = o.driverName ? `${o.driverName} (${o.driverPhone || 'N/A'})` : 'Pending assignment';
            const veh = o.assignedVehicle || 'Pending AI vehicle selection';
            return `• #${o.shortId} [${o.mode.toUpperCase()} · ${o.priority.toUpperCase()}]: ${o.pickup} → ${o.drop} | Milestone: ${o.milestoneLabel} | ETA: ${o.etaWindow || 'Calculating'} | Vehicle: ${veh} | Driver: ${drv}`;
          })
          .join('\n');
        parts.push(`Here are your ${customerContext.orders.length} order(s) (strictly private to ${customerContext.customerName}):\n${summary}`);
      }
    }

    if (q.includes('rbac') || q.includes('role') || q.includes('privacy') || q.includes('security') || q.includes('admin')) {
      parts.push(
        'RBAC & Privacy: OptiLoad enforces strict 3-role RBAC — (1) Customer accounts self-register and only access Book Order & Track Orders locked to their own customerId; (2) A single Fleet Admin (admin@logiload.in) creates drivers, consolidates corridor batches, and confirms final dispatch; (3) Admin-created Drivers update duty availability, live GPS, and trip milestones.'
      );
    }

    if (q.includes('batch') || q.includes('window') || q.includes('3d') || q.includes('lifo') || q.includes('feature') || q.includes('how') || q.includes('platform')) {
      parts.push(
        'Platform Workflow: You choose Road, Air, or Sea transport, Preferred Pickup Time, Priority (Economy / Balanced / Express), and Cargo items. AI predicts Estimated Delivery Time from your pickup time using route physics + ML Delay Prediction, then batches compatible orders along corridors & pickup time windows using 3D LIFO Bin Packing for Admin approval.'
      );
    }

    if (parts.length > 0) return parts.join('\n\n');

    return `I am OptiLoad AI for your Customer Portal (${customerContext.customerName}). Ask me about your personal orders, assigned drivers/vehicles, AI Delivery Windows, 3D LIFO load batching, or our 3-role RBAC privacy model.`;
  };

  const finalizePreviewOrPrompt = async (draftToCheck: AiOrderDraft) => {
    const missing = getMissingDraftFields(draftToCheck);
    const nextSlot = getNextMissingSlot(draftToCheck);
    const updatedWithSlot: AiOrderDraft = { ...draftToCheck, lastAskedSlot: nextSlot };
    setOrderDraft(updatedWithSlot);

    if (missing.length > 0) {
      setPendingPreview(null);
      const summaryParts = [
        updatedWithSlot.transportMode ? `Mode: ${updatedWithSlot.transportMode.toUpperCase()}` : null,
        updatedWithSlot.pickupLocation ? `Pickup: ${updatedWithSlot.pickupLocation}` : null,
        updatedWithSlot.dropLocation ? `Drop: ${updatedWithSlot.dropLocation}` : null,
        updatedWithSlot.customerPhone ? `Phone: ${updatedWithSlot.customerPhone}` : null,
        updatedWithSlot.items.length > 0 ? `Loads: ${updatedWithSlot.items.length} entry(s)` : null,
      ].filter(Boolean);

      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: `${summaryParts.length > 0 ? `Got it so far (${summaryParts.join(' · ')}).\n\n` : ''}To prepare your order for confirmation, please provide:\n• ${missing.join('\n• ')}`,
        },
      ]);
      return;
    }

    const prep = await prepareVerifiedBookingPreview(updatedWithSlot, drivers, deliveries);
    if ('error' in prep) {
      setPendingPreview(null);
      setMessages((prev) => [...prev, { sender: 'bot', text: prep.error }]);
      return;
    }

    setPendingPreview(prep.preview);
    setMessages((prev) => [
      ...prev,
      {
        sender: 'bot',
        text: `I've verified your Pickup & Drop coordinates and calculated the AI Estimated Delivery Time (${prep.preview.etaRec.recommendedWindowLabel}). Review the order card below and click "Confirm & Place Order" (or type "confirm").`,
      },
    ]);
  };

  const handleConfirmAndPlaceOrder = async () => {
    if (!pendingPreview || !customerId || placingOrder) return;
    setPlacingOrder(true);
    try {
      const p = pendingPreview;
      const created = await FirestoreService.createBooking({
        customerId,
        customerEmail: userEmail || undefined,
        customerName: username || 'Customer',
        customerPhone: p.draft.customerPhone || '',
        pickupLocation: p.pickupAddress,
        dropLocation: p.dropAddress,
        pickupCoords: p.pickupCoords,
        dropCoords: p.dropCoords,
        transportMode: p.draft.transportMode || 'road',
        deliveryPriority: p.draft.deliveryPriority || 'balanced',
        distanceKm: p.etaRec.distanceKm,
        recommendedEtaMinutes: p.etaRec.totalEstimatedMinutes,
        recommendedDeliveryWindow: p.etaRec.recommendedWindowLabel,
        aiEtaSummary: `${p.etaRec.distanceKm} km · ${p.etaRec.availableDriversCount}/${p.etaRec.totalDriversCount} drivers ready · ${p.etaRec.engineNote}`,
        scheduledTime: p.draft.scheduledTime,
        items: p.draft.items,
      });

      setPendingPreview(null);
      setOrderDraft(createEmptyOrderDraft());
      setCustomerMemory((prev) => ({
        ...prev,
        savedPhone: p.draft.customerPhone || prev.savedPhone,
        preferredMode: p.draft.transportMode || prev.preferredMode,
        preferredPriority: p.draft.deliveryPriority || prev.preferredPriority,
        lastFocusedOrderId: created.id,
        recentRoutes: Array.from(
          new Set([`${p.pickupCity} -> ${p.dropCity}`, ...(prev.recentRoutes || [])])
        ).slice(0, 5),
      }));
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: `Order #${created.id.slice(-6)} placed successfully! It is now queued for Admin LTL consolidation & AI driver assignment.`,
          trackShortcut: true,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: err?.message || 'Could not save booking. Please try again.' },
      ]);
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCancelOrderDraft = () => {
    setOrderDraft(createEmptyOrderDraft());
    setPendingPreview(null);
    setMessages((prev) => [...prev, { sender: 'bot', text: 'Order draft cancelled. Ask me anything or start a new booking anytime!' }]);
  };

  const handleExcelUploadInChat = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const workbook = XLSX.read(evt.target?.result, { type: 'binary' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);
        const parsedLoads = normalizeSpreadsheetLoads(rows);
        if (parsedLoads.length === 0) {
          setMessages((prev) => [...prev, { sender: 'bot', text: `Uploaded ${file.name}, but no cargo rows were found.` }]);
          return;
        }
        const updatedDraft: AiOrderDraft = {
          ...orderDraft,
          active: true,
          items: [...orderDraft.items, ...parsedLoads],
        };
        setOrderDraft(updatedDraft);
        setMessages((prev) => [
          ...prev,
          { sender: 'user', text: `Uploaded cargo file: ${file.name} (${parsedLoads.length} load item(s))` },
        ]);
        await finalizePreviewOrPrompt(updatedDraft);
      } catch {
        setMessages((prev) => [...prev, { sender: 'bot', text: 'Failed to parse spreadsheet. Please upload a valid .xlsx or .csv file.' }]);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const handleClearMemoryAndChat = () => {
    setOrderDraft(createEmptyOrderDraft());
    setPendingPreview(null);
    setMessages([welcomeMsg]);
    if (customerId) {
      void FirestoreService.saveCustomerAiState(customerId, {
        history: [welcomeMsg],
        memory: customerMemory,
        orderDraft: null,
      });
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    // Add user message
    setMessages((prev) => [...prev, { sender: 'user', text }]);
    setInputText('');

    const q = text.trim().toLowerCase();
    if (pendingPreview && /^(confirm|yes|place order|submit|book it|proceed)$/i.test(q)) {
      await handleConfirmAndPlaceOrder();
      return;
    }

    if (orderDraft.active && /\b(cancel|stop|nevermind|discard|reset)\b/i.test(q)) {
      handleCancelOrderDraft();
      return;
    }

    // Track focused order memory when user mentions #shortId
    const shortIdMatch = text.match(/#?([a-zA-Z0-9]{6})\b/);
    if (shortIdMatch) {
      const matched = customerContext.orders.find(
        (o) => o.shortId.toLowerCase() === shortIdMatch[1].toLowerCase()
      );
      if (matched) {
        setCustomerMemory((prev) => ({ ...prev, lastFocusedOrderId: matched.id }));
      }
    }

    setIsTyping(true);

    try {
      const history = messages.slice(-16).map((m) => ({
        role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
        content: typeof m.text === 'string' ? m.text : (m.text as any)?.text || '',
      }));

      if (isBookingIntent(text, orderDraft.active, orderDraft.lastAskedSlot)) {
        // Hydrate draft with remembered phone/mode/priority when starting fresh
        const seedDraft: AiOrderDraft = orderDraft.active
          ? orderDraft
          : {
              ...orderDraft,
              customerPhone: orderDraft.customerPhone || customerMemory.savedPhone,
              deliveryPriority: customerMemory.preferredPriority || orderDraft.deliveryPriority,
            };
        let nextDraft = parseOrderFieldsFromText(text, seedDraft);

        // Remember newly shared phone/mode/priority in customer memory
        if (nextDraft.customerPhone || nextDraft.transportMode) {
          setCustomerMemory((prev) => ({
            ...prev,
            ...(nextDraft.customerPhone ? { savedPhone: nextDraft.customerPhone } : {}),
            ...(nextDraft.transportMode ? { preferredMode: nextDraft.transportMode } : {}),
            ...(nextDraft.deliveryPriority ? { preferredPriority: nextDraft.deliveryPriority } : {}),
          }));
        }

        try {
          const res = await OpenRouterService.generateResponse(text, history, {
            ...customerContext,
            orderDraft: nextDraft,
          });
          const tagMatch = res?.text?.match(/<!--ORDER_DRAFT:([\s\S]*?)-->/);
          if (tagMatch) {
            const parsedPatch = JSON.parse(tagMatch[1]);
            nextDraft = mergeDraftPatch(nextDraft, parsedPatch);
          }
        } catch {
          // Deterministic parser already captured fields
        }

        setOrderDraft(nextDraft);
        await finalizePreviewOrPrompt(nextDraft);
        return;
      }

      const res = await OpenRouterService.generateResponse(text, history, customerContext);
      const cleanText = res?.text ? res.text.replace(/<!--ORDER_DRAFT:[\s\S]*?-->/g, '').trim() : '';
      if (cleanText) {
        setMessages((prev) => [...prev, { sender: 'bot', text: cleanText }]);
      } else {
        setMessages((prev) => [...prev, { sender: 'bot', text: getBotResponse(text) }]);
      }
    } catch (err: any) {
      console.error('Chat error:', err);
      setMessages((prev) => [...prev, { sender: 'bot', text: getBotResponse(text) }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="relative bg-gradient-to-tr from-blue-600 to-purple-600 text-white p-4.5 rounded-full shadow-2xl hover:scale-110 hover:shadow-blue-500/30 transition-all duration-300 group flex items-center justify-center border border-white/10"
        >
          <span className="absolute top-0 right-0 w-3 h-3 bg-emerald-400 rounded-full border border-gray-900 animate-pulse"></span>
          <MessageSquare className="w-6 h-6" />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-500 ease-out whitespace-nowrap text-sm font-semibold ml-0 group-hover:ml-2">
            Ask OptiLoad AI
          </span>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="bg-gray-900 border border-gray-800 rounded-3xl shadow-2xl w-[380px] md:w-[440px] h-[580px] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-300">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-5 flex items-center justify-between text-white border-b border-white/5">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-xl backdrop-blur-md">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm leading-none flex items-center gap-1.5">
                  OptiLoad AI
                  <Sparkles className="w-3.5 h-3.5 text-yellow-300 animate-pulse" />
                </h3>
                <span className="text-[10px] text-blue-100 font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Customer Concierge • Book &amp; Track ({customerContext.orders.length})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearMemoryAndChat}
                title="Clear conversation thread"
                className="text-white/75 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white/80 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Messages log */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gray-950/40">
            {messages.map((msg, i) => (
              <div key={i} className={`flex flex-col gap-1.5 ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`flex gap-3 w-full ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.sender === 'bot' && (
                    <div className="w-8 h-8 rounded-full bg-purple-600/20 border border-purple-500/20 flex items-center justify-center text-purple-400 flex-shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`p-3.5 rounded-2xl max-w-[82%] text-xs leading-relaxed whitespace-pre-line ${
                      msg.sender === 'user'
                        ? 'bg-blue-600 text-white rounded-tr-none'
                        : 'bg-gray-800 text-gray-200 rounded-tl-none border border-gray-700/40'
                    }`}
                  >
                    {typeof msg.text === 'string' ? msg.text : (msg.text as any)?.text || JSON.stringify(msg.text)}
                    {msg.trackShortcut && (
                      <button
                        type="button"
                        onClick={() => navigate('/track')}
                        className="mt-2 block w-full text-center px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition"
                      >
                        Open Track Orders
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Verified Order Confirmation Card */}
            {pendingPreview && (
              <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 space-y-2.5 text-xs shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <Package className="w-4 h-4" />
                    Ready to Place ({(pendingPreview.draft.transportMode || 'road').toUpperCase()} · {pendingPreview.draft.deliveryPriority.toUpperCase()})
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{pendingPreview.totalWeightKg} kg</span>
                </div>
                <p className="text-slate-200 font-medium">
                  {pendingPreview.pickupCity} → {pendingPreview.dropCity} ({pendingPreview.etaRec.distanceKm} km)
                </p>
                <p className="text-[11px] text-slate-400">
                  Pickup: {new Date(pendingPreview.draft.scheduledTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="text-[11px] text-emerald-300 font-semibold">
                  AI Estimated Delivery: {pendingPreview.etaRec.recommendedWindowLabel}
                </p>
                <p className="text-[11px] text-slate-300">
                  Loads: {pendingPreview.draft.items.map((it) => `${it.quantity}× ${it.name} (${it.weight}kg)`).join(', ')}
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={placingOrder}
                    onClick={handleConfirmAndPlaceOrder}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    {placingOrder ? 'Placing...' : 'Confirm & Place Order'}
                  </button>
                  <button
                    type="button"
                    disabled={placingOrder}
                    onClick={handleCancelOrderDraft}
                    className="px-3 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {isTyping && (
              <div className="flex gap-3 justify-start">
                <div className="w-8 h-8 rounded-full bg-purple-600/20 border border-purple-500/20 flex items-center justify-center text-purple-400 flex-shrink-0">
                  <Bot className="w-4 h-4 animate-bounce" />
                </div>
                <div className="bg-gray-800 border border-gray-700/40 px-4 py-3 rounded-2xl rounded-tl-none flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                  <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick suggestions */}
          {messages.length === 1 && !isTyping && (
            <div className="px-5 py-3 border-t border-gray-800/60 bg-gray-950/20">
              <span className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1 mb-2">
                <HelpCircle className="w-3.5 h-3.5" /> Suggested Queries
              </span>
              <div className="flex flex-wrap gap-2">
                {quickQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendMessage(q)}
                    className="text-left text-2xs bg-gray-850 hover:bg-gray-800 text-gray-300 border border-gray-700/65 px-2.5 py-1.5 rounded-lg transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Form input + Excel/CSV Load Upload */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage(inputText);
            }}
            className="p-4 bg-gray-900 border-t border-gray-800/80 flex gap-2 items-center"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUploadInChat}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload Excel/CSV cargo loads"
              className="bg-gray-800 hover:bg-gray-700 text-emerald-400 p-3 rounded-xl border border-gray-700 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask OptiLoad AI or say: book order from X to Y..."
              className="flex-1 bg-gray-950 border border-gray-800 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none transition"
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white p-3 rounded-xl transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
