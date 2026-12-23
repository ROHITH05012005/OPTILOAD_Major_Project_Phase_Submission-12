import {
  DeliveryData,
  DeliveryPriority,
  DriverData,
  TransportModality,
} from './firestoreService';
import {
  CustomerEtaRecommendation,
  estimateCustomerDeliveryWindow,
  extractBookingWeightKg,
} from './dispatchAi';
import { geocodeAddress, LocationCategory, searchLocations } from './geocoding';

export interface DraftCargoItem {
  id: string;
  name: string;
  quantity: number;
  weight: number;
  dimensions: { length: number; width: number; height: number };
  fragile: boolean;
  stackable: boolean;
}

export interface AiOrderDraft {
  active: boolean;
  lastAskedSlot?: 'transportMode' | 'pickupLocation' | 'dropLocation' | 'customerPhone' | 'items';
  pickupLocation?: string;
  dropLocation?: string;
  transportMode?: TransportModality;
  deliveryPriority: DeliveryPriority;
  scheduledTime: string;
  customerPhone?: string;
  items: DraftCargoItem[];
}

export interface VerifiedBookingPreview {
  draft: AiOrderDraft;
  pickupAddress: string;
  pickupCity: string;
  pickupCoords: { lat: number; lng: number };
  dropAddress: string;
  dropCity: string;
  dropCoords: { lat: number; lng: number };
  totalWeightKg: number;
  etaRec: CustomerEtaRecommendation;
}

