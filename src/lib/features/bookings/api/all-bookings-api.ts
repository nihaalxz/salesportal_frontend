import { apiFetch } from '$lib/api/client';

export interface UnifiedBookingSummary {
  id: number;
  documentNumber?: string | null;
  serviceType: 'flights' | 'hotels' | 'visas' | 'vfs' | 'holidays' | 'transport' | 'other-services' | string;
  serviceLabel: string;
  headName?: string | null;
  details?: string | null;
  primaryPerson?: string | null;
  paymentMethod?: string | null;
  paymentStatus: string;
  processingStatus: string;
  isDealClosed: boolean;
  operationClosed: boolean;
  payableAmount: number;
  travelOrEventDate?: string | null;
  createdAt?: string | null;
  visaGroupId?: string | null;
  groupTotalCount?: number | null;
  groupSequence?: number | null;
  isGroupVisa?: boolean;
}

export interface UnifiedBookingPagedResponse {
  items: UnifiedBookingSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  serviceCounts?: Record<string, number> | null;
}

export interface AllBookingsQueryParams {
  page?: number;
  pageSize?: number;
  serviceType?: string;
  paymentStatus?: string;
  processingStatus?: string;
  searchTerm?: string;
  startDate?: string;
  endDate?: string;
  dealStatus?: string;
  headId?: number;
  agentId?: number;
  clientType?: string;
}

export async function getAllBookings(
  params: AllBookingsQueryParams,
  signal?: AbortSignal
): Promise<UnifiedBookingPagedResponse> {
  return apiFetch<UnifiedBookingPagedResponse>('/api/sales/bookings/all', {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}
