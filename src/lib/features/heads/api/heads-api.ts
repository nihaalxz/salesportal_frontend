import { apiFetch } from '$lib/api/client';
import type { components } from '$lib/api/generated/api-types';

export type HeadSummary = components['schemas']['HeadSummaryResponse'];
export type HeadSummaryPagedList = components['schemas']['HeadSummaryResponsePagedResponse'];
export type HeadDetail = components['schemas']['HeadDetailResponse'];
export type HeadLedgerEntryPagedList = components['schemas']['HeadLedgerEntryResponsePagedResponse'];

export interface HeadsQueryParams {
  page?: number;
  pageSize?: number;
  searchTerm?: string;
  sortBy?: string;
  sortOrder?: string;
  type?: string;
  countryCode?: string;
  startDate?: string;
  endDate?: string;
}

export interface HeadSummaryStats {
  totalCount: number;
  customerCount: number;
  agentCount: number;
  totalWallet: number;
  totalPositiveWallet: number;
  totalNegativeWallet: number;
}

export interface HeadSummaryStatsQueryParams {
  searchTerm?: string;
  type?: string;
  countryCode?: string;
  startDate?: string;
  endDate?: string;
}

export interface CountryCodeOption {
  countryCode: string;
  countryName: string;
  flag: string;
  count: number;
}

export interface HeadLedgerQueryParams {
  page?: number;
  pageSize?: number;
  type?: string;
  startDate?: string;
  endDate?: string;
  serviceType?: string;
  search?: string;
  sort?: 'asc' | 'desc' | string;
}

/**
 * Fetches the paginated and sorted list of customer Heads.
 */
export async function getHeads(params: HeadsQueryParams, signal?: AbortSignal): Promise<HeadSummaryPagedList> {
  return apiFetch<HeadSummaryPagedList>('/api/sales/heads', {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}

/**
 * Fetches detail profile records for a specific Head.
 */
export async function getHeadById(id: number, type?: string, signal?: AbortSignal): Promise<HeadDetail> {
  return apiFetch<HeadDetail>(`/api/sales/heads/${id}`, { params: { type }, signal });
}

/**
 * Fetches chronological transaction ledger listings for a specific Head.
 */
export async function getHeadLedger(
  id: number,
  params: HeadLedgerQueryParams,
  signal?: AbortSignal
): Promise<HeadLedgerEntryPagedList> {
  return apiFetch<HeadLedgerEntryPagedList>(`/api/sales/heads/${id}/ledger`, {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}

/**
 * Creates a new customer head record.
 */
export async function createHead(
  request: components['schemas']['CreateHeadRequest']
): Promise<HeadDetail> {
  return apiFetch<HeadDetail>('/api/sales/heads', {
    method: 'POST',
    body: JSON.stringify(request)
  });
}

/**
 * Gets outstanding bookings for a head.
 */
export async function getOutstandingBookings(
  id: number,
  type?: string,
  signal?: AbortSignal
): Promise<components['schemas']['OutstandingBookingResponse'][]> {
  return apiFetch<components['schemas']['OutstandingBookingResponse'][]>(`/api/sales/heads/${id}/bookings/outstanding`, {
    params: { type },
    signal
  });
}

/**
 * Looks up active heads by search term. Pass type='agent' for agency accounts, type='customer' (default) for direct customers.
 */
/**
 * Fetches aggregate KPI statistics across all matching customer/agent Heads.
 * Falls back to paginated full fetch if the backend summary endpoint is unavailable.
 */
export async function getHeadsSummary(
  params: HeadSummaryStatsQueryParams = {},
  signal?: AbortSignal
): Promise<HeadSummaryStats> {
  try {
    return await apiFetch<HeadSummaryStats>('/api/sales/heads/summary', {
      params: params as Record<string, string | number | boolean | null | undefined>,
      signal
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    const all = await getHeads({ ...params, page: 1, pageSize: 1000 }, signal);
    const items = all.items ?? [];
    let customerCount = 0;
    let agentCount = 0;
    let totalPositiveWallet = 0;
    let totalNegativeWallet = 0;
    for (const item of items) {
      const t = (item.type || '').toLowerCase();
      if (t === 'agent') agentCount++;
      else customerCount++;
      const w = Number(item.wallet ?? 0);
      if (w > 0) totalPositiveWallet += w;
      else if (w < 0) totalNegativeWallet += w;
    }
    return {
      totalCount: all.totalCount ?? items.length,
      customerCount,
      agentCount,
      totalWallet: totalPositiveWallet + totalNegativeWallet,
      totalPositiveWallet,
      totalNegativeWallet
    };
  }
}

/**
 * Fetches distinct available country codes and countries for heads.
 */
export async function getAvailableCountryCodes(type?: string, signal?: AbortSignal): Promise<CountryCodeOption[]> {
  return apiFetch<CountryCodeOption[]>('/api/sales/heads/country-codes', {
    params: { type },
    signal
  });
}

export async function lookupHeads(
  search?: string,
  limit: number = 1000,
  type?: string,
  signal?: AbortSignal
): Promise<components['schemas']['HeadLookupResponse'][]> {
  return apiFetch<components['schemas']['HeadLookupResponse'][]>('/api/sales/heads/lookup', {
    params: { search, limit, type },
    signal
  });
}

/**
 * Fetches combined Customer Heads (positive ids) and Agent Partners (negative ids)
 * for HeadSelect filter dropdowns across pages.
 */
export async function lookupCombinedHeadOptions(
  signal?: AbortSignal,
  search: string = '',
  limit: number = 1000
): Promise<any[]> {
  const [customers, agents] = await Promise.all([
    lookupHeads(search, limit, 'customer', signal).catch(() => []),
    lookupHeads(search, limit, 'agent', signal).catch(() => [])
  ]);
  const customerItems = (customers || []).map((c: any) => ({
    ...c,
    firstName: c.firstName || '',
    lastName: c.lastName || '',
    type: 'customer'
  }));
  const agentItems = (agents || []).map((a: any) => ({
    ...a,
    id: a.id > 0 ? -a.id : a.id,
    firstName: a.firstName || a.companyName || 'Agent',
    lastName: [a.lastName, 'Agent'].filter(Boolean).join(' · '),
    type: 'agent'
  }));
  return [...customerItems, ...agentItems];
}
