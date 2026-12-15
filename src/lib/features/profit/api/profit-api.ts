import { apiFetch } from '$lib/api/client';
import { parseDate } from '$lib/formatters/date';
import { getVisaApplications, type VisaApplicationSummary } from '$lib/features/visas/api/visas-api';
import { getFlightBookings, type FlightBookingSummary } from '$lib/features/flights/api/flights-api';
import { getHotelBookings } from '$lib/features/hotels/api/hotels-api';
import { getVfsAppointments } from '$lib/features/vfs/api/vfs-api';
import { getTransportations } from '$lib/features/transport/api/transport-api';
import { getHolidayPackages } from '$lib/features/holidays/api/holidays-api';
import { getOtherServices } from '$lib/features/other-services/api/other-services-api';

export type ProfitType = 'Normal' | 'Rejection' | 'Inhouse' | 'Adjustment';
export type SupplierCostSource = 'Estimated' | 'Approved' | 'Reconciled' | 'Rejection';

export interface SalesmanProfitRecord {
  id: number;
  salesmanId: number;
  bookingType: string;
  bookingId: number;
  documentNumber?: string;
  payableAmount: number;
  finalSupplierCost: number;
  profitAmount: number;
  profitType: ProfitType;
  supplierCostSource: SupplierCostSource;
  accountsApprovedTotal?: number;
  rejectionFee?: number;
  isFinal: boolean;
  bookingCreatedAt: string;
  finalizedAt?: string;
  lastReconciledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalesmanProfitSummary {
  salesmanId: number;
  totalProfit: number;
  monthlyProfit: number;
  allTimeProfit: number;
  approvedProfit: number;
  estimatedProfit: number;
  totalBookingsCount: number;
  finalizedCount: number;
}

export interface ServiceProfitBreakdown {
  serviceType: string;
  bookingCount: number;
  payableAmount: number;
  supplierCost: number;
  profitAmount: number;
  finalizedCount: number;
}

export interface SalesmanServiceProfitSummary {
  salesmanId: number;
  totalProfit: number;
  breakdown: ServiceProfitBreakdown[];
}

export interface ApplicationProfitItem {
  id: number;
  bookingId?: number;
  documentNumber: string;
  serviceType: 'Visa' | 'Flight' | 'Hotel' | 'VFS' | 'Transport' | 'Holiday' | 'Other';
  headId?: number | null;
  agentId?: number | null;
  headKey?: string | null;
  headName?: string | null;
  clientName: string;
  payableAmount: number;
  supplierCost: number;
  profitAmount: number;
  estimatedProfitAmount?: number;
  paymentStatus: string;
  processingStatus: string;
  isSettled: boolean;
  costSource: string;
  createdAt: string;
  finalizedAt?: string | null;
  detailUrl: string;
}

export async function getBookingProfit(bookingType: string, bookingId: number | string): Promise<SalesmanProfitRecord | null> {
  try {
    return await apiFetch<SalesmanProfitRecord>(`/api/sales/profit/${encodeURIComponent(bookingType)}/${encodeURIComponent(bookingId)}`);
  } catch {
    return null;
  }
}

export async function getProfitSummary(salesmanId?: number): Promise<SalesmanProfitSummary | null> {
  try {
    const query = salesmanId ? `?salesmanId=${salesmanId}` : '';
    return await apiFetch<SalesmanProfitSummary>(`/api/sales/profit/summary${query}`);
  } catch {
    return null;
  }
}

export async function getMonthlyProfit(year?: number, month?: number, salesmanId?: number): Promise<{ salesmanId: number; year: number; month: number; monthlyProfit: number } | null> {
  try {
    const params = new URLSearchParams();
    if (year) params.append('year', String(year));
    if (month) params.append('month', String(month));
    if (salesmanId) params.append('salesmanId', String(salesmanId));
    const query = params.toString() ? `?${params.toString()}` : '';
    return await apiFetch<{ salesmanId: number; year: number; month: number; monthlyProfit: number }>(`/api/sales/profit/monthly${query}`);
  } catch {
    return null;
  }
}

export async function getProfitByService(salesmanId?: number): Promise<SalesmanServiceProfitSummary | null> {
  try {
    const query = salesmanId ? `?salesmanId=${salesmanId}` : '';
    return await apiFetch<SalesmanServiceProfitSummary>(`/api/sales/profit/by-service${query}`);
  } catch {
    return null;
  }
}

function normalizeServiceType(raw: string | null | undefined): ApplicationProfitItem['serviceType'] {
  const lower = (raw || '').toLowerCase().replace(/[_-]/g, '');
  if (lower.includes('visa')) return 'Visa';
  if (lower.includes('vfs')) return 'VFS';
  if (lower.includes('flight')) return 'Flight';
  if (lower.includes('hotel')) return 'Hotel';
  if (lower.includes('transport')) return 'Transport';
  if (lower.includes('holiday')) return 'Holiday';
  return 'Other';
}

function getDetailUrl(serviceType: ApplicationProfitItem['serviceType'], bookingId: number): string {
  switch (serviceType) {
    case 'Visa': return `/bookings/visas/${bookingId}`;
    case 'Flight': return `/bookings/flights/${bookingId}`;
    case 'Hotel': return `/bookings/hotels/${bookingId}`;
    case 'VFS': return `/bookings/vfs/${bookingId}`;
    case 'Transport': return `/bookings/transport/${bookingId}`;
    case 'Holiday': return `/bookings/holidays/${bookingId}`;
    case 'Other': return `/bookings/other-services/${bookingId}`;
  }
}

async function fetchAllBookingPages<T>(
  fetcher: (
    page: number,
    pageSize: number
  ) => Promise<{ items?: T[] | null; totalCount?: number | null; totalPages?: number | null } | null | undefined>
): Promise<T[]> {
  const pageSize = 1000;
  const first = await fetcher(1, pageSize).catch(() => null);
  if (!first || !Array.isArray(first.items)) return [];

  const all: T[] = [...first.items];
  const totalPages = first.totalPages ?? (first.totalCount ? Math.ceil(first.totalCount / pageSize) : 1);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) => fetcher(i + 2, pageSize).catch(() => null))
    );
    for (const res of rest) {
      if (res && Array.isArray(res.items)) {
        all.push(...res.items);
      }
    }
  }
  return all;
}

