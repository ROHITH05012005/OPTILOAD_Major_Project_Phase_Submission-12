import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Anchor,
  ArrowRight,
  CheckCircle,
  Clock,
  Edit2,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Package,
  Phone,
  Plane,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CameraDimensionScanner } from '../components/CameraDimensionScanner';
import { LocationAutocomplete } from '../components/LocationAutocomplete';
import {
  CustomerEtaRecommendation,
  estimateCustomerDeliveryWindow,
  extractBookingWeightKg,
} from '../services/dispatchAi';
import {
  DeliveryData,
  DeliveryPriority,
  DriverData,
  FirestoreService,
  TransportModality,
} from '../services/firestoreService';
import { useAuth } from '../contexts/AuthContext';

interface Dimensions {
  length: number;
  width: number;
  height: number;
}

interface ItemDetails {
  id: string;
  name: string;
  quantity: number;
  weight: number;
  dimensions: Dimensions;
  fragile: boolean;
  stackable: boolean;
}

function getDefaultPickupIso(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const BookService: React.FC = () => {
  const navigate = useNavigate();
  const { customerId, username, userEmail } = useAuth();
  const storedName = username || '';

  const [transportMode, setTransportMode] = useState<TransportModality>('road');
  const [deliveryPriority, setDeliveryPriority] = useState<DeliveryPriority>('balanced');
  const [inputMode, setInputMode] = useState<'excel' | 'manual'>('manual');
  const [showScanner, setShowScanner] = useState(false);

  const [formData, setFormData] = useState({
    customerName: storedName === 'Guest' ? '' : storedName,
    customerPhone: '',
    pickupLocation: '',
    pickupCity: '',
    dropLocation: '',
    dropCity: '',
    scheduledTime: getDefaultPickupIso(),
  });

  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropCoords, setDropCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [drivers, setDrivers] = useState<DriverData[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryData[]>([]);

  const [etaLoading, setEtaLoading] = useState(false);
  const [etaRec, setEtaRec] = useState<CustomerEtaRecommendation | null>(null);
  const [etaRefreshKey, setEtaRefreshKey] = useState(0);

  const [file, setFile] = useState<File | null>(null);
  const [parsedItems, setParsedItems] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [items, setItems] = useState<ItemDetails[]>([]);
  const [currentItem, setCurrentItem] = useState<ItemDetails>({
    id: '',
    name: '',
    quantity: 1,
    weight: 0,
    dimensions: { length: 0, width: 0, height: 0 },
    fragile: false,
    stackable: false,
  });
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsubDrivers = FirestoreService.subscribeDrivers(setDrivers);
    const unsubDeliveries = FirestoreService.subscribeDeliveries(setDeliveries);
    return () => {
      unsubDrivers();
      unsubDeliveries();
    };
  }, []);

  const totalCargoWeightKg = useMemo(() => {
    const activeItems = inputMode === 'excel' ? parsedItems : items;
    return extractBookingWeightKg(activeItems);
  }, [inputMode, parsedItems, items]);

  const fleetSignature = useMemo(
    () =>
      drivers.map((d) => `${d.id}:${d.availabilityStatus || 'available'}`).join('|') +
      '::' +
      deliveries.map((d) => `${d.id}:${d.status}:${d.assignedDriverId || ''}`).join('|'),
    [drivers, deliveries]
  );

  useEffect(() => {
    if (!pickupCoords || !dropCoords) {
      setEtaRec(null);
      return;
    }

    let cancelled = false;
    setEtaLoading(true);
    estimateCustomerDeliveryWindow({
      mode: transportMode,
      deliveryPriority,
      pickup: {
        address: formData.pickupLocation,
        city: formData.pickupCity || formData.pickupLocation,
        lat: pickupCoords.lat,
        lng: pickupCoords.lng,
      },
      drop: {
        address: formData.dropLocation,
        city: formData.dropCity || formData.dropLocation,
        lat: dropCoords.lat,
        lng: dropCoords.lng,
      },
      pickupTimeIso: formData.scheduledTime,
      totalWeightKg: totalCargoWeightKg,
      drivers,
      deliveries,
    })
      .then((rec) => {
        if (cancelled) return;
        setEtaRec(rec);
      })
      .finally(() => {
        if (!cancelled) setEtaLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    pickupCoords?.lat,
    pickupCoords?.lng,
    dropCoords?.lat,
    dropCoords?.lng,
    formData.scheduledTime,
    transportMode,
    deliveryPriority,
    totalCargoWeightKg,
    fleetSignature,
    etaRefreshKey,
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      setIsUploading(true);
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const workbook = XLSX.read(evt.target?.result, { type: 'binary' });
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          setParsedItems(XLSX.utils.sheet_to_json(sheet));
          setUploadSuccess(true);
          setError('');
        } catch {
          setError('Failed to parse Excel file. Please upload a valid .xlsx or .csv file.');
          setUploadSuccess(false);
        } finally {
          setIsUploading(false);
        }
      };
      reader.readAsBinaryString(selectedFile);
    }
  };

  const handleSaveItem = () => {
    if (!currentItem.name.trim()) {
      setError('Please enter an item name.');
      return;
    }
    if (editingItemId) {
      setItems(items.map((item) => (item.id === editingItemId ? { ...currentItem, id: editingItemId } : item)));
      setEditingItemId(null);
    } else {
      setItems([...items, { ...currentItem, id: `item-${Date.now()}` }]);
    }
    setCurrentItem({
      id: '',
      name: '',
      quantity: 1,
      weight: 0,
      dimensions: { length: 0, width: 0, height: 0 },
      fragile: false,
      stackable: false,
    });
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!pickupCoords || !dropCoords) {
      setError('Please select verified Pickup and Drop locations from the dropdown suggestions.');
      return;
    }

    const itemsToSubmit = inputMode === 'excel' ? parsedItems : items;
    if (itemsToSubmit.length === 0) {
      setError(
        inputMode === 'excel'
          ? 'Please upload a valid Excel file with cargo items.'
          : 'Please add at least one cargo item.'
      );
      return;
    }

    if (!customerId || customerId === 'guest-customer') {
      setError('Please sign in with your Customer account before placing an order.');
      return;
    }

    setSubmitting(true);
    try {
      const scheduled =
        formData.scheduledTime || etaRec?.recommendedDeliveryIso || new Date(Date.now() + 86400000).toISOString();
      await FirestoreService.createBooking({
        customerId,
        customerEmail: userEmail || undefined,
        customerName: formData.customerName.trim(),
        customerPhone: formData.customerPhone.trim(),
        pickupLocation: formData.pickupCity ? `${formData.pickupLocation}, ${formData.pickupCity}` : formData.pickupLocation,
        dropLocation: formData.dropCity ? `${formData.dropLocation}, ${formData.dropCity}` : formData.dropLocation,
        pickupCoords,
        dropCoords,
        transportMode,
        deliveryPriority,
        distanceKm: etaRec?.distanceKm,
        recommendedEtaMinutes: etaRec?.totalEstimatedMinutes,
        recommendedDeliveryWindow: etaRec?.recommendedWindowLabel,
        aiEtaSummary: etaRec
          ? `${etaRec.distanceKm} km · ${etaRec.availableDriversCount}/${etaRec.totalDriversCount} drivers ready · ${etaRec.engineNote}`
          : undefined,
        scheduledTime: scheduled,
        items: itemsToSubmit,
      });

      navigate('/track', {
        state: {
          placedBanner: 'Order placed! Your shipment is queued for Admin LTL consolidation & AI driver dispatch.',
        },
      });
    } catch (err) {
      console.error('Failed to submit booking:', err);
      setError('Failed to place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const locationCategory = transportMode === 'air' ? 'airport' : transportMode === 'sea' ? 'port' : 'any';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/15 border border-white/20 rounded-full px-3 py-1 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Book Freight Shipment</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight">Ship via Road, Air, or Sea</h1>
            <p className="text-blue-100 text-sm mt-1">
              Verified global locations, real-time AI delivery window prediction, and manual or Excel cargo intake.
            </p>
          </div>

          <Link
            to="/track"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs transition self-start md:self-center"
          >
            <span>Track My Orders</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Step 1: Mode of Transport */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold mb-4 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs flex items-center justify-center font-bold">1</span>
              Choose Transport Modality
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {([
                { id: 'road', title: 'Road Freight (Truck)', desc: 'Door-to-door highway network & OSRM optimization', icon: Truck },
                { id: 'air', title: 'Air Cargo Express', desc: 'Airport-to-airport priority geodesic routing', icon: Plane },
                { id: 'sea', title: 'Maritime Sea Freight', desc: 'Port-to-port container shipping lanes', icon: Anchor },
              ] as const).map(({ id, title, desc, icon: Icon }) => {
                const selected = transportMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTransportMode(id);
                      setPickupCoords(null);
                      setDropCoords(null);
                      setFormData((prev) => ({
                        ...prev,
                        pickupLocation: '',
                        pickupCity: '',
                        dropLocation: '',
                        dropCity: '',
                      }));
                    }}
                    className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      selected
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/30 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Icon className={`w-6 h-6 ${selected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                      {selected && <CheckCircle className="w-4 h-4 text-brand-500" />}
                    </div>
                    <p className="font-bold text-sm">{title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Contact, Verified Locations & AI ETA */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
              <h2 className="text-base font-bold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs flex items-center justify-center font-bold">2</span>
                Customer &amp; Verified Route Locations
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase mb-1.5">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={formData.customerName}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      placeholder="e.g. Rohan Mehta"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase mb-1.5">Phone Number</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      required
                      value={formData.customerPhone}
                      onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-500 uppercase">
                      {transportMode === 'air' ? 'Origin Airport (Verified)' : transportMode === 'sea' ? 'Origin Seaport (Verified)' : 'Pickup Address (Verified)'}
                    </label>
                    {pickupCoords ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="w-3 h-3" /> Verified {pickupCoords.lat.toFixed(3)}°, {pickupCoords.lng.toFixed(3)}°
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">Select from dropdown to verify</span>
                    )}
                  </div>
                  <LocationAutocomplete
                    value={formData.pickupLocation}
                    onChange={(address, city, lat, lng) => {
                      setFormData((prev) => ({ ...prev, pickupLocation: address, pickupCity: city }));
                      setPickupCoords(lat !== undefined && lng !== undefined ? { lat, lng } : null);
                    }}
                    placeholder={
                      transportMode === 'air'
                        ? 'Search origin airport (e.g. Mumbai BOM, Heathrow LHR)...'
                        : transportMode === 'sea'
                          ? 'Search origin seaport (e.g. Nhava Sheva, Singapore)...'
                          : 'Search pickup city, hub, or street...'
                    }
                    global={true}
                    category={locationCategory}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-500 uppercase">
                      {transportMode === 'air' ? 'Destination Airport (Verified)' : transportMode === 'sea' ? 'Destination Seaport (Verified)' : 'Drop Address (Verified)'}
                    </label>
                    {dropCoords ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="w-3 h-3" /> Verified {dropCoords.lat.toFixed(3)}°, {dropCoords.lng.toFixed(3)}°
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">Select from dropdown to verify</span>
                    )}
                  </div>
                  <LocationAutocomplete
                    value={formData.dropLocation}
                    onChange={(address, city, lat, lng) => {
                      setFormData((prev) => ({ ...prev, dropLocation: address, dropCity: city }));
                      setDropCoords(lat !== undefined && lng !== undefined ? { lat, lng } : null);
                    }}
                    placeholder={
                      transportMode === 'air'
                        ? 'Search destination airport (e.g. Delhi DEL, JFK)...'
                        : transportMode === 'sea'
                          ? 'Search destination seaport (e.g. Rotterdam, Mundra)...'
                          : 'Search drop city, warehouse, or address...'
                    }
                    global={true}
                    category={locationCategory}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase mb-1.5">
                    Preferred Pickup Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.scheduledTime}
                    onChange={(e) => setFormData({ ...formData, scheduledTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Choose when your cargo is ready for pickup — AI predicts the estimated delivery time on the right.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase mb-1.5">
                    Delivery Priority (Guides AI Batching &amp; Dispatch)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'economy' as DeliveryPriority, title: 'Economy', hint: 'Batch & save' },
                      { id: 'balanced' as DeliveryPriority, title: 'Balanced', hint: 'Standard SLA' },
                      { id: 'express' as DeliveryPriority, title: 'Express', hint: 'Fastest dispatch' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDeliveryPriority(opt.id)}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          deliveryPriority === opt.id
                            ? 'bg-brand-600 text-white border-brand-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <p className="text-xs font-bold">{opt.title}</p>
                        <p className={`text-[10px] ${deliveryPriority === opt.id ? 'text-blue-100' : 'text-slate-400'}`}>{opt.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 to-indigo-950 text-white border border-indigo-500/30 rounded-2xl p-6 shadow-lg flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-300" />
                    <h3 className="font-bold text-base">AI Delivery Window</h3>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/30 text-indigo-200">
                    Live Fleet + ML
                  </span>
                </div>

                {!pickupCoords || !dropCoords ? (
                  <div className="py-8 text-center text-slate-300/80 text-xs space-y-2 border border-dashed border-slate-700 rounded-xl px-4">
                    <MapPin className="w-8 h-8 mx-auto text-indigo-400 opacity-70" />
                    <p>Select verified Pickup &amp; Drop locations to compute dynamic driver availability, route distance, and AI-recommended delivery ETA.</p>
                  </div>
                ) : etaLoading ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-indigo-200 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>Checking live driver availability &amp; delay ML model...</span>
                  </div>
                ) : etaRec ? (
                  <div className="space-y-3">
                    <div className="bg-white/10 border border-white/15 rounded-xl p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] uppercase tracking-wider text-indigo-200 font-semibold">AI Estimated Delivery Time</p>
                        <span className="text-[10px] font-mono text-indigo-200/70">Updated {etaRec.updatedAtLabel}</span>
                      </div>
                      <p className="text-lg font-black text-emerald-300 mt-1">{etaRec.recommendedWindowLabel}</p>
                      <p className="text-[11px] text-indigo-200/80 mt-1">
                        From pickup ({formData.scheduledTime ? new Date(formData.scheduledTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Now'}): {etaRec.transitDurationLabel} transit + {etaRec.queueWaitMinutes}m prep/queue + {etaRec.delayBufferMinutes}m AI buffer
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="bg-slate-950/50 border border-white/10 rounded-xl p-3">
                        <span className="text-[10px] text-slate-400 uppercase block">Verified Distance</span>
                        <span className="font-bold text-white">{etaRec.distanceKm} km ({etaRec.transitDurationLabel})</span>
                      </div>
                      <div className="bg-slate-950/50 border border-white/10 rounded-xl p-3">
                        <span className="text-[10px] text-slate-400 uppercase block">Drivers Available</span>
                        <span className={`font-bold ${etaRec.availableDriversCount > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {etaRec.availableDriversCount} / {etaRec.totalDriversCount} Ready
                        </span>
                      </div>
                      <div className="bg-slate-950/50 border border-white/10 rounded-xl p-3">
                        <span className="text-[10px] text-slate-400 uppercase block">Queue + Prep</span>
                        <span className="font-bold text-white">{etaRec.queueWaitMinutes} min</span>
                      </div>
                      <div className="bg-slate-950/50 border border-white/10 rounded-xl p-3">
                        <span className="text-[10px] text-slate-400 uppercase block">Delay Risk Buffer</span>
                        <span className="font-bold text-amber-300">+{etaRec.delayBufferMinutes}m ({etaRec.riskLevel})</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEtaRefreshKey((k) => k + 1)}
                      className="w-full py-2 bg-indigo-500 hover:bg-indigo-400 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Recalculate Delivery Window
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Step 3: Cargo Details */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs flex items-center justify-center font-bold">3</span>
                Cargo Manifest ({totalCargoWeightKg} kg est.)
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInputMode('manual')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    inputMode === 'manual' ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Package className="w-4 h-4" /> Manual Entry
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('excel')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    inputMode === 'excel' ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" /> Excel Upload
                </button>
              </div>
            </div>

            {inputMode === 'manual' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Item Name</label>
                    <input
                      type="text"
                      value={currentItem.name}
                      onChange={(e) => setCurrentItem({ ...currentItem, name: e.target.value })}
                      placeholder="e.g. Auto Spare Crates"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={currentItem.quantity}
                      onChange={(e) => setCurrentItem({ ...currentItem, quantity: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={currentItem.weight}
                      onChange={(e) => setCurrentItem({ ...currentItem, weight: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-500 uppercase">L × W × H (cm)</label>
                      <button
                        type="button"
                        onClick={() => setShowScanner(true)}
                        className="text-[10px] text-brand-600 dark:text-brand-400 font-bold hover:underline flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" /> AI Scan
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        placeholder="L"
                        value={currentItem.dimensions.length || ''}
                        onChange={(e) =>
                          setCurrentItem({ ...currentItem, dimensions: { ...currentItem.dimensions, length: Number(e.target.value) } })
                        }
                        className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="W"
                        value={currentItem.dimensions.width || ''}
                        onChange={(e) =>
                          setCurrentItem({ ...currentItem, dimensions: { ...currentItem.dimensions, width: Number(e.target.value) } })
                        }
                        className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="H"
                        value={currentItem.dimensions.height || ''}
                        onChange={(e) =>
                          setCurrentItem({ ...currentItem, dimensions: { ...currentItem.dimensions, height: Number(e.target.value) } })
                        }
                        className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex gap-4 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={currentItem.fragile}
                          onChange={(e) => setCurrentItem({ ...currentItem, fragile: e.target.checked })}
                        />
                        <span>Fragile</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={currentItem.stackable}
                          onChange={(e) => setCurrentItem({ ...currentItem, stackable: e.target.checked })}
                        />
                        <span>Stackable</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveItem}
                      className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-xs font-bold"
                    >
                      {editingItemId ? 'Update Item' : 'Add Cargo Item'}
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                      >
                        <div>
                          <p className="font-bold text-sm">{item.name}</p>
                          <p className="text-slate-500">
                            Qty: {item.quantity} · {item.weight} kg
                            {item.dimensions.length > 0 && ` · ${item.dimensions.length}×${item.dimensions.width}×${item.dimensions.height} cm`}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentItem(item);
                              setEditingItemId(item.id);
                            }}
                            className="p-1.5 text-blue-500 hover:bg-blue-500/10 rounded-lg"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setItems(items.filter((i) => i.id !== item.id))}
                            className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center">
                <FileSpreadsheet className="mx-auto h-12 w-12 text-slate-400 mb-3" />
                <label htmlFor="file-upload" className="cursor-pointer font-semibold text-sm text-brand-600 dark:text-brand-400 hover:underline">
                  <span>Click to upload Excel / CSV manifest</span>
                  <input id="file-upload" type="file" className="sr-only" accept=".xlsx,.xls,.csv" onChange={handleFileChange} />
                </label>
                {file && (
                  <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                    {isUploading ? <Upload className="w-4 h-4 animate-bounce" /> : <CheckCircle className="w-4 h-4" />}
                    <span>{file.name} ({parsedItems.length} rows)</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="p-4 bg-red-500/10 text-red-600 dark:text-red-300 rounded-xl border border-red-500/30 flex items-center gap-3 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white py-4 rounded-2xl font-bold text-base shadow-xl transition disabled:opacity-60"
          >
            {submitting ? 'Submitting Order...' : 'Place Freight Order'}
          </button>
        </form>
      </div>

      {showScanner && (
        <CameraDimensionScanner
          onScanComplete={(dims) => {
            setCurrentItem((prev) => ({
              ...prev,
              dimensions: dims,
              weight: prev.weight || Math.round((dims.length * dims.width * dims.height) / 1000),
            }));
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
};
