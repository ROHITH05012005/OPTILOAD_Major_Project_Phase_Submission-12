import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  FileSpreadsheet,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Radio,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { BookingRequest, CustomerProfile, DeliveryData, DriverData, FirestoreService, MessageData } from '../services/firestoreService';
import { DispatchRecommendation, recommendConsolidatedBatchDispatch } from '../services/dispatchAi';
import { buildStopsFromBookings, buildStopsFromDelivery, saveSyncedRoutePayload } from '../services/routeSync';
import { StorageService } from '../services/storage';
import { wsTelemetryService } from '../services/websocket';
import { LiveTelemetryItem } from '../components/admin/AdminHelpers';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminDeliveriesTab } from '../components/admin/AdminDeliveriesTab';
import { AdminDriversTab } from '../components/admin/AdminDriversTab';
import { AdminBookingsTab } from '../components/admin/AdminBookingsTab';
import { AdminCustomersTab } from '../components/admin/AdminCustomersTab';
import { AdminMessagesTab } from '../components/admin/AdminMessagesTab';
import { AdminModals } from '../components/admin/AdminModals';
import { createUserWithEmailAndPassword, db, doc, secondaryAuth, serverTimestamp, setDoc, signOut, updateProfile } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isValidEmail, validateIndianDrivingLicense, validateIndianPhone, validateUsername } from '../services/validation';