/**
 * Fetches all bookings across all 7 service tables and joins them with authoritative
 * SalesmanProfitRecords, matching Accounts Portal (/reports/salesmen) counts, sales volume,
 * and finalized-only profit semantics.
 */
export async function fetchSalesmanApplicationProfitList(): Promise<ApplicationProfitItem[]> {
  try {
    const [
      visas,
      flights,
      hotels,
      vfsList,
      transports,
      holidays,
      otherServices,
      profitRecordsRaw
    ] = await Promise.all([
      fetchAllBookingPages<VisaApplicationSummary>((page, pageSize) => getVisaApplications({ page, pageSize })),
      fetchAllBookingPages<FlightBookingSummary>((page, pageSize) => getFlightBookings({ page, pageSize })),
      fetchAllBookingPages((page, pageSize) => getHotelBookings({ page, pageSize })),
      fetchAllBookingPages((page, pageSize) => getVfsAppointments({ page, pageSize })),
      fetchAllBookingPages((page, pageSize) => getTransportations({ page, pageSize })),
      fetchAllBookingPages((page, pageSize) => getHolidayPackages({ page, pageSize })),
      fetchAllBookingPages((page, pageSize) => getOtherServices({ page, pageSize })),
      apiFetch<any[]>('/api/sales/profit/records').catch(() => [])
    ]);

    const profitRecords = Array.isArray(profitRecordsRaw) ? profitRecordsRaw : [];
    const profitById = new Map<string, any>();
    const profitByDoc = new Map<string, any>();

    for (const r of profitRecords) {
      const sType = normalizeServiceType(r.bookingType);
      if (r.bookingId && Number(r.bookingId) > 0) {
        profitById.set(`${sType}:${r.bookingId}`, r);
      }
      if (r.documentNumber && String(r.documentNumber).trim()) {
        profitByDoc.set(`${sType}:${String(r.documentNumber).trim().toLowerCase()}`, r);
      }
    }

    const matchedRecordIds = new Set<number>();
    const combined: ApplicationProfitItem[] = [];

    function mergeBooking(
      serviceType: ApplicationProfitItem['serviceType'],
      booking: any,
      fallbackClientName: string
    ) {
      const bookingId = Number(booking.id) || 0;
      const docNo = (booking.documentNumber || `${serviceType}-${bookingId}`).toString();
      const docKey = docNo.trim().toLowerCase();

      const profitRec =
        profitById.get(`${serviceType}:${bookingId}`) ??
        profitByDoc.get(`${serviceType}:${docKey}`) ??
        null;

      if (profitRec?.id) {
        matchedRecordIds.add(Number(profitRec.id));
      }

      const isSettled = Boolean(profitRec?.isFinal);
      const costSource = profitRec?.profitType === 'Rejection'
        ? 'Rejection'
        : (isSettled ? 'Approved' : 'Estimated');

      // Authoritative finalized profit only (unsettled/open deals contribute 0)
      const finalizedProfit = isSettled ? (Number(profitRec.profitAmount) || 0) : 0;
      const estimatedProfit = !isSettled && profitRec ? (Number(profitRec.profitAmount) || 0) : 0;
      const supplierCost = isSettled && profitRec
        ? (Number(profitRec.accountsApprovedTotal ?? profitRec.finalSupplierCost) || 0)
        : (profitRec ? (Number(profitRec.finalSupplierCost) || 0) : 0);

      const headId = Number(booking.headId ?? profitRec?.headId) || null;
      const agentId = Number(booking.agentId ?? profitRec?.agentId) || null;
      const headKey = headId ? `customer:${headId}` : (agentId ? `agent:${agentId}` : null);
      const headName = (booking.headName || profitRec?.headName || '').toString().trim() || null;

      combined.push({
        id: bookingId || Number(profitRec?.id) || 0,
        bookingId,
        documentNumber: docNo,
        serviceType,
        headId,
        agentId,
        headKey,
        headName,
        clientName: (headName || fallbackClientName || profitRec?.clientName || docNo).toString().trim(),
        payableAmount: Number(booking.payableAmount) || 0,
        supplierCost,
        profitAmount: finalizedProfit,
        estimatedProfitAmount: estimatedProfit,
        paymentStatus: (booking.paymentStatus || (isSettled ? 'paid' : 'pending')).toString(),
        processingStatus: (booking.processingStatus || (isSettled ? 'completed' : 'processing')).toString(),
        isSettled,
        costSource,
        createdAt: booking.createdAt || profitRec?.bookingCreatedAt || profitRec?.createdAt || new Date().toISOString(),
        finalizedAt: isSettled ? (profitRec?.finalizedAt || profitRec?.updatedAt || null) : null,
        detailUrl: getDetailUrl(serviceType, bookingId)
      });
    }

    for (const v of visas) {
      mergeBooking('Visa', v, v.applicantNames || v.visaPackName || 'Visa Applicant');
    }
    for (const f of flights) {
      mergeBooking('Flight', f, f.passengerNames || `${f.fromLocation || ''} → ${f.toLocation || ''}`.trim() || 'Flight Passenger');
    }
    for (const h of hotels) {
      mergeBooking('Hotel', h, h.guestName || h.hotelName || 'Hotel Guest');
    }
    for (const vfs of vfsList) {
      mergeBooking('VFS', vfs, vfs.name || 'VFS Appointment');
    }
    for (const tr of transports) {
      mergeBooking('Transport', tr, tr.name || `${tr.pickup || ''} → ${tr.drop || ''}`.trim() || 'Transportation');
    }
    for (const hol of holidays) {
      mergeBooking('Holiday', hol, hol.passengerName || hol.country || 'Holiday Package');
    }
    for (const ot of otherServices) {
      mergeBooking('Other', ot, ot.name || ot.serviceName || 'Other Service');
    }

    // Include any finalized profit records not present in the 7 booking queries (e.g. operator-created agent deals)
    for (const r of profitRecords) {
      const recId = Number(r.id);
      if (matchedRecordIds.has(recId)) continue;
      if (!r.isFinal) continue;

      const serviceType = normalizeServiceType(r.bookingType);
      const bookingId = Number(r.bookingId) || 0;
      const costSource = r.profitType === 'Rejection' ? 'Rejection' : 'Approved';
      const headId = Number(r.headId) || null;
      const agentId = Number(r.agentId) || null;
      const headKey = headId ? `customer:${headId}` : (agentId ? `agent:${agentId}` : null);
      const headName = (r.headName || '').toString().trim() || null;

      combined.push({
        id: recId,
        bookingId,
        documentNumber: r.documentNumber || `${serviceType}-${bookingId}`,
        serviceType,
        headId,
        agentId,
        headKey,
        headName,
        clientName: headName || r.clientName || r.documentNumber || `${serviceType} #${bookingId}`,
        payableAmount: Number(r.payableAmount) || 0,
        supplierCost: Number(r.accountsApprovedTotal ?? r.finalSupplierCost) || 0,
        profitAmount: Number(r.profitAmount) || 0,
        estimatedProfitAmount: 0,
        paymentStatus: 'paid',
        processingStatus: 'completed',
        isSettled: true,
        costSource,
        createdAt: r.bookingCreatedAt || r.createdAt || new Date().toISOString(),
        finalizedAt: r.finalizedAt || r.updatedAt || null,
        detailUrl: getDetailUrl(serviceType, bookingId)
      });
    }

    return combined.sort((a, b) => {
      const ta = parseDate(a.createdAt)?.getTime() ?? 0;
      const tb = parseDate(b.createdAt)?.getTime() ?? 0;
      return tb - ta;
    });
  } catch (err) {
    console.error('Error fetching salesman application & profit list:', err);
    return [];
  }
}