export function getDefaultPickupLocalIso(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createEmptyOrderDraft(): AiOrderDraft {
  return {
    active: false,
    deliveryPriority: 'balanced',
    scheduledTime: getDefaultPickupLocalIso(),
    items: [],
  };
}

/** Normalizes raw Excel/JSON cargo rows into DraftCargoItem[]. */
export function normalizeSpreadsheetLoads(rows: any[]): DraftCargoItem[] {
  return (rows || []).map((r, idx) => {
    const dims = r.dimensions || {};
    const length = Number(dims.length ?? r.length ?? r.Length ?? r.length_cm ?? 60) || 60;
    const width = Number(dims.width ?? r.width ?? r.Width ?? r.width_cm ?? 50) || 50;
    const height = Number(dims.height ?? r.height ?? r.Height ?? r.height_cm ?? 40) || 40;
    const weight = Number(r.weight ?? r.Weight ?? r.weight_kg ?? 25) || 25;
    const quantity = Math.max(1, Number(r.quantity ?? r.Quantity ?? r.qty ?? 1) || 1);
    const name = String(r.name ?? r.Name ?? r.item ?? r.Item ?? `Cargo ${idx + 1}`).trim();
    const fragile = Boolean(r.fragile ?? r.Fragile ?? r.isFragile ?? false);
    const stackable = r.stackable !== undefined ? Boolean(r.stackable) : !fragile;

    return {
      id: `ai-item-${Date.now()}-${idx}`,
      name,
      quantity,
      weight,
      dimensions: { length, width, height },
      fragile,
      stackable,
    };
  });
}

export function isBookingIntent(
  text: string,
  currentlyDrafting: boolean,
  lastAskedSlot?: AiOrderDraft['lastAskedSlot']
): boolean {
  const q = text.trim().toLowerCase();
  if (/(cancel|stop|nevermind|forget|exit booking|discard)/i.test(q)) return false;

  // Never hijack conversational/status/platform questions even if a draft is active
  const looksLikeGeneralQuestion =
    /\b(status|track|where is|who is|when will|what is|what are|how does|how do|explain|tell me|rbac|role|privacy|security|features?|help|remember|summary|history)\b/i.test(
      q
    ) ||
    (q.endsWith('?') && !/\b(can you|could you)\s+(book|place|schedule|ship)\b/i.test(q));

  if (looksLikeGeneralQuestion) {
    return false;
  }

  const hasExplicitBookingSignal =
    /\b(book|place|create|submit|schedule|ship|send|order|arrange|dispatch)\b.*\b(order|shipment|cargo|load|freight|goods|truck|flight|ship)\b/i.test(
      q
    ) ||
    /\bfrom\s+[a-z0-9].+?\s+to\s+[a-z0-9]/i.test(q) ||
    /\b[a-z][a-z\s]{1,25}\s*(?:->|➔)\s*[a-z][a-z\s]{1,25}\b/i.test(q) ||
    /\bpickup\b.*\b(drop|destination|deliver)\b/i.test(q);

  if (hasExplicitBookingSignal) return true;

  if (currentlyDrafting) {
    // Allow draft updates when user explicitly provides pickup/drop/mode/phone/loads/priority or concise slot answer
    const hasSlotUpdate =
      /\b(pickup|drop|destination|road|air|sea|express|economy|balanced|kg|cm|pallets|boxes|crates|loads?|phone|tomorrow|today)\b/i.test(
        q
      ) ||
      /(?:\+91[\s-]?)?[6-9]\d{9}\b/.test(q) ||
      /\d+\s*[x×*]\s*\d+\s*[x×*]\s*\d+/.test(q) ||
      (Boolean(lastAskedSlot) && q.split(/\s+/).length <= 8);
    return hasSlotUpdate;
  }

  return false;
}

function parsePickupDateTime(text: string): string | undefined {
  const isoMatch = text.match(/(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  if (isoMatch) return `${isoMatch[1]}T${isoMatch[2]}`;

  const q = text.toLowerCase();
  let dayOffset = 0;
  let hasExplicitTime = false;
  if (/\btomorrow\b/.test(q)) {
    dayOffset = 1;
    hasExplicitTime = true;
  } else if (/\btoday\b/.test(q)) {
    hasExplicitTime = true;
  }

  let hour = 10;
  let minute = 0;
  const timeMatch = q.match(/(?:at\s*|pickup\s*(?:at\s*)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (timeMatch) {
    hasExplicitTime = true;
    hour = parseInt(timeMatch[1], 10);
    minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const mer = timeMatch[3];
    if (mer === 'pm' && hour < 12) hour += 12;
    if (mer === 'am' && hour === 12) hour = 0;
  }

  if (!hasExplicitTime) return undefined;
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() < Date.now() + 15 * 60 * 1000 && dayOffset === 0) {
    d.setTime(Date.now() + 60 * 60 * 1000);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseTextLoads(text: string): DraftCargoItem[] {
  const items: DraftCargoItem[] = [];
  // Look for explicit load segment or item specs containing weight/dimensions/qty
  const loadSectionMatch = text.match(/(?:loads?|cargo|items?|goods)\s*[:\-]\s*([^\n]+)/i);
  const candidateSegment = loadSectionMatch ? loadSectionMatch[1] : text;
  const chunks = candidateSegment.split(/[,;]+|\band\b/i).map((c) => c.trim()).filter(Boolean);

  chunks.forEach((chunk, idx) => {
    const wtMatch = chunk.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilograms?)\b/i);
    const dimMatch = chunk.match(/(\d+)\s*[x×*]\s*(\d+)\s*[x×*]\s*(\d+)/i);
    const qtyMatch = chunk.match(/(?:^|\b)(\d+)\s*(?:x|pcs|units?|boxes|crates|pallets|cartons|qty)?\b/i);

    // Only treat a chunk as cargo if it has weight or dimensions or lives inside an explicit loads: section
    if (!wtMatch && !dimMatch && !loadSectionMatch) return;

    const weight = wtMatch ? Math.max(1, parseFloat(wtMatch[1])) : 30;
    const length = dimMatch ? Math.max(5, parseInt(dimMatch[1], 10)) : 60;
    const width = dimMatch ? Math.max(5, parseInt(dimMatch[2], 10)) : 50;
    const height = dimMatch ? Math.max(5, parseInt(dimMatch[3], 10)) : 40;
    const quantity = qtyMatch && !chunk.toLowerCase().startsWith(`${weight}kg`) ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;

    let cleanName = chunk
      .replace(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilograms?)\b/gi, '')
      .replace(/(\d+)\s*[x×*]\s*(\d+)\s*[x×*]\s*(\d+)\s*(?:cm)?/gi, '')
      .replace(/^\d+\s*(?:x|pcs|units?|boxes|crates|pallets|cartons|qty)?\b/i, '')
      .replace(/\b(fragile|non-?fragile|stackable)\b/gi, '')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanName || cleanName.length < 2) {
      cleanName = `Cargo Load ${idx + 1}`;
    }

    const fragile = /\bfragile\b/i.test(chunk);
    const stackable = /\bnon-?stackable\b/i.test(chunk) ? false : !fragile;

    items.push({
      id: `ai-item-${Date.now()}-${idx}`,
      name: cleanName,
      quantity,
      weight,
      dimensions: { length, width, height },
      fragile,
      stackable,
    });
  });

  return items;
}

function cleanLocationPhrase(raw: string): string {
  return raw
    .replace(/^(?:is|at|from|to|:|-|\s)+/i, '')
    .replace(/\b(?:my|the|location|address|city)\b\s*$/i, '')
    .replace(/[,;.\s-]+$/, '')
    .trim();
}

const STOP_WORDS_LOOKAHEAD =
  '(?=\\s*(?:\\bpickup\\b|\\bpick\\s*up\\b|\\bdrop\\b|\\bdest(?:ination)?\\b|\\btomorrow\\b|\\btoday\\b|\\bphone\\b|\\bmobile\\b|\\bcontact\\b|\\bloads?\\b|\\bcargo\\b|\\bitems?\\b|\\bgoods\\b|\\bexpress\\b|\\beconomy\\b|\\bbalanced\\b|\\broad\\b|\\bair\\b|\\bsea\\b|\\bat\\s+\\d|\\bon\\s+\\d|\\bwith\\b|\\bfor\\b|,|;|$))';

/** Deterministic extraction of order fields & loads from natural chat text. */
export function parseOrderFieldsFromText(text: string, prev: AiOrderDraft): AiOrderDraft {
  const next: AiOrderDraft = {
    ...prev,
    active: true,
    items: [...prev.items],
  };

  // Mode
  if (/\b(air|flight|airfreight|airport)\b/i.test(text)) next.transportMode = 'air';
  else if (/\b(sea|ship|maritime|vessel|ocean|seaport)\b/i.test(text)) next.transportMode = 'sea';
  else if (/\b(road|truck|lorry|highway)\b/i.test(text)) next.transportMode = 'road';

  // Priority
  if (/\b(express|urgent|fastest|asap)\b/i.test(text)) next.deliveryPriority = 'express';
  else if (/\b(economy|cheap|cheapest|save)\b/i.test(text)) next.deliveryPriority = 'economy';
  else if (/\b(balanced|standard)\b/i.test(text)) next.deliveryPriority = 'balanced';

  // Phone
  const phoneMatch =
    text.match(/(?:\+91[\s-]?)?([6-9]\d{9})\b/) ||
    text.match(/(?:phone|mobile|contact)\s*[:\-]?\s*([+\d\s-]{8,15})/i);
  if (phoneMatch) {
    next.customerPhone = phoneMatch[1].trim();
  }

  let foundRoute = false;

  // 1. Explicit labeled Pickup / Origin & Drop / Destination (same or separate lines)
  const pickLabeled = text.match(
    new RegExp(
      `\\b(?:pickup|pick\\s*up|origin)(?:\\s+(?:location|address|city|point|from|at))?\\s*(?:is|:|-|from|at)?\\s+([a-zA-Z0-9\\s.,-]+?)${STOP_WORDS_LOOKAHEAD}`,
      'i'
    )
  );
  const dropLabeled = text.match(
    new RegExp(
      `\\b(?:drop(?:\\s*off)?|destination|deliver(?:y)?(?:\\s+to)?)(?:\\s+(?:location|address|city|point|to|at))?\\s*(?:is|:|-|to|at)?\\s+([a-zA-Z0-9\\s.,-]+?)${STOP_WORDS_LOOKAHEAD}`,
      'i'
    )
  );

  if (pickLabeled && !/^(?:time|date|tomorrow|today|\d{1,2}(?::\d{2})?\s*(?:am|pm))/i.test(pickLabeled[1].trim())) {
    const cleaned = cleanLocationPhrase(pickLabeled[1]);
    if (cleaned.length >= 2) {
      next.pickupLocation = cleaned;
      foundRoute = true;
    }
  }
  if (dropLabeled) {
    const cleaned = cleanLocationPhrase(dropLabeled[1]);
    if (cleaned.length >= 2) {
      next.dropLocation = cleaned;
      foundRoute = true;
    }
  }

  // 2. "from <A> to <B>" or "<A> -> <B>" or "<A> ➔ <B>"
  if (!next.pickupLocation || !next.dropLocation) {
    const fromToMatch = text.match(
      new RegExp(`\\bfrom\\s+([a-zA-Z0-9\\s.,-]+?)\\s+(?:to|->|➔)\\s+([a-zA-Z0-9\\s.,-]+?)${STOP_WORDS_LOOKAHEAD}`, 'i')
    );
    if (fromToMatch) {
      next.pickupLocation = cleanLocationPhrase(fromToMatch[1]);
      next.dropLocation = cleanLocationPhrase(fromToMatch[2]);
      foundRoute = true;
    } else {
      // Bare "<CityA> to <CityB>" or "<CityA> -> <CityB>" without requiring "from"
      const stripped = text
        .replace(
          /\b(please|can you|i want to|i need to|book|place|create|submit|schedule|ship|send|order|an?|the|my|road|air|sea|truck|flight|freight|shipment|cargo|new)\b/gi,
          ' '
        )
        .replace(/\s+/g, ' ')
        .trim();
      const bareToMatch = stripped.match(
        new RegExp(`^([a-zA-Z0-9\\s.-]{2,40}?)\\s+(?:to|->|➔)\\s+([a-zA-Z0-9\\s.-]{2,40}?)${STOP_WORDS_LOOKAHEAD}`, 'i')
      ) || text.match(new RegExp(`([a-zA-Z0-9\\s.-]{2,35}?)\\s*(?:->|➔)\\s*([a-zA-Z0-9\\s.-]{2,35}?)${STOP_WORDS_LOOKAHEAD}`, 'i'));

      if (bareToMatch) {
        const a = cleanLocationPhrase(bareToMatch[1]);
        const b = cleanLocationPhrase(bareToMatch[2]);
        const invalidStart = /\b(want|need|like|going|how|able|try|ask)\b/i;
        if (a.length >= 2 && b.length >= 2 && !invalidStart.test(a)) {
          if (!next.pickupLocation) next.pickupLocation = a;
          if (!next.dropLocation) next.dropLocation = b;
          foundRoute = true;
        }
      }
    }
  }

  // 3. Direct reply when AI explicitly asked for pickupLocation or dropLocation
  if (!foundRoute && text.trim().length >= 2 && text.trim().length <= 70) {
    const trimmed = cleanLocationPhrase(text);
    if (
      prev.lastAskedSlot === 'pickupLocation' &&
      !next.pickupLocation &&
      !/\b(road|air|sea|express|economy|balanced)\b/i.test(trimmed) &&
      !/^\d+$/.test(trimmed)
    ) {
      next.pickupLocation = trimmed;
    } else if (
      prev.lastAskedSlot === 'dropLocation' &&
      !next.dropLocation &&
      !/\b(road|air|sea|express|economy|balanced)\b/i.test(trimmed) &&
      !/^\d+$/.test(trimmed)
    ) {
      next.dropLocation = trimmed;
    }
  }

  // Scheduled Pickup Time
  const parsedTime = parsePickupDateTime(text);
  if (parsedTime) next.scheduledTime = parsedTime;

  // Cargo loads
  const parsedItems = parseTextLoads(text);
  if (parsedItems.length > 0) {
    next.items = [...next.items, ...parsedItems];
  }

  return next;
}

export function mergeDraftPatch(prev: AiOrderDraft, patch: Record<string, any>): AiOrderDraft {
  const next: AiOrderDraft = { ...prev, active: true, items: [...prev.items] };
  if (patch.pickupLocation) next.pickupLocation = String(patch.pickupLocation).trim();
  if (patch.dropLocation) next.dropLocation = String(patch.dropLocation).trim();
  if (['road', 'air', 'sea'].includes(String(patch.transportMode || '').toLowerCase())) {
    next.transportMode = String(patch.transportMode).toLowerCase() as TransportModality;
  }
  if (['economy', 'balanced', 'express'].includes(String(patch.deliveryPriority || '').toLowerCase())) {
    next.deliveryPriority = String(patch.deliveryPriority).toLowerCase() as DeliveryPriority;
  }
  if (patch.customerPhone) next.customerPhone = String(patch.customerPhone).trim();
  if (patch.scheduledTime && !isNaN(new Date(patch.scheduledTime).getTime())) {
    next.scheduledTime = String(patch.scheduledTime);
  }
  if (Array.isArray(patch.items) && patch.items.length > 0 && prev.items.length === 0) {
    next.items = normalizeSpreadsheetLoads(patch.items);
  }
  return next;
}

export function getNextMissingSlot(
  draft: AiOrderDraft
): AiOrderDraft['lastAskedSlot'] | undefined {
  if (!draft.transportMode) return 'transportMode';
  if (!draft.pickupLocation) return 'pickupLocation';
  if (!draft.dropLocation) return 'dropLocation';
  if (!draft.customerPhone) return 'customerPhone';
  if (!draft.items || draft.items.length === 0) return 'items';
  return undefined;
}

export function getMissingDraftFields(draft: AiOrderDraft): string[] {
  const missing: string[] = [];
  if (!draft.transportMode) missing.push('Transport Mode (Road, Air, or Sea — your choice)');
  if (!draft.pickupLocation) missing.push('Pickup Location (e.g. "Pickup: Mumbai" or "from Mumbai to Pune")');
  if (!draft.dropLocation) missing.push('Drop Location (e.g. "Drop: Pune")');
  if (!draft.customerPhone) missing.push('Contact Phone Number');
  if (!draft.items || draft.items.length === 0) {
    missing.push('Cargo Loads (e.g. "5 pallets Steel Coils 120kg 100x80x60" or upload an Excel/CSV file)');
  }
  return missing;
}

async function resolveLocation(query: string, mode: TransportModality) {
  const cleaned = cleanLocationPhrase(query);
  const category: LocationCategory = mode === 'air' ? 'airport' : mode === 'sea' ? 'port' : 'any';

  const candidatesToTry = [cleaned];
  if (cleaned.includes(',')) {
    const cityPart = cleaned.split(',').pop()?.trim();
    if (cityPart && cityPart.length >= 2) candidatesToTry.push(cityPart);
  }

  for (const candidate of candidatesToTry) {
    const suggestions = await searchLocations(candidate, true, category);
    if (suggestions[0]) {
      return {
        address: suggestions[0].display_name,
        city: suggestions[0].address?.city || candidate.split(',')[0].trim(),
        coords: { lat: suggestions[0].lat, lng: suggestions[0].lng },
      };
    }
    if (category !== 'any') {
      const anySuggestions = await searchLocations(candidate, true, 'any');
      if (anySuggestions[0]) {
        return {
          address: anySuggestions[0].display_name,
          city: anySuggestions[0].address?.city || candidate.split(',')[0].trim(),
          coords: { lat: anySuggestions[0].lat, lng: anySuggestions[0].lng },
        };
      }
    }
    const coords = await geocodeAddress(candidate);
    if (coords) {
      return {
        address: candidate,
        city: candidate.split(',')[0].trim(),
        coords,
      };
    }
  }
  return null;
}

export async function prepareVerifiedBookingPreview(
  draft: AiOrderDraft,
  drivers: DriverData[],
  deliveries: DeliveryData[]
): Promise<{ ok: true; preview: VerifiedBookingPreview } | { ok: false; error: string }> {
  const mode = draft.transportMode || 'road';
  if (!draft.pickupLocation || !draft.dropLocation) {
    return { ok: false, error: 'Pickup and Drop locations are required to verify coordinates.' };
  }

  const [pickupRes, dropRes] = await Promise.all([
    resolveLocation(draft.pickupLocation, mode),
    resolveLocation(draft.dropLocation, mode),
  ]);

  if (!pickupRes) {
    return {
      ok: false,
      error: `Could not verify pickup location "${draft.pickupLocation}". Please provide a clearer city/address.`,
    };
  }
  if (!dropRes) {
    return {
      ok: false,
      error: `Could not verify drop location "${draft.dropLocation}". Please provide a clearer city/address.`,
    };
  }

  const totalWeightKg = extractBookingWeightKg(draft.items);
  const etaRec = await estimateCustomerDeliveryWindow({
    mode,
    deliveryPriority: draft.deliveryPriority,
    pickup: { address: pickupRes.address, city: pickupRes.city, lat: pickupRes.coords.lat, lng: pickupRes.coords.lng },
    drop: { address: dropRes.address, city: dropRes.city, lat: dropRes.coords.lat, lng: dropRes.coords.lng },
    pickupTimeIso: draft.scheduledTime,
    totalWeightKg,
    drivers,
    deliveries,
  });

  return {
    ok: true,
    preview: {
      draft: { ...draft, transportMode: mode },
      pickupAddress: pickupRes.address,
      pickupCity: pickupRes.city,
      pickupCoords: pickupRes.coords,
      dropAddress: dropRes.address,
      dropCity: dropRes.city,
      dropCoords: dropRes.coords,
      totalWeightKg,
      etaRec,
    },
  };
}