const AdminMapTab = lazy(() => import('../components/admin/AdminMapTab'));

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { userRole, logout } = useAuth();
  const toast = useToast();
  const isAdmin = userRole === 'admin';

  const [activeTab, setActiveTab] = useState<'overview' | 'deliveries' | 'drivers' | 'bookings' | 'customers' | 'map' | 'messages'>('overview');
  const [deliveries, setDeliveries] = useState<DeliveryData[]>([]);
  const [drivers, setDrivers] = useState<DriverData[]>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryData | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingRequest | null>(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [showBookingItemsModal, setShowBookingItemsModal] = useState(false);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [messagesMap, setMessagesMap] = useState<Record<string, MessageData[]>>({});
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAddDriverForm, setShowAddDriverForm] = useState(false);
  const [showEditDriverForm, setShowEditDriverForm] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<DriverData | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<LiveTelemetryItem[]>([]);

  // AI Consolidated / Single Dispatch Approval State
  const [approvalBookings, setApprovalBookings] = useState<BookingRequest[]>([]);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalRecommendation, setApprovalRecommendation] = useState<DispatchRecommendation | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedAssignDriverId, setSelectedAssignDriverId] = useState('');

  const [driverFormData, setDriverFormData] = useState({
    username: '',
    password: '',
    email: '',
    name: '',
    phone: '',
    licenseNumber: '',
    truckId: '',
  });

  const [formData, setFormData] = useState({
    customerName: '',
    customerPhone: '',
    pickupLocation: '',
    dropLocation: '',
    packageWeight: 0,
    packageNotes: '',
    scheduledTime: '',
  });

  useEffect(() => {
    const unsubDeliveries = FirestoreService.subscribeDeliveries((dels) => {
      setDeliveries(dels);
      dels.forEach(async (del) => {
        const msgs = await FirestoreService.getMessagesByDelivery(del.id);
        setMessagesMap((prev) => ({ ...prev, [del.id]: msgs }));
      });
    });
    const unsubDrivers = FirestoreService.subscribeDrivers(setDrivers);
    const unsubBookings = FirestoreService.subscribeBookings(setBookings);
    const unsubCustomers = FirestoreService.subscribeCustomers(setCustomers);
    return () => {
      unsubDeliveries();
      unsubDrivers();
      unsubBookings();
      unsubCustomers();
    };
  }, []);

  useEffect(() => {
    if (showMessageModal && selectedDelivery) {
      return FirestoreService.subscribeMessages(selectedDelivery.id, (msgs) => {
        setMessages(msgs);
        setMessagesMap((prev) => ({ ...prev, [selectedDelivery.id]: msgs }));
      });
    }
  }, [showMessageModal, selectedDelivery]);

  useEffect(() => {
    const unsubWs = wsTelemetryService.subscribe((telemetryList) => {
      if (telemetryList?.length) setLiveTelemetry(telemetryList);
    });
    const fetchTelemetry = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/telemetry/live`);
        if (res.ok) {
          const data = await res.json();
          if (data?.telemetry) setLiveTelemetry(data.telemetry);
        }
      } catch {
        // Offline / static mode
      }
    };
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 5000);
    return () => {
      unsubWs();
      clearInterval(interval);
    };
  }, []);

  const resetDriverForm = () => {
    setDriverFormData({ username: '', password: '', email: '', name: '', phone: '', licenseNumber: '', truckId: '' });
    setSelectedDriver(null);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleUpdateDelivery = async () => {
    if (!selectedDelivery) return;
    await FirestoreService.updateDelivery(selectedDelivery.id, {
      customerName: formData.customerName,
      customerPhone: formData.customerPhone,
      pickupLocation: formData.pickupLocation,
      dropLocation: formData.dropLocation,
      packageWeight: formData.packageWeight,
      packageNotes: formData.packageNotes,
      scheduledTime: formData.scheduledTime,
    });
    setShowEditForm(false);
    setSelectedDelivery(null);
  };

  // Trigger AI optimal truck + route + driver modal for 1 or N customer bookings
  const handleStartBatchApprove = async (targetBookings: BookingRequest[]) => {
    if (targetBookings.length === 0) return;
    setApprovalBookings(targetBookings);
    setApprovalLoading(true);
    setApprovalRecommendation(null);
    setSelectedVehicleId('');
    setSelectedAssignDriverId('');
    try {
      const rec = await recommendConsolidatedBatchDispatch({
        bookings: targetBookings,
        drivers,
        deliveries,
      });
      setApprovalRecommendation(rec);
      setSelectedVehicleId(rec.recommendedVehicle.id);
      setSelectedAssignDriverId(rec.recommendedDriver?.id || drivers[0]?.id || '');
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleStartApproveBooking = async (booking: BookingRequest) => {
    await handleStartBatchApprove([booking]);
  };

  const handleOpenIn3DOptimizer = () => {
    if (!approvalRecommendation) return;
    StorageService.saveItems(approvalRecommendation.combinedItems);
    if (selectedVehicleId) {
      StorageService.saveSelectedVehicleId(selectedVehicleId);
    }
    const mode = approvalBookings[0]?.transportMode;
    navigate(mode === 'air' ? '/air-optimizer' : mode === 'sea' ? '/sea-optimizer' : '/optimizer');
  };

  const handleOpenBookingRoute = (booking: BookingRequest) => {
    const mode = (booking.transportMode || 'road') as 'road' | 'air' | 'sea';
    saveSyncedRoutePayload({
      id: `booking:${booking.id}`,
      label: `${booking.customerName}: ${booking.pickupLocation.split(',')[0]} → ${booking.dropLocation.split(',')[0]}`,
      mode,
      stops: buildStopsFromBookings([booking]),
    });
    const base = mode === 'air' ? '/air-route' : mode === 'sea' ? '/sea-route' : '/route';
    navigate(`${base}?bookingId=${encodeURIComponent(booking.id)}`);
  };

  const handleOpenInRoutePlanner = () => {
    if (approvalBookings.length === 0) return;
    const mode = (approvalBookings[0]?.transportMode || 'road') as 'road' | 'air' | 'sea';
    const stops = buildStopsFromBookings(approvalBookings);
    const id =
      approvalBookings.length === 1
        ? `booking:${approvalBookings[0].id}`
        : `batch-${approvalBookings.map((b) => b.id).join('-')}`;
    saveSyncedRoutePayload({
      id,
      label:
        approvalBookings.length > 1
          ? `Batch (${approvalBookings.length} Customers): ${approvalBookings[0].pickupLocation.split(',')[0]} → ${approvalBookings[approvalBookings.length - 1].dropLocation.split(',')[0]}`
          : `${approvalBookings[0].customerName}: ${approvalBookings[0].pickupLocation.split(',')[0]} → ${approvalBookings[0].dropLocation.split(',')[0]}`,
      mode,
      stops,
    });
    setApprovalBookings([]);
    setApprovalRecommendation(null);
    const base = mode === 'air' ? '/air-route' : mode === 'sea' ? '/sea-route' : '/route';
    navigate(
      approvalBookings.length === 1 ? `${base}?bookingId=${encodeURIComponent(approvalBookings[0].id)}` : base
    );
  };

  const handleOpenDeliveryRoute = (delivery: DeliveryData) => {
    const mode = (delivery.transportMode || 'road') as 'road' | 'air' | 'sea';
    saveSyncedRoutePayload({
      id: `delivery:${delivery.id}`,
      label: `${delivery.customerName}: ${delivery.pickupLocation.split(',')[0]} → ${delivery.dropLocation.split(',')[0]}`,
      mode,
      stops: buildStopsFromDelivery(delivery, bookings),
    });
    const base = mode === 'air' ? '/air-route' : mode === 'sea' ? '/sea-route' : '/route';
    navigate(`${base}?deliveryId=${encodeURIComponent(delivery.id)}`);
  };

  const handleConfirmApproval = async () => {
    if (approvalBookings.length === 0 || !approvalRecommendation) return;
    const primary = approvalBookings[0];
    const last = approvalBookings[approvalBookings.length - 1];
    const chosenVehicle =
      approvalRecommendation.vehicleEvaluations.find((e) => e.vehicle.id === selectedVehicleId)?.vehicle ||
      approvalRecommendation.recommendedVehicle;
    const assignedId = selectedAssignDriverId || undefined;
    const isConsolidated = approvalBookings.length > 1;

    const consolidatedName = isConsolidated
      ? `Consolidated (${approvalBookings.length} Orders): ${approvalBookings.map((b) => b.customerName.split(' ')[0]).join(', ')}`
      : primary.customerName;

    const createdDelivery = await FirestoreService.createDelivery({
      customerId: primary.customerId || `customer-${Date.now()}`,
      customerName: consolidatedName,
      customerPhone: primary.customerPhone,
      pickupLocation: primary.pickupLocation,
      dropLocation: isConsolidated
        ? approvalRecommendation.optimizedStopOrder.join(' → ')
        : primary.dropLocation,
      pickupCoords: primary.pickupCoords,
      dropCoords: last.dropCoords,
      transportMode: primary.transportMode || 'road',
      distanceKm: approvalRecommendation.estimatedDistanceKm,
      recommendedEtaMinutes: approvalRecommendation.estimatedTransitMinutes,
      recommendedDeliveryWindow: primary.recommendedDeliveryWindow,
      packageWeight: approvalRecommendation.totalWeightKg,
      packageNotes: `${isConsolidated ? `LTL Batch (${approvalBookings.length} customers)` : 'Customer order'} · Truck: ${chosenVehicle.name} (${approvalRecommendation.volumeUtilization}% vol, LIFO ${approvalRecommendation.lifoScore}%)`,
      scheduledTime: primary.scheduledTime,
      assignedDriverId: assignedId,
      bookingId: primary.id,
      bookingIds: approvalBookings.map((b) => b.id),
      recommendedTruckId: chosenVehicle.id,
      recommendedTruckName: chosenVehicle.name,
      optimizedStops: approvalRecommendation.optimizedStopOrder,
      status: assignedId ? 'assigned' : 'approved',
    });

    // Save consolidated cargo items & vehicle to cloud workspace so 3D Optimizer reflects the live batch
    StorageService.saveItems(approvalRecommendation.combinedItems);
    StorageService.saveSelectedVehicleId(chosenVehicle.id);

    await Promise.all(
      approvalBookings.map((b) =>
        FirestoreService.updateBookingStatus(b.id, 'approved', {
          assignedDriverId: assignedId,
          deliveryId: createdDelivery.id,
        })
      )
    );

    if (assignedId) {
      await FirestoreService.updateDriver(assignedId, { availabilityStatus: 'busy' });
    }

    setApprovalBookings([]);
    setApprovalRecommendation(null);
    setSelectedVehicleId('');
    setSelectedAssignDriverId('');
  };

  const openMessageModal = async (deliveryId: string) => {
    setSelectedDelivery(deliveries.find((d) => d.id === deliveryId) || null);
    setMessages(await FirestoreService.getMessagesByDelivery(deliveryId));
    setShowMessageModal(true);
  };

  const sendMessage = async () => {
    if (selectedDelivery && newMessage.trim()) {
      const msg = await FirestoreService.sendMessage({
        deliveryId: selectedDelivery.id,
        senderId: 'admin',
        senderRole: 'admin',
        content: newMessage,
      });
      setMessages((prev) => [...prev, msg]);
      setNewMessage('');
    }
  };

  const filteredDeliveries = useMemo(
    () =>
      deliveries.filter((delivery) => {
        const matchesSearch =
          delivery.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          delivery.pickupLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
          delivery.dropLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
          delivery.customerPhone.includes(searchQuery);
        if (!matchesSearch) return false;
        if (statusFilter === 'all') return true;
        if (statusFilter === 'pending') return delivery.status === 'pending';
        if (statusFilter === 'in-progress') return ['in-progress', 'on-the-way', 'picked-up', 'assigned'].includes(delivery.status);
        if (statusFilter === 'completed') return ['completed', 'delivered'].includes(delivery.status);
        if (statusFilter === 'cancelled') return delivery.status === 'cancelled';
        return true;
      }),
    [deliveries, searchQuery, statusFilter]
  );

  const activeCount = deliveries.filter((d) => ['in-progress', 'on-the-way', 'picked-up', 'assigned'].includes(d.status)).length;
  const pendingCount = deliveries.filter((d) => d.status === 'pending').length;
  const completedCount = deliveries.filter((d) => ['completed', 'delivered'].includes(d.status)).length;
  const pendingBookingsCount = bookings.filter((b) => b.status === 'pending').length;
  const availableDriversCount = drivers.filter((d) => (d.availabilityStatus || 'available') === 'available').length;
  const assignedDriversCount = drivers.filter((d) =>
    deliveries.some((del) => del.assignedDriverId === d.id && !['completed', 'cancelled', 'delivered'].includes(del.status))
  ).length;
  const fleetUtilizationRate = drivers.length > 0 ? Math.round((assignedDriversCount / drivers.length) * 100) : 0;
  const unassignedDeliveries = deliveries.filter((d) => !d.assignedDriverId && !['completed', 'cancelled'].includes(d.status));

  return (
    <div className="w-full space-y-6 text-slate-900 dark:text-slate-100">
      <header className="border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl shadow-sm overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center py-4 gap-4">
            <div className="flex items-center gap-3">
              <div className="bg-brand-600/10 dark:bg-brand-600/20 border border-brand-500/20 dark:border-brand-500/30 p-2.5 rounded-xl text-brand-600 dark:text-brand-400 shadow-inner">
                <Radio className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Fleet Operations Center</h1>
                  <span className="text-xs bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20 font-medium px-2 py-0.5 rounded-md">
                    Enterprise Admin
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                  AI Dispatch Approval Active • {availableDriversCount}/{drivers.length} Drivers Available • {pendingBookingsCount} Customer Orders Pending
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
              <button
                onClick={() => setActiveTab('bookings')}
                className="flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-md shadow-brand-600/20 transition"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Review Orders ({pendingBookingsCount})</span>
              </button>
              <button
                onClick={() => { resetDriverForm(); setShowAddDriverForm(true); }}
                className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-3.5 py-2 rounded-lg text-sm font-medium transition"
              >
                <User className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <span>Add Driver</span>
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-lg transition"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          <nav className="flex space-x-1 border-t border-slate-200 dark:border-slate-800/60 overflow-x-auto pt-1">
            {[
              { id: 'overview', label: 'Executive Overview', icon: Activity },
              { id: 'bookings', label: `Customer Orders (${pendingBookingsCount} pending)`, icon: FileSpreadsheet, badge: pendingBookingsCount },
              { id: 'deliveries', label: `Deliveries (${deliveries.length})`, icon: Package },
              { id: 'drivers', label: `Fleet & Drivers (${drivers.length})`, icon: Truck },
              { id: 'customers', label: `Customers (${customers.length})`, icon: Users },
              { id: 'map', label: 'Live Operations Map', icon: MapPin },
              { id: 'messages', label: 'Dispatch Comms', icon: MessageSquare },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                    isActive
                      ? 'border-brand-500 text-brand-600 dark:text-brand-400 bg-brand-500/5'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="ml-1 px-1.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
              <span>Active Dispatches</span>
              <Activity className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{activeCount}</span>
              <span className="text-xs text-emerald-500 font-medium">{pendingCount} pending</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${deliveries.length ? (activeCount / deliveries.length) * 100 : 0}%` }} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
              <span>Fleet Allocation</span>
              <Truck className="h-4 w-4 text-brand-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{fleetUtilizationRate}%</span>
              <span className="text-xs text-slate-500">{availableDriversCount} Available</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div className="bg-brand-500 h-full rounded-full" style={{ width: `${fleetUtilizationRate}%` }} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
              <span>Pending Orders</span>
              <FileSpreadsheet className="h-4 w-4 text-amber-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{pendingBookingsCount}</span>
              <span className="text-xs text-amber-500 font-medium">Require AI Dispatch</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div className="bg-amber-500 h-full rounded-full" style={{ width: `${pendingBookingsCount > 0 ? 100 : 0}%` }} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
              <span>Completed Loads</span>
              <CheckCircle className="h-4 w-4 text-purple-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold">{completedCount}</span>
              <span className="text-xs text-purple-500 font-medium">
                {deliveries.length ? Math.round((completedCount / deliveries.length) * 100) : 100}% On-Time
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div className="bg-purple-500 h-full rounded-full" style={{ width: `${deliveries.length ? (completedCount / deliveries.length) * 100 : 100}%` }} />
            </div>
          </div>
        </div>

        {unassignedDeliveries.length > 0 && (
          <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-amber-200">
                  {unassignedDeliveries.length} Dispatch{unassignedDeliveries.length > 1 ? 'es' : ''} Awaiting Driver Assignment
                </h4>
                <p className="text-xs text-amber-300/80">Assign available commercial drivers to commence loading.</p>
              </div>
            </div>
            <button
              onClick={() => { setStatusFilter('all'); setActiveTab('deliveries'); }}
              className="text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 rounded-lg transition whitespace-nowrap"
            >
              Assign Drivers
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          <AdminOverviewTab
            deliveries={deliveries}
            drivers={drivers}
            bookings={bookings}
            pendingBookingsCount={pendingBookingsCount}
            onSwitchTab={setActiveTab}
            onOpenMessageModal={openMessageModal}
            onApproveBooking={handleStartApproveBooking}
          />
        )}

        {activeTab === 'deliveries' && (
          <AdminDeliveriesTab
            deliveries={filteredDeliveries}
            drivers={drivers}
            isAdmin={isAdmin}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            selectedDriverIds={selectedDriverIds}
            onDriverSelectChange={(deliveryId, driverId) => setSelectedDriverIds((prev) => ({ ...prev, [deliveryId]: driverId }))}
            onAssignDriver={async (deliveryId, driverId) => {
              if (driverId) {
                await FirestoreService.assignDriver(deliveryId, driverId);
                await FirestoreService.updateDriver(driverId, { availabilityStatus: 'busy' });
                setSelectedDriverIds((prev) => ({ ...prev, [deliveryId]: '' }));
              }
            }}
            onStatusChange={async (deliveryId, status) => FirestoreService.updateDelivery(deliveryId, { status })}
            onOpenMessageModal={openMessageModal}
            onOpenRoutePlanner={handleOpenDeliveryRoute}
            onOpenEditForm={(delivery) => {
              setSelectedDelivery(delivery);
              setFormData({
                customerName: delivery.customerName,
                customerPhone: delivery.customerPhone,
                pickupLocation: delivery.pickupLocation,
                dropLocation: delivery.dropLocation,
                packageWeight: delivery.packageWeight,
                packageNotes: delivery.packageNotes,
                scheduledTime: delivery.scheduledTime,
              });
              setShowEditForm(true);
            }}
            onDeleteDelivery={async (id) => {
              const ok = await toast.confirmAction({
                title: 'Delete Delivery?',
                message: 'Are you sure you want to permanently remove this delivery?',
                confirmLabel: 'Delete Delivery',
                danger: true,
              });
              if (ok) {
                await FirestoreService.deleteDelivery(id);
                toast.success('Delivery deleted.');
              }
            }}
          />
        )}

        {activeTab === 'drivers' && (
          <AdminDriversTab
            drivers={drivers}
            deliveries={deliveries}
            isAdmin={isAdmin}
            onAddDriver={() => { resetDriverForm(); setShowAddDriverForm(true); }}
            onEditDriver={(driver) => {
              setSelectedDriver(driver);
              setDriverFormData({
                username: driver.username,
                password: '',
                email: driver.email || '',
                name: driver.name,
                phone: driver.phone,
                licenseNumber: driver.licenseNumber,
                truckId: driver.truckId || '',
              });
              setShowEditDriverForm(true);
            }}
            onDeleteDriver={async (id) => {
              const ok = await toast.confirmAction({
                title: 'Remove Driver?',
                message: 'This driver will lose access to the Driver Mobile Console immediately.',
                confirmLabel: 'Remove Driver',
                danger: true,
              });
              if (ok) {
                await FirestoreService.deleteDriver(id);
                toast.success('Driver removed.');
              }
            }}
          />
        )}

        {activeTab === 'bookings' && (
          <AdminBookingsTab
            bookings={bookings}
            drivers={drivers}
            deliveries={deliveries}
            isAdmin={isAdmin}
            onInspectItems={(booking) => { setSelectedBooking(booking); setShowBookingItemsModal(true); }}
            onApproveBooking={handleStartApproveBooking}
            onApproveBatch={handleStartBatchApprove}
            onOpenBookingRoute={handleOpenBookingRoute}
            onRejectBooking={async (id) => {
              const ok = await toast.confirmAction({
                title: 'Reject Customer Order?',
                message: 'The customer will see this booking marked as rejected.',
                confirmLabel: 'Reject Order',
                danger: true,
              });
              if (ok) {
                await FirestoreService.updateBookingStatus(id, 'rejected');
                toast.info('Customer order rejected.');
              }
            }}
          />
        )}

        {activeTab === 'customers' && (
          <AdminCustomersTab
            customers={customers}
            bookings={bookings}
            deliveries={deliveries}
            onSwitchToOrders={() => setActiveTab('bookings')}
            onOpenBookingRoute={handleOpenBookingRoute}
          />
        )}

        {activeTab === 'map' && (
          <Suspense fallback={<div className="h-[520px] flex items-center justify-center bg-slate-900 rounded-2xl text-slate-400 text-xs">Loading Operations Map...</div>}>
            <AdminMapTab
              liveTelemetry={liveTelemetry}
              deliveries={deliveries}
              drivers={drivers}
              onOpenMessageModal={openMessageModal}
              onOpenDeliveryRoute={handleOpenDeliveryRoute}
            />
          </Suspense>
        )}

        {activeTab === 'messages' && (
          <AdminMessagesTab
            deliveries={deliveries}
            drivers={drivers}
            messagesMap={messagesMap}
            onOpenMessageModal={openMessageModal}
          />
        )}
      </main>

      <AdminModals
        showEditForm={showEditForm}
        setShowEditForm={setShowEditForm}
        selectedDelivery={selectedDelivery}
        formData={formData}
        setFormData={setFormData}
        onUpdateDelivery={handleUpdateDelivery}
        showMessageModal={showMessageModal}
        setShowMessageModal={setShowMessageModal}
        messages={messages}
        newMessage={newMessage}
        setNewMessage={setNewMessage}
        onSendMessage={sendMessage}
        showAddDriverForm={showAddDriverForm}
        setShowAddDriverForm={setShowAddDriverForm}
        showEditDriverForm={showEditDriverForm}
        setShowEditDriverForm={setShowEditDriverForm}
        driverFormData={driverFormData}
        setDriverFormData={setDriverFormData}
        onAddDriver={async () => {
          const fullName = driverFormData.name.trim();
          const emailClean = driverFormData.email.trim().toLowerCase();
          if (fullName.length < 2) {
            toast.error('Please enter the driver full name.');
            return;
          }
          if (!isValidEmail(emailClean)) {
            toast.error('Please enter a valid driver login email address.');
            return;
          }
          const userCheck = validateUsername(driverFormData.username);
          if (!userCheck.ok) {
            toast.error(userCheck.error!);
            return;
          }
          if ((driverFormData.password || '').length < 6) {
            toast.error('Driver password must be at least 6 characters.');
            return;
          }
          const phoneCheck = validateIndianPhone(driverFormData.phone);
          if (!phoneCheck.ok) {
            toast.error(phoneCheck.error!);
            return;
          }
          const dlCheck = validateIndianDrivingLicense(driverFormData.licenseNumber);
          if (!dlCheck.ok) {
            toast.error(dlCheck.error!);
            return;
          }

          const duplicate = drivers.find(
            (d) =>
              (d.email || '').trim().toLowerCase() === emailClean ||
              (d.username || '').trim().toLowerCase() === userCheck.normalized.toLowerCase() ||
              (d.licenseNumber || '').toUpperCase().replace(/[\s-]/g, '') === dlCheck.normalized
          );
          if (duplicate) {
            toast.error('A driver with this email, username, or driving license already exists.');
            return;
          }

          // Provision Firebase Auth identity first via secondary app so Admin stays signed in
          let authUid = '';
          try {
            const cred = await createUserWithEmailAndPassword(secondaryAuth, emailClean, driverFormData.password);
            authUid = cred.user.uid;
            await updateProfile(cred.user, { displayName: fullName }).catch(() => {});
            await signOut(secondaryAuth).catch(() => {});
          } catch (err: any) {
            const code = err?.code;
            toast.error(
              code === 'auth/email-already-in-use'
                ? 'This email is already registered in Authentication. Use a unique driver email.'
                : code === 'auth/invalid-email'
                  ? 'Invalid email address format.'
                  : err?.message || 'Failed to provision driver Firebase Auth account.'
            );
            return;
          }

          const created = await FirestoreService.addDriver({
            username: userCheck.normalized,
            password: driverFormData.password,
            email: emailClean,
            name: fullName,
            phone: phoneCheck.normalized,
            licenseNumber: dlCheck.normalized,
            truckId: driverFormData.truckId || undefined,
            availabilityStatus: 'available',
            ...(authUid ? { authUid } : {}),
          } as any);

          // Store username -> email lookup directory (no sensitive fields) for driver username login
          await setDoc(
            doc(db, 'driver_directory', userCheck.normalized.toLowerCase()),
            { email: emailClean, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});

          if (authUid) {
            await setDoc(
              doc(db, 'users', authUid),
              {
                uid: authUid,
                email: emailClean,
                displayName: fullName,
                role: 'driver',
                driverId: created.id,
                createdAt: serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
          }

          toast.success(`Driver ${fullName} registered (${dlCheck.normalized}).`);
          setShowAddDriverForm(false);
          resetDriverForm();
        }}
        onUpdateDriver={async () => {
          if (!selectedDriver) return;
          const fullName = driverFormData.name.trim();
          const emailClean = driverFormData.email.trim().toLowerCase();
          if (fullName.length < 2) {
            toast.error('Please enter the driver full name.');
            return;
          }
          if (!isValidEmail(emailClean)) {
            toast.error('Please enter a valid driver login email address.');
            return;
          }
          const phoneCheck = validateIndianPhone(driverFormData.phone);
          if (!phoneCheck.ok) {
            toast.error(phoneCheck.error!);
            return;
          }
          const dlCheck = validateIndianDrivingLicense(driverFormData.licenseNumber);
          if (!dlCheck.ok) {
            toast.error(dlCheck.error!);
            return;
          }
          if (driverFormData.password && driverFormData.password.length < 6) {
            toast.error('Password must be at least 6 characters.');
            return;
          }
          const duplicateDl = drivers.find(
            (d) =>
              d.id !== selectedDriver.id &&
              (d.licenseNumber || '').toUpperCase().replace(/[\s-]/g, '') === dlCheck.normalized
          );
          if (duplicateDl) {
            toast.error(`Driving License ${dlCheck.normalized} is already assigned to another driver.`);
            return;
          }

          await FirestoreService.updateDriver(selectedDriver.id, {
            email: emailClean,
            name: fullName,
            phone: phoneCheck.normalized,
            licenseNumber: dlCheck.normalized,
            truckId: driverFormData.truckId || undefined,
            ...(driverFormData.password ? { password: driverFormData.password } : {}),
          });
          toast.success(`Updated driver ${fullName}.`);
          setShowEditDriverForm(false);
          resetDriverForm();
        }}
        showBookingItemsModal={showBookingItemsModal}
        setShowBookingItemsModal={setShowBookingItemsModal}
        selectedBooking={selectedBooking}
        onApproveBooking={handleStartApproveBooking}
        approvalBookings={approvalBookings}
        approvalLoading={approvalLoading}
        approvalRecommendation={approvalRecommendation}
        selectedVehicleId={selectedVehicleId}
        setSelectedVehicleId={setSelectedVehicleId}
        selectedAssignDriverId={selectedAssignDriverId}
        setSelectedAssignDriverId={setSelectedAssignDriverId}
        onOpenIn3DOptimizer={handleOpenIn3DOptimizer}
        onOpenInRoutePlanner={handleOpenInRoutePlanner}
        onCloseApprovalModal={() => { setApprovalBookings([]); setApprovalRecommendation(null); }}
        onConfirmApproval={handleConfirmApproval}
      />
    </div>
  );
};
