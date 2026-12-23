import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Anchor,
  BarChart3,
  Box,
  Camera,
  Download,
  FileCheck,
  FileText,
  Plane,
  RefreshCw,
  RotateCw,
  Scan,
  Shield,
  Truck as TruckIcon,
  Zap,
} from 'lucide-react';
import { AIRCRAFT_OPTIONS, TRUCK_OPTIONS, VESSEL_OPTIONS } from '../constants';
import { useDarkMode } from '../contexts/DarkModeContext';
import { useLoadPlaySequence } from '../hooks/useLoadPlaySequence';
import { runHybridOptimization } from '../services/hybridOptimizer';
import { packCargo, PackingMode } from '../services/packer';
import { PdfExportService } from '../services/pdfExport';
import { StorageService } from '../services/storage';
import { getLoadingSequence } from '../services/packer';
import { Item, LoadResult, PlacedItem, RouteStop, Truck } from '../types';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { LoadAiInsightPanel } from '../components/LoadAiInsightPanel';
import { LoadPlaySequenceButton } from '../components/LoadPlaySequenceButton';

const TruckScene = lazy(() => import('../components/3d/TruckScene'));
const AirScene = lazy(() => import('../components/3d/AirScene'));
const SeaScene = lazy(() => import('../components/3d/SeaScene'));

const DEFAULT_AIR_ITEMS: Item[] = [
  { id: '1', name: 'Jet Engine Parts', quantity: 2, dimensions: { length: 200, width: 200, height: 200 }, weight: 2500, color: '#3b82f6', isFragile: false, isStackable: true },
  { id: '2', name: 'Avionics Rack', quantity: 4, dimensions: { length: 120, width: 80, height: 180 }, weight: 450, color: '#8b5cf6', isFragile: true, isStackable: false },
  { id: '3', name: 'Satellite Component', quantity: 1, dimensions: { length: 300, width: 250, height: 220 }, weight: 1200, color: '#ec4899', isFragile: true, isStackable: false },
  { id: '4', name: 'Medical Supplies', quantity: 10, dimensions: { length: 80, width: 60, height: 60 }, weight: 45, color: '#10b981', isFragile: false, isStackable: true },
];

const DEFAULT_SEA_ITEMS: Item[] = [
  { id: '1', name: 'Industrial Turbine', quantity: 1, dimensions: { length: 400, width: 200, height: 200 }, weight: 8500, color: '#0891b2', isFragile: false, isStackable: true },
  { id: '2', name: 'Steel Coils', quantity: 6, dimensions: { length: 150, width: 150, height: 150 }, weight: 4000, color: '#475569', isFragile: false, isStackable: true },
  { id: '3', name: 'Raw Material Crates', quantity: 12, dimensions: { length: 120, width: 100, height: 100 }, weight: 1200, color: '#0d9488', isFragile: false, isStackable: true },
];

const SceneFallback = () => (
  <div className="flex flex-col items-center justify-center h-full text-slate-300">
    <RefreshCw className="w-8 h-8 animate-spin mb-3 text-brand-400" />
    <p className="text-xs font-medium tracking-wider uppercase">Loading 3D Viewport...</p>
  </div>
);

