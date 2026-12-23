import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { Item, Truck } from '../types';
import { DEFAULT_TRUCK } from '../constants';

const WORKSPACE_DOC = doc(db, 'workspaces', 'admin_optimizer');

let itemsCache: Item[] = [];
let trucksCache: Truck[] = [DEFAULT_TRUCK];
let selectedVehicleIdCache: string | null = null;
let hydrated = false;
let unsubscribeRemote: (() => void) | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

function normalizeTrucks(trucks: any[]): Truck[] {
  if (!Array.isArray(trucks) || trucks.length === 0) return [DEFAULT_TRUCK];
  return trucks.map((truck: any) => ({
    ...truck,
    dimensions: {
      length: truck.dimensions?.length || 0,
      width: truck.dimensions?.width || 0,
      height: truck.dimensions?.height || 0,
    },
  }));
}

async function persistWorkspace() {
  try {
    await setDoc(
      WORKSPACE_DOC,
      {
        items: itemsCache,
        trucks: trucksCache,
        selectedVehicleId: selectedVehicleIdCache,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('Firestore workspace sync skipped:', e);
  }
}

export const StorageService = {
  async hydrate(): Promise<void> {
    if (hydrated) return;
    hydrated = true;
    try {
      const snap = await getDoc(WORKSPACE_DOC);
      if (snap.exists()) {
        const data = snap.data() as any;
        if (Array.isArray(data.items)) itemsCache = data.items;
        if (Array.isArray(data.trucks)) trucksCache = normalizeTrucks(data.trucks);
        if (typeof data.selectedVehicleId === 'string') selectedVehicleIdCache = data.selectedVehicleId;
        notifyListeners();
      }
    } catch {
      // Firestore offline or unauthenticated
    }
  },

  subscribe(callback: () => void): () => void {
    listeners.add(callback);
    if (!unsubscribeRemote) {
      unsubscribeRemote = onSnapshot(
        WORKSPACE_DOC,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as any;
            if (Array.isArray(data.items)) itemsCache = data.items;
            if (Array.isArray(data.trucks)) trucksCache = normalizeTrucks(data.trucks);
            if (typeof data.selectedVehicleId === 'string') {
              selectedVehicleIdCache = data.selectedVehicleId;
            }
            notifyListeners();
          }
        },
        () => {}
      );
    }
    return () => {
      listeners.delete(callback);
      if (listeners.size === 0 && unsubscribeRemote) {
        unsubscribeRemote();
        unsubscribeRemote = null;
      }
    };
  },

  getItems: (): Item[] => itemsCache,

  saveItems: (items: Item[]) => {
    itemsCache = items;
    notifyListeners();
    void persistWorkspace();
  },

  getTrucks: (): Truck[] => trucksCache,

  saveTrucks: (trucks: Truck[]) => {
    trucksCache = normalizeTrucks(trucks);
    notifyListeners();
    void persistWorkspace();
  },

  getSelectedVehicleId: (): string | null => selectedVehicleIdCache,

  saveSelectedVehicleId: (vehicleId: string | null) => {
    selectedVehicleIdCache = vehicleId;
    notifyListeners();
    void persistWorkspace();
  },
};