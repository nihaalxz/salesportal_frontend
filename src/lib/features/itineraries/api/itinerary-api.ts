import { apiFetch, apiFetchBlob, DEFAULT_BASE_URL } from '$lib/api/client';

export type ItineraryStatus = 'Draft' | 'Shared' | 'Accepted' | 'Archived';
export type ActivityCategory = 'Flight' | 'Hotel' | 'Transfer' | 'Tour' | 'Meal' | 'Visa' | 'FreeTime' | 'Note';

export interface ItineraryActivity {
  id: number;
  sortOrder: number;
  timeSlot?: string | null;
  category: ActivityCategory | string;
  title: string;
  description?: string | null;
  location?: string | null;
  refDetails?: string | null;
  isIncluded: boolean;
}

export interface ItineraryDay {
  id: number;
  dayNumber: number;
  date?: string | null;
  title: string;
  city?: string | null;
  summary?: string | null;
  accommodationName?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
  transportSummary?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  activities: ItineraryActivity[];
}

export interface ItinerarySummary {
  id: number;
  documentNumber: string;
  userId: number;
  salesmanName: string;
  headId?: number | null;
  agentId?: number | null;
  leadId?: number | null;
  quotationId?: number | null;
  clientType: 'prospect' | 'customer' | 'agent' | string;
  clientName: string;
  clientContact?: string | null;
  clientEmail?: string | null;
  title: string;
  destinations?: string | null;
  bannerImageUrl?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  nights: number;
  adultsCount: number;
  childrenCount: number;
  travelType?: string | null;
  hotelCategory?: string | null;
  currency: string;
  totalEstimatedPrice?: number | null;
  status: ItineraryStatus | string;
  isTemplate: boolean;
  templateName?: string | null;
  daysCount: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ItineraryDetail extends Omit<ItinerarySummary, 'daysCount'> {
  pricePerPerson?: number | null;
  showPricesInPdf: boolean;
  inclusionsText?: string | null;
  exclusionsText?: string | null;
  termsText?: string | null;
  internalNotes?: string | null;
  days: ItineraryDay[];
}

export interface UpsertItineraryActivity {
  sortOrder: number;
  timeSlot?: string | null;
  category: string;
  title: string;
  description?: string | null;
  location?: string | null;
  refDetails?: string | null;
  isIncluded: boolean;
}

export interface UpsertItineraryDay {
  dayNumber: number;
  date?: string | null;
  title: string;
  city?: string | null;
  summary?: string | null;
  accommodationName?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
  transportSummary?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  activities: UpsertItineraryActivity[];
}

export interface UpsertItineraryRequest {
  clientType: string;
  headId?: number | null;
  agentId?: number | null;
  leadId?: number | null;
  quotationId?: number | null;
  clientName: string;
  clientContact?: string | null;
  clientEmail?: string | null;
  title: string;
  destinations?: string | null;
  bannerImageUrl?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  nights: number;
  adultsCount: number;
  childrenCount: number;
  travelType?: string | null;
  hotelCategory?: string | null;
  currency?: string | null;
  pricePerPerson?: number | null;
  totalEstimatedPrice?: number | null;
  showPricesInPdf: boolean;
  inclusionsText?: string | null;
  exclusionsText?: string | null;
  termsText?: string | null;
  internalNotes?: string | null;
  status?: string | null;
  isTemplate: boolean;
  templateName?: string | null;
  days: UpsertItineraryDay[];
}

export interface ItinerariesFilterQuery {
  page?: number;
  pageSize?: number;
  searchTerm?: string;
  status?: string;
  isTemplate?: boolean;
  headId?: number;
}

export const ACTIVITY_CATEGORIES: { value: ActivityCategory; label: string }[] = [
  { value: 'Flight', label: 'Flight' },
  { value: 'Hotel', label: 'Hotel Stay' },
  { value: 'Transfer', label: 'Transfer' },
  { value: 'Tour', label: 'Sightseeing / Tour' },
  { value: 'Meal', label: 'Meal' },
  { value: 'Visa', label: 'Visa / Document' },
  { value: 'FreeTime', label: 'Leisure / Free Time' },
  { value: 'Note', label: 'Note' }
];

export const MEAL_PLAN_OPTIONS = [
  { value: '', label: '-- Meal Plan --' },
  { value: 'RO', label: 'RO (Room Only)' },
  { value: 'BB', label: 'BB (Bed & Breakfast)' },
  { value: 'HB', label: 'HB (Half Board)' },
  { value: 'FB', label: 'FB (Full Board)' },
  { value: 'AI', label: 'AI (All Inclusive)' }
];

export const TRAVEL_TYPE_OPTIONS = ['Family', 'Honeymoon', 'Couple', 'Group', 'Corporate', 'Solo', 'Custom'];
export const HOTEL_CATEGORY_OPTIONS = ['3-Star', '4-Star', '5-Star', 'Boutique', 'Luxury Resort', 'Apartments'];

export const INCLUSION_PRESETS = [
  'Return Economy Airfare with Baggage',
  'Hotel Accommodation with Daily Breakfast',
  'Private Return Airport Transfers',
  'Guided Sightseeing Tours as per Itinerary',
  'All Applicable Local Taxes & Service Charges',
  'Travel Insurance'
];

export const EXCLUSION_PRESETS = [
  'Personal Expenses, Laundry & Tips',
  'Lunches & Dinners unless specified',
  'Visa & Embassy Fees',
  'Optional Tours & Entrance Tickets',
  'Early Check-in / Late Check-out'
];

export async function getItineraries(params: ItinerariesFilterQuery = {}, signal?: AbortSignal) {
  return apiFetch<{ items: ItinerarySummary[]; totalCount: number; page: number; pageSize: number; totalPages: number }>(
    '/api/sales/itineraries',
    {
      params: params as Record<string, string | number | boolean | null | undefined>,
      signal
    }
  );
}

export async function getItineraryById(idOrDoc: string | number, signal?: AbortSignal): Promise<ItineraryDetail> {
  return apiFetch<ItineraryDetail>(`/api/sales/itineraries/${encodeURIComponent(String(idOrDoc))}`, { signal });
}

export async function createItinerary(payload: UpsertItineraryRequest, signal?: AbortSignal): Promise<ItineraryDetail> {
  return apiFetch<ItineraryDetail>('/api/sales/itineraries', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal
  });
}

export async function updateItinerary(id: number, payload: UpsertItineraryRequest, signal?: AbortSignal): Promise<ItineraryDetail> {
  return apiFetch<ItineraryDetail>(`/api/sales/itineraries/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    signal
  });
}

export async function duplicateItinerary(
  id: number,
  body: {
    asTemplate?: boolean;
    templateName?: string | null;
    title?: string | null;
    clientType?: string | null;
    headId?: number | null;
    agentId?: number | null;
    leadId?: number | null;
    clientName?: string | null;
    clientContact?: string | null;
    clientEmail?: string | null;
  } = {}
): Promise<ItineraryDetail> {
  return apiFetch<ItineraryDetail>(`/api/sales/itineraries/${id}/duplicate`, {
    method: 'POST',
    body: JSON.stringify(body)
  });
}

export async function updateItineraryStatus(id: number, status: ItineraryStatus | string): Promise<ItineraryDetail> {
  return apiFetch<ItineraryDetail>(`/api/sales/itineraries/${id}/status`, {
    method: 'POST',
    body: JSON.stringify({ status })
  });
}

export async function deleteItinerary(id: number): Promise<void> {
  return apiFetch(`/api/sales/itineraries/${id}`, { method: 'DELETE' });
}

export async function downloadItineraryPdf(idOrDoc: string | number, signal?: AbortSignal): Promise<Blob> {
  return apiFetchBlob(`/api/sales/itineraries/${encodeURIComponent(String(idOrDoc))}/pdf`, { signal });
}

export async function uploadItineraryImage(
  file: File,
  signal?: AbortSignal
): Promise<{ url: string; fileName: string }> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<{ url: string; fileName: string }>('/api/sales/itineraries/upload-image', {
    method: 'POST',
    body: form,
    signal
  });
}

export function resolveItineraryImageUrl(url?: string | null): string {
  if (!url) return '';
  const clean = url.trim();
  if (!clean) return '';
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  ) {
    return clean;
  }
  const base = DEFAULT_BASE_URL.replace(/\/+$/, '');
  const path = clean.startsWith('/') ? clean : `/${clean}`;
  return `${base}${path}`;
}

export function formatWhatsAppItinerary(itinerary: {
  title: string;
  destinations?: string | null;
  durationDays: number;
  nights: number;
  startDate?: string | null;
  endDate?: string | null;
  showPricesInPdf?: boolean;
  pricePerPerson?: number | null;
  totalEstimatedPrice?: number | null;
  currency?: string | null;
  inclusionsText?: string | null;
  exclusionsText?: string | null;
  days: {
    dayNumber: number;
    title: string;
    city?: string | null;
    accommodationName?: string | null;
    mealPlan?: string | null;
    summary?: string | null;
    activities?: { timeSlot?: string | null; category?: string; title: string; location?: string | null }[];
  }[];
}): string {
  const lines: string[] = [];
  lines.push(`*${itinerary.title}*`);
  if (itinerary.destinations) lines.push(`📍 Destinations: ${itinerary.destinations}`);
  lines.push(`🗓️ Duration: ${itinerary.durationDays} Days / ${itinerary.nights} Nights`);
  if (itinerary.startDate) {
    const start = itinerary.startDate.slice(0, 10);
    const end = itinerary.endDate ? itinerary.endDate.slice(0, 10) : '';
    lines.push(`📅 Dates: ${start}${end ? ` to ${end}` : ''}`);
  }
  lines.push('');

  for (const day of itinerary.days) {
    const cityPart = day.city ? ` (${day.city})` : '';
    lines.push(`*Day ${day.dayNumber}: ${day.title}*${cityPart}`);
    if (day.accommodationName || day.mealPlan) {
      const stayMeta = [
        day.accommodationName ? `🏨 ${day.accommodationName}` : '',
        day.mealPlan ? `🍽️ ${day.mealPlan}` : ''
      ].filter(Boolean).join(' | ');
      if (stayMeta) lines.push(stayMeta);
    }
    if (day.summary) lines.push(day.summary);
    for (const act of day.activities || []) {
      const prefix = act.timeSlot ? `${act.timeSlot} - ` : '• ';
      const loc = act.location ? ` (${act.location})` : '';
      lines.push(`  ${prefix}${act.title}${loc}`);
    }
    lines.push('');
  }

  if (itinerary.showPricesInPdf && (itinerary.totalEstimatedPrice || itinerary.pricePerPerson)) {
    const curr = itinerary.currency || 'BHD';
    if (itinerary.pricePerPerson) {
      lines.push(`💰 *Price Per Person:* ${curr} ${Number(itinerary.pricePerPerson).toFixed(3)}`);
    }
    if (itinerary.totalEstimatedPrice) {
      lines.push(`💰 *Total Package Price:* ${curr} ${Number(itinerary.totalEstimatedPrice).toFixed(3)}`);
    }
    lines.push('');
  }

  if (itinerary.inclusionsText?.trim()) {
    lines.push('*Inclusions:*');
    for (const item of itinerary.inclusionsText.split('\n').map((s) => s.trim()).filter(Boolean)) {
      lines.push(`✅ ${item.replace(/^[-•✓*]\s*/, '')}`);
    }
    lines.push('');
  }

  if (itinerary.exclusionsText?.trim()) {
    lines.push('*Exclusions:*');
    for (const item of itinerary.exclusionsText.split('\n').map((s) => s.trim()).filter(Boolean)) {
      lines.push(`❌ ${item.replace(/^[-•✕*]\s*/, '')}`);
    }
  }

  return lines.join('\n').trim();
}