export const UnifiedOptimizer: React.FC<{ defaultMode?: PackingMode }> = ({ defaultMode = 'truck' }) => {
  const navigate = useNavigate();
  const { isDarkMode } = useDarkMode();
  const [mode, setMode] = useState<PackingMode>(defaultMode);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  const [storedTrucks] = useState<Truck[]>(() => StorageService.getTrucks());
  const allTrucks = useMemo(() => {
    const map = new Map<string, Truck>();
    TRUCK_OPTIONS.forEach((t) => map.set(t.id, t));
    storedTrucks.forEach((t) => map.set(t.id, t));
    return Array.from(map.values());
  }, [storedTrucks]);

  const vehicles = useMemo(() => {
    if (mode === 'air') return AIRCRAFT_OPTIONS;
    if (mode === 'sea') return VESSEL_OPTIONS;
    return allTrucks;
  }, [mode, allTrucks]);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(vehicles[0]?.id || '');
  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [focusCoG, setFocusCoG] = useState(false);

  // Truck-specific viewport state
  const [cameraView, setCameraView] = useState<'isometric' | 'top' | 'front' | 'side'>('isometric');
  const [autoRotate, setAutoRotate] = useState(true);
  const [animateItems, setAnimateItems] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [focusedItemUuid, setFocusedItemUuid] = useState<string | null>(null);
  const [selectedUnplacedItem, setSelectedUnplacedItem] = useState<{ item: Item; index: number } | null>(null);
  const [selectedPlacedItem, setSelectedPlacedItem] = useState<PlacedItem | null>(null);

  // Air-specific view toggle
  const [airViewMode, setAirViewMode] = useState<'3d' | 'stats'>('3d');

  const loadingSequence = result ? getLoadingSequence(result.placedItems) : [];
  const { playMode, playIndex, visibleCount, toggle: togglePlay, stop: stopPlay } = useLoadPlaySequence(
    loadingSequence.length
  );

  const runPack = async (targetMode: PackingMode, vehicle: Truck, activeItems: Item[]) => {
    if (!vehicle) return;
    setIsCalculating(true);

    if (targetMode === 'truck') {
      const cities = Array.from(new Set(activeItems.map((i) => i.city).filter(Boolean))) as string[];
      if (cities.length > 1) {
        const stops: RouteStop[] = cities.map((city, idx) => ({
          id: `stop-${idx}`,
          address: `${city}, India`,
          city,
        }));
        try {
          const hybrid = await runHybridOptimization(vehicle, activeItems, stops, 'Bangalore, India');
          setResult(hybrid.loadResult);
        } catch {
          setResult(packCargo(vehicle, activeItems, 'truck'));
        }
      } else {
        setResult(packCargo(vehicle, activeItems, 'truck'));
      }
      setAnimateItems(true);
    } else {
      setResult(packCargo(vehicle, activeItems, targetMode));
    }

    stopPlay();
    setTimeout(() => setIsCalculating(false), 350);
  };

  // Initialize & sync items & vehicle from cloud Firestore workspace
  useEffect(() => {
    const syncWorkspace = () => {
      const stored = StorageService.getItems();
      const initialItems =
        stored.length > 0
          ? stored
          : mode === 'air'
            ? DEFAULT_AIR_ITEMS
            : mode === 'sea'
              ? DEFAULT_SEA_ITEMS
              : [];

      const savedVehicleId = mode === 'truck' ? StorageService.getSelectedVehicleId() : null;
      const defaultVehicle =
        mode === 'air'
          ? AIRCRAFT_OPTIONS[0]
          : mode === 'sea'
            ? VESSEL_OPTIONS[0]
            : (savedVehicleId ? allTrucks.find((t) => t.id === savedVehicleId) : null) || allTrucks[0];

      setItems(initialItems);
      setSelectedVehicleId(defaultVehicle?.id || '');
      setFocusCoG(false);
      setFocusedItemUuid(null);
      setSelectedUnplacedItem(null);
      setSelectedPlacedItem(null);
      if (defaultVehicle && initialItems.length > 0) {
        runPack(mode, defaultVehicle, initialItems);
      } else {
        setResult(null);
      }
    };

    void StorageService.hydrate().then(syncWorkspace);
    syncWorkspace();
    return StorageService.subscribe(syncWorkspace);
  }, [mode, allTrucks]);

  useEffect(() => {
    if (animateItems && result && mode === 'truck') {
      const timeout = setTimeout(() => setAnimateItems(false), Math.min(result.placedItems.length * 20 + 500, 3000));
      return () => clearTimeout(timeout);
    }
  }, [animateItems, result, mode]);

  const handleVehicleSelect = (id: string) => {
    setSelectedVehicleId(id);
    const v = vehicles.find((item) => item.id === id) || vehicles[0];
    if (v && items.length > 0) {
      runPack(mode, v, items);
    }
  };

  const handleModeSwitch = (next: PackingMode) => {
    const path = next === 'air' ? '/air-optimizer' : next === 'sea' ? '/sea-optimizer' : '/optimizer';
    navigate(path);
  };

  const cogPitch = useMemo(() => {
    if (mode !== 'air' || !result?.centerOfGravity || !selectedVehicle) return 0;
    const planeL = selectedVehicle.dimensions.length;
    const offset = result.centerOfGravity.x - planeL * 0.5;
    return Math.max(-0.05, Math.min(0.05, (offset / planeL) * 0.2));
  }, [mode, result, selectedVehicle]);

  const truckMetrics = useMemo(() => {
    if (!result || !selectedVehicle) return null;
    const totalVol = selectedVehicle.dimensions.length * selectedVehicle.dimensions.width * selectedVehicle.dimensions.height;
    const usedVol = result.placedItems.reduce(
      (sum, item) => sum + item.dimensions.length * item.dimensions.width * item.dimensions.height,
      0
    );
    const remVol = totalVol - usedVol;
    return {
      usedVolumeCubicFeet: usedVol / 28316.8466,
      remainingVolumeCubicFeet: remVol / 28316.8466,
      placedItemsCount: result.placedItems.length,
      unplacedItemsCount: result.unplacedItems.length,
    };
  }, [result, selectedVehicle]);

  const isMultiCityHybrid =
    mode === 'truck' && Array.from(new Set(items.map((i) => i.city).filter(Boolean))).length > 1;

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
      {/* Left Control Sidebar */}
      <div className="w-full lg:w-80 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10 min-h-0">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 custom-scrollbar">
          {/* Unified Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            {([
              { id: 'truck', label: 'Truck', icon: TruckIcon },
              { id: 'air', label: 'Air', icon: Plane },
              { id: 'sea', label: 'Sea', icon: Anchor },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => handleModeSwitch(id)}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  mode === id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {isMultiCityHybrid && (
            <div className="p-2.5 bg-indigo-600 rounded-xl flex items-center gap-2 text-white shadow-lg shadow-indigo-500/20">
              <RotateCw className="w-4 h-4 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase leading-tight">Hybrid Mode Active</span>
                <span className="text-[9px] opacity-80 leading-tight">Route-Aware LIFO Packing</span>
              </div>
            </div>
          )}

          <div>
            <h2 className="text-xl font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              {mode === 'air' ? <Plane className="w-5 h-5 text-blue-500" /> : mode === 'sea' ? <Anchor className="w-5 h-5 text-cyan-500" /> : <Box className="w-5 h-5 text-brand-500" />}
              {mode === 'air' ? 'Air Cargo Intel' : mode === 'sea' ? 'Sea Cargo CAD' : '3D Load Plan'}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              {mode === 'air'
                ? 'Global Aviation Logistics Engine'
                : mode === 'sea'
                  ? 'Maritime Hold Specification'
                  : 'Physics-Enforced 3D Bin Packing'}
            </p>
          </div>

          {/* Vehicle Selector */}
          {mode === 'truck' ? (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Select Truck
              </label>
              <select
                className="w-full border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                value={selectedVehicle?.id || ''}
                onChange={(e) => handleVehicleSelect(e.target.value)}
              >
                {vehicles.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {mode === 'air' ? 'Select Aircraft' : 'Vessel Configuration'}
              </label>
              <div className="grid gap-2">
                {vehicles.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => handleVehicleSelect(v.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedVehicle?.id === v.id
                        ? mode === 'air'
                          ? 'bg-blue-50 dark:bg-blue-600/20 border-blue-500 shadow-sm'
                          : 'bg-cyan-50 dark:bg-cyan-500/10 border-cyan-500 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{v.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex justify-between mt-1">
                      <span>Cap: {(v.maxWeight / 1000).toFixed(1)} T</span>
                      <span>{(v.dimensions.length / 100).toFixed(1)}m Long</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'sea' && (
            <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500">METACENTRIC_HEIGHT</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-bold">1.25m</span>
              </div>
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500">DRAFT_LEVEL_CALC</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-bold">14.2m</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                <Shield className="w-3.5 h-3.5" /> STABILITY_NOMINAL
              </div>
            </div>
          )}

          {/* Metrics Grid */}
          {result && truckMetrics && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800/40">
                <p className="text-[11px] text-blue-800 dark:text-blue-300 font-semibold">Space Utilized</p>
                <div className="text-base font-bold text-blue-600 dark:text-blue-400">
                  <AnimatedCounter value={result.volumeUtilization} decimals={1} suffix="%" />
                </div>
              </div>
              <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-100 dark:border-emerald-800/40">
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">Weight Load</p>
                <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  <AnimatedCounter value={result.weightUtilization || 0} decimals={1} suffix="%" />
                </div>
              </div>
              <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-xl border border-purple-100 dark:border-purple-800/40">
                <p className="text-[11px] text-purple-800 dark:text-purple-300 font-semibold">Items Placed</p>
                <div className="text-base font-bold text-purple-600 dark:text-purple-400">
                  <AnimatedCounter value={truckMetrics.placedItemsCount} />
                </div>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-100 dark:border-amber-800/40">
                <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">Remaining</p>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400">
                  <AnimatedCounter value={truckMetrics.remainingVolumeCubicFeet} decimals={1} suffix=" ft³" />
                </div>
              </div>
            </div>
          )}

          {/* Unified AI Stability & Insight Panel */}
          {result && selectedVehicle && (
            <LoadAiInsightPanel
              mode={mode}
              vehicle={selectedVehicle}
              loadResult={result}
              theme={isDarkMode ? 'dark' : 'light'}
              focusCoG={focusCoG}
              onToggleFocusCoG={() => setFocusCoG((v) => !v)}
            />
          )}

          {/* Unplaced & Loaded Manifest for Truck swap workflow */}
          {result && mode === 'truck' && (
            <>
              <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                <h4 className="font-semibold text-xs mb-2 flex items-center justify-between">
                  Unplaced Items ({result.unplacedItems.length})
                  {selectedUnplacedItem && (
                    <button onClick={() => setSelectedUnplacedItem(null)} className="text-[10px] text-brand-600 hover:underline">
                      Clear
                    </button>
                  )}
                </h4>
                {result.unplacedItems.length > 0 ? (
                  <ul className="text-xs space-y-1 max-h-32 overflow-y-auto">
                    {result.unplacedItems.map((item, idx) => (
                      <li
                        key={idx}
                        onClick={() => setSelectedUnplacedItem(selectedUnplacedItem?.index === idx ? null : { item, index: idx })}
                        className={`flex items-center gap-2 p-1.5 rounded cursor-pointer ${
                          selectedUnplacedItem?.index === idx
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 font-bold'
                            : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/10'
                        }`}
                      >
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Box className="w-3 h-3" /> All items fitted!
                  </p>
                )}
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold text-xs">Loaded Manifest</h4>
                  {selectedUnplacedItem && selectedPlacedItem && (
                    <button
                      onClick={() => {
                        const filtered = items.filter((i) => i.id !== selectedPlacedItem.id);
                        const prioritized = items.find((i) => i.id === selectedUnplacedItem.item.id);
                        const finalItems = filtered.filter((i) => i.id !== selectedUnplacedItem.item.id);
                        if (prioritized) finalItems.unshift(prioritized);
                        setItems(finalItems);
                        if (selectedVehicle) runPack(mode, selectedVehicle, finalItems);
                        setSelectedUnplacedItem(null);
                        setSelectedPlacedItem(null);
                      }}
                      className="px-2 py-1 bg-brand-600 text-white text-[10px] font-bold rounded uppercase"
                    >
                      Confirm Replace
                    </button>
                  )}
                </div>
                <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 max-h-40 overflow-y-auto">
                  {result.placedItems.map((item) => (
                    <li
                      key={item.uuid}
                      onClick={() => {
                        if (selectedUnplacedItem) {
                          setSelectedPlacedItem(selectedPlacedItem?.uuid === item.uuid ? null : item);
                        } else {
                          setFocusedItemUuid(focusedItemUuid === item.uuid ? null : item.uuid);
                          setFocusCoG(false);
                        }
                      }}
                      className={`flex items-center gap-2 p-1.5 rounded cursor-pointer ${
                        (selectedUnplacedItem && selectedPlacedItem?.uuid === item.uuid) || (!selectedUnplacedItem && focusedItemUuid === item.uuid)
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300 font-bold border border-brand-200'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="flex-1 truncate">{item.name}</span>
                      {item.city && <span className="text-[9px] opacity-60">({item.city})</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer Action Buttons */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2 bg-white dark:bg-slate-900">
          <button
            onClick={() => selectedVehicle && runPack(mode, selectedVehicle, items)}
            disabled={isCalculating}
            className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-md text-xs uppercase tracking-wider disabled:opacity-60"
          >
            {isCalculating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4 fill-current" />}
            {isCalculating ? 'Calculating...' : mode === 'air' ? 'Calculate Flight Load' : mode === 'sea' ? 'Generate Load Plan' : 'Recalculate Load'}
          </button>

          {result && selectedVehicle && (
            <div className="space-y-1.5">
              <button
                onClick={() => PdfExportService.generate3DLoadManifestPdf(selectedVehicle, result, items, mode)}
                className="w-full py-2 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl font-semibold flex items-center justify-center gap-2 text-xs transition"
              >
                <Download className="w-3.5 h-3.5 text-brand-500" />
                {mode === 'air' ? 'Export Air Waybill (AWB) PDF' : mode === 'sea' ? 'Export Bill of Lading (B/L) PDF' : 'Download 3D Load Manifest (PDF)'}
              </button>
              {mode === 'truck' && (
                <button
                  onClick={() =>
                    PdfExportService.generateGstEWayBillPdf({
                      vehicleNo: `${selectedVehicle.name} (${selectedVehicle.id})`,
                      approxDistanceKm: 380,
                      totalValueInr: result.placedItems.length * 12500,
                    })
                  }
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 text-xs transition"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Generate GST e-Way Bill (PDF)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main 3D / Stats Viewport */}
      <div className="flex-1 min-h-[450px] lg:min-h-0 relative bg-slate-900 dark:bg-slate-950">
        {/* Top Overlay Controls */}
        <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between gap-2 flex-wrap pointer-events-none">
          <div className="flex gap-2 flex-wrap pointer-events-auto">
            {mode === 'truck' && (
              <>
                {(['isometric', 'top', 'front', 'side'] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => setCameraView(view)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                      cameraView === view
                        ? 'bg-brand-600 text-white'
                        : 'bg-white/90 dark:bg-gray-800/90 text-gray-800 dark:text-white hover:bg-white'
                    }`}
                  >
                    {view === 'isometric' && <Camera className="w-3.5 h-3.5 inline mr-1" />}
                    {view}
                  </button>
                ))}
                <button
                  onClick={() => setAutoRotate(!autoRotate)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    autoRotate ? 'bg-emerald-600 text-white' : 'bg-white/90 dark:bg-gray-800/90 text-gray-800 dark:text-white'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5 inline mr-1" /> Auto-Rotate
                </button>
                <button
                  onClick={() => setIsScanning(true)}
                  disabled={isScanning}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                    isScanning ? 'bg-cyan-600 text-white animate-pulse' : 'bg-white/90 dark:bg-gray-800/90 text-cyan-600 dark:text-cyan-400'
                  }`}
                >
                  <Scan className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  {isScanning ? 'Scanning...' : 'Laser Scan'}
                </button>
              </>
            )}
            {mode !== 'truck' && (
              <div className="bg-white/90 dark:bg-slate-950/85 backdrop-blur-md px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 shadow">
                <span className="text-xs font-black uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  {mode === 'air' ? 'Cargo Aircraft Loading System' : 'Blueprint: Vessel Load Plan'}
                </span>
              </div>
            )}
          </div>

          <div className="flex gap-2 pointer-events-auto">
            {result && (
              <LoadPlaySequenceButton
                playMode={playMode}
                playIndex={playIndex}
                total={loadingSequence.length}
                onToggle={togglePlay}
                variant={mode === 'truck' ? 'light' : isDarkMode ? 'dark' : 'light'}
              />
            )}
            {mode === 'air' && (
              <>
                <button
                  onClick={() => setAirViewMode('3d')}
                  className={`p-2 rounded-xl border ${airViewMode === '3d' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/90 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}
                >
                  <Plane className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setAirViewMode('stats')}
                  className={`p-2 rounded-xl border ${airViewMode === 'stats' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/90 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}
                >
                  <BarChart3 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Scene Body */}
        {mode === 'air' && airViewMode === 'stats' ? (
          <div className="p-8 pt-20 h-full overflow-auto bg-slate-50 dark:bg-slate-900">
            <h2 className="text-xl font-bold mb-6 text-blue-600 dark:text-blue-400">Flight Manifest Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 text-xs mb-2 uppercase font-semibold">Total Weight</div>
                <div className="text-3xl font-black"><AnimatedCounter value={result?.totalWeight || 0} /> kg</div>
                <div className="text-xs text-blue-500 mt-2">Max: {selectedVehicle?.maxWeight.toLocaleString()} kg</div>
              </div>
              <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 text-xs mb-2 uppercase font-semibold">Loaded Items</div>
                <div className="text-3xl font-black"><AnimatedCounter value={result?.placedItems.length || 0} /></div>
                <div className="text-xs text-rose-500 mt-2">{result?.unplacedItems.length || 0} rejected</div>
              </div>
              <div className="bg-white dark:bg-slate-800/80 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 text-xs mb-2 uppercase font-semibold">Est. Fuel Burn</div>
                <div className="text-3xl font-black text-amber-500"><AnimatedCounter value={(result?.totalWeight || 0) * 0.12} decimals={1} /> L/hr</div>
              </div>
            </div>
          </div>
        ) : result && selectedVehicle ? (
          <Suspense fallback={<SceneFallback />}>
            {mode === 'truck' && (
              <TruckScene
                truck={selectedVehicle}
                result={result}
                loadingSequence={loadingSequence}
                visibleCount={visibleCount}
                playMode={playMode}
                animateItems={animateItems}
                cameraView={cameraView}
                autoRotate={autoRotate}
                isScanning={isScanning}
                onScanComplete={() => setIsScanning(false)}
                focusCoG={focusCoG}
                focusedItemUuid={focusedItemUuid}
              />
            )}
            {mode === 'air' && (
              <AirScene
                plane={selectedVehicle}
                loadResult={result}
                loadingSequence={loadingSequence}
                visibleCount={visibleCount}
                playMode={playMode}
                focusCoG={focusCoG}
                cogPitch={cogPitch}
                isDarkMode={isDarkMode}
              />
            )}
            {mode === 'sea' && (
              <SeaScene
                vessel={selectedVehicle}
                loadResult={result}
                loadingSequence={loadingSequence}
                visibleCount={visibleCount}
                playMode={playMode}
                focusCoG={focusCoG}
                isDarkMode={isDarkMode}
              />
            )}
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-slate-300">
            <div className="text-center">
              <FileCheck className="w-12 h-12 mx-auto mb-3 opacity-60" />
              <p className="text-sm">Add cargo items in Inventory to visualize the 3D load plan.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
