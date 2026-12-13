import { apiFetch } from '$lib/api/client';
import type { components } from '$lib/api/generated/api-types';

export type OtherServiceSummary = components['schemas']['OtherServiceSummaryResponse'];
export type OtherServiceSummaryPagedList = components['schemas']['OtherServiceSummaryResponsePagedResponse'];
export interface OtherServiceDocument {
  id: number;
  documentType: string;
  fileName: string;
  documentPath: string;
  contentType?: string | null;
  fileSizeBytes: number;
  createdAt?: string | null;
}

export type OtherServiceDetail = components['schemas']['OtherServiceDetailResponse'] & {
  documents?: OtherServiceDocument[];
};
export type CreateOtherServiceRequest = components['schemas']['CreateOtherServiceBookingRequest'];
export type OtherServiceBookingResponse = components['schemas']['OtherServiceBookingResponse'];
export type HeadLookup = components['schemas']['HeadLookupResponse'];

export const DOCUMENT_TYPE_PRESETS = [
  'Dummy Ticket',
  'NOC',
  'Travel Insurance',
  'Passport Copy',
  'Supporting Document',
  'Other'
] as const;

export const MAX_DOCUMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_DOCUMENT_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'] as const;

export function validateDocumentFile(file: File): string | null {
  if (!file || file.size <= 0) {
    return `"${file?.name || 'File'}" is empty.`;
  }
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasAllowedExt) {
    return `"${file.name}" has an unsupported format. Allowed: PDF, JPG, JPEG, PNG, WEBP.`;
  }
  if (file.size > MAX_DOCUMENT_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB size limit.`;
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface OtherServicesQueryParams {
  isDealClosed?: boolean | string;
  dealStatus?: string;
  page?: number;
  pageSize?: number;
  paymentStatus?: string;
  processingStatus?: string;
  searchTerm?: string;
}

/**
 * Fetches the paginated other services bookings.
 */
export async function getOtherServices(params: OtherServicesQueryParams, signal?: AbortSignal): Promise<OtherServiceSummaryPagedList> {
  return apiFetch<OtherServiceSummaryPagedList>('/api/sales/bookings/other', {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}

/**
 * Fetches a specific other service booking detail record.
 */
export async function getOtherServiceById(id: number | string, signal?: AbortSignal): Promise<OtherServiceDetail> {
  return apiFetch<OtherServiceDetail>(`/api/sales/bookings/other/${id}`, { signal });
}

/**
 * Creates a new other service booking with idempotency.
 */
export async function createOtherService(
  request: CreateOtherServiceRequest,
  idempotencyKey: string,
  signal?: AbortSignal
): Promise<OtherServiceBookingResponse> {
  return apiFetch<OtherServiceBookingResponse>('/api/sales/bookings/other', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(request),
    signal
  });
}

/**
 * Uploads one or more supporting documents for an other service booking.
 */
export async function uploadOtherServiceDocuments(
  bookingId: number | string,
  items: { file: File; documentType: string }[],
  signal?: AbortSignal
): Promise<OtherServiceDocument[]> {
  const formData = new FormData();
  for (const item of items) {
    formData.append('files', item.file);
    formData.append('documentTypes', (item.documentType || 'Supporting Document').trim() || 'Supporting Document');
  }

  return apiFetch<OtherServiceDocument[]>(`/api/sales/bookings/other/${bookingId}/documents`, {
    method: 'POST',
    body: formData,
    signal
  });
}

/**
 * Deletes a supporting document attached to an other service booking.
 */
export async function deleteOtherServiceDocument(
  bookingId: number | string,
  documentId: number | string,
  signal?: AbortSignal
): Promise<void> {
  return apiFetch<void>(`/api/sales/bookings/other/${bookingId}/documents/${documentId}`, {
    method: 'DELETE',
    signal
  });
}

/**
 * Looks up active customer heads by search query for selection dropdowns.
 */
export async function lookupHeads(search?: string, limit = 20, signal?: AbortSignal): Promise<HeadLookup[]> {
  return apiFetch<HeadLookup[]>('/api/sales/heads/lookup', {
    params: { search, limit },
    signal
  });
}
