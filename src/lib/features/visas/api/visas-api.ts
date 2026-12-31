import { apiFetch, DEFAULT_BASE_URL } from '$lib/api/client';
import { getStoredToken } from '$lib/auth/session';
import type { components } from '$lib/api/generated/api-types';

export interface VisaGroupSibling {
  id: number;
  documentNumber: string;
  groupSequence?: number | null;
  applicantName?: string | null;
  passportNo?: string | null;
  processingStatus: string;
  payableAmount: number;
}

export type VisaApplicationSummary = components['schemas']['VisaApplicationSummaryResponse'] & {
  applicantNames?: string | null;
  countryName?: string | null;
  country?: string | null;
  narration?: string | null;
  visaGroupId?: string | null;
  groupTotalCount?: number | null;
  groupSequence?: number | null;
  isGroupVisa?: boolean;
};
export type VisaApplicationSummaryPagedList = components['schemas']['VisaApplicationSummaryResponsePagedResponse'];
export type VisaApplicationDetail = components['schemas']['VisaApplicationDetailResponse'] & {
  narration?: string | null;
  visaGroupId?: string | null;
  groupTotalCount?: number | null;
  groupSequence?: number | null;
  isGroupVisa?: boolean;
  groupSiblings?: VisaGroupSibling[];
};
export type CreateVisaApplicantRequest = components['schemas']['VisaApplicantRequest'] & {
  narration?: string | null;
};
export type CreateVisaRequest = Omit<components['schemas']['CreateVisaBookingRequest'], 'applicants'> & {
  narration?: string | null;
  applicants: CreateVisaApplicantRequest[];
};
export type VisaBookingResponse = (components['schemas']['VisaBookingResponse'] extends Record<string, any> ? components['schemas']['VisaBookingResponse'] : {}) & {
  id: number;
  documentNumber: string;
  narration?: string | null;
  visaGroupId?: string | null;
  groupTotalCount?: number | null;
  groupSequence?: number | null;
};
export interface BulkVisaBookingResponse {
  visaGroupId?: string | null;
  totalCreated: number;
  totalPayableAmount: number;
  bookings: VisaBookingResponse[];
}
export type HeadLookup = components['schemas']['HeadLookupResponse'];

/**
 * Fetches a specific visa booking detail record.
 */
export async function getVisaApplicationById(id: number | string, signal?: AbortSignal): Promise<VisaApplicationDetail> {
  return apiFetch<VisaApplicationDetail>(`/api/sales/bookings/visas/${id}`, { signal });
}

export interface VisaQueryParams {
  page?: number;
  pageSize?: number;
  paymentStatus?: string;
  processingStatus?: string;
  searchTerm?: string;
  isDealClosed?: boolean | string;
  dealStatus?: string;
}

/**
 * Fetches the paginated visa applications.
 */
export async function getVisaApplications(params: VisaQueryParams, signal?: AbortSignal): Promise<VisaApplicationSummaryPagedList> {
  return apiFetch<VisaApplicationSummaryPagedList>('/api/sales/bookings/visas', {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}

/**
 * Creates a new visa booking application.
 */
export async function createVisaBooking(
  request: CreateVisaRequest,
  idempotencyKey: string,
  signal?: AbortSignal
): Promise<VisaBookingResponse> {
  return apiFetch<VisaBookingResponse>('/api/sales/bookings/visas', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(request),
    signal
  });
}

/**
 * Creates individual visa bookings (one document number per applicant) in one atomic batch.
 */
export async function createVisaBookingsBulk(
  request: CreateVisaRequest,
  idempotencyKey: string,
  signal?: AbortSignal
): Promise<BulkVisaBookingResponse> {
  return apiFetch<BulkVisaBookingResponse>('/api/sales/bookings/visas/bulk', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(request),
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

export interface VisaCountryMaster {
  id: number;
  name: string;
  code: string | null;
  isActive: boolean;
  packagesCount: number;
}

export interface VisaPackageMaster {
  id: number;
  countryId: number;
  countryName: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export async function getVisaCountries(signal?: AbortSignal): Promise<VisaCountryMaster[]> {
  return apiFetch<VisaCountryMaster[]>('/api/sales/bookings/visas/countries', { signal });
}

export async function getVisaPackages(countryId?: number, signal?: AbortSignal): Promise<VisaPackageMaster[]> {
  const params: Record<string, any> = {};
  if (countryId) params.countryId = countryId;
  return apiFetch<VisaPackageMaster[]>('/api/sales/bookings/visas/packages', { params, signal });
}

export interface ApplicantDocReuploadPayload {
  applicantId: number;
  passportCopy?: string | null;
  iqamaHotelNo?: string | null;
  bankDoc?: string | null;
}

export async function reuploadVisaDocuments(
  bookingId: number,
  applicants: ApplicantDocReuploadPayload[],
  signal?: AbortSignal
): Promise<void> {
  return apiFetch<void>(`/api/sales/bookings/visas/${bookingId}/reupload-documents`, {
    method: 'POST',
    body: JSON.stringify({ applicants }),
    signal
  });
}

export type VisaStatusFreshness =
  | 'Verified'
  | 'Stale'
  | 'Unknown'
  | 'AwaitingOperatorConfirmation'
  | 'TemporarilyUnavailable';

export interface VisaApplicantStatusSummary {
  applicantId: number;
  fullName: string;
  nationality?: string | null;
  govtApplicationNo?: string | null;
  governmentStatus: string;
  governmentStatusSource?: string | null;
  statusFreshness: VisaStatusFreshness | string;
  lastVerifiedGovernmentStatusUtc?: string | null;
  requiresManualReview: boolean;
  missingDocuments: string[];
}

export interface VisaTimelineEntry {
  timestampUtc: string;
  eventType: string;
  status: string;
  sourceType: string;
  verificationStatus: string;
  details?: string | null;
}

export interface VisaConsolidatedStatusSummary {
  applicationId: number;
  applicationReference: string;
  applicantName: string;
  visaType?: string | null;
  destinationCountry?: string | null;
  paymentStatus: string;
  processingStatus: string;
  governmentApplicationNumber?: string | null;
  governmentStatus: string;
  governmentStatusSource?: string | null;
  submissionDateUtc?: string | null;
  assignedOperatorDisplayName?: string | null;
  lastGovernmentPortalCheckUtc?: string | null;
  lastVerifiedGovernmentStatusUtc?: string | null;
  nextScheduledCheckUtc?: string | null;
  missingDocuments: string[];
  pendingFollowUpRequest?: string | null;
  availableApprovedVisaDocument?: string | null;
  rejectionReason?: string | null;
  statusFreshness: VisaStatusFreshness | string;
  operationsReachable: boolean;
  freshnessNotice?: string | null;
  applicants: VisaApplicantStatusSummary[];
  timeline: VisaTimelineEntry[];
}

export interface VisaBatchStatusIndicator {
  applicationId: number;
  governmentApplicationNumber?: string | null;
  governmentStatus: string;
  statusFreshness: VisaStatusFreshness | string;
  assignedOperatorDisplayName?: string | null;
  lastVerifiedGovernmentStatusUtc?: string | null;
  missingDocumentsCount: number;
  hasApprovedVisaDocument: boolean;
  operationsReachable: boolean;
}

export interface VisaReplyTemplateOption {
  key: string;
  label: string;
}

export interface VisaCustomerReplyResponse {
  applicationId: number;
  applicationReference: string;
  templateKey: string;
  templateLabel: string;
  statusFreshness: string;
  replyText: string;
  verifiedFactsUsed: string[];
  availableTemplates: VisaReplyTemplateOption[];
}

export async function getVisaStatusSummary(
  id: number | string,
  signal?: AbortSignal
): Promise<VisaConsolidatedStatusSummary> {
  return apiFetch<VisaConsolidatedStatusSummary>(`/api/sales/visas/${id}/status-summary`, { signal });
}

export async function getVisaStatusHistory(
  id: number | string,
  page = 1,
  pageSize = 20,
  signal?: AbortSignal
): Promise<{ items: VisaTimelineEntry[]; page: number; pageSize: number; totalCount: number; totalPages: number }> {
  return apiFetch(`/api/sales/visas/${id}/status-history`, {
    params: { page, pageSize },
    signal
  });
}

export async function getVisaCustomerReply(
  id: number | string,
  template?: string,
  signal?: AbortSignal
): Promise<VisaCustomerReplyResponse> {
  return apiFetch<VisaCustomerReplyResponse>(`/api/sales/visas/${id}/customer-reply`, {
    params: template ? { template } : undefined,
    signal
  });
}

export async function getVisaBatchStatusSummaries(
  ids: number[],
  signal?: AbortSignal
): Promise<VisaBatchStatusIndicator[]> {
  const unique = Array.from(new Set(ids.filter((id) => Number.isFinite(id) && id > 0)));
  if (unique.length === 0) return [];
  return apiFetch<VisaBatchStatusIndicator[]>('/api/sales/visas/status-summaries', {
    params: { ids: unique.join(',') },
    signal
  });
}

export interface LiveVisaProgressStepDto {
  step: string;
  status: string;
  timestampUtc: string;
}

export interface LiveVisaStatusResponse {
  success: boolean;
  applicationId: number;
  applicantId?: number | null;
  documentNumber: string;
  applicantName: string;
  maskedPassportNumber: string;
  governmentApplicationNumber?: string | null;
  existingErpProcessingStatus: string;
  existingErpGovernmentStatus: string;
  hasStatusDiscrepancy: boolean;
  lookupOutcome: string;
  governmentStatus?: string | null;
  governmentStatusText?: string | null;
  source: string;
  checkedAtUtc: string;
  processingDurationMs: number;
  verificationRequired: boolean;
  identityMatched: boolean;
  errorCode?: string | null;
  userFriendlyMessage: string;
  assistedPortalUrl?: string | null;
  aiInterpretationNote?: string | null;
  executedSteps: LiveVisaProgressStepDto[];
}

export async function checkLiveVisaStatus(
  id: number | string,
  applicantId?: number | null,
  signal?: AbortSignal
): Promise<LiveVisaStatusResponse> {
  return apiFetch<LiveVisaStatusResponse>(`/api/sales/visas/${id}/live-status`, {
    method: 'POST',
    body: JSON.stringify({ applicantId: applicantId ?? null }),
    signal
  });
}

export async function streamLiveVisaStatus(
  id: number | string,
  applicantId: number | null | undefined,
  onProgress: (step: LiveVisaProgressStepDto) => void,
  signal?: AbortSignal
): Promise<LiveVisaStatusResponse> {
  const token = getStoredToken();
  const baseUrl = DEFAULT_BASE_URL.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream'
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(`${baseUrl}/api/sales/visas/${id}/live-status/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ applicantId: applicantId ?? null }),
    signal
  });

  if (!resp.ok || !resp.body) {
    return checkLiveVisaStatus(id, applicantId, signal);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: LiveVisaStatusResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);

      let eventType = 'message';
      const dataLines: string[] = [];
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) continue;

      try {
        const parsed = JSON.parse(dataLines.join('\n'));
        if (eventType === 'progress') {
          onProgress(parsed as LiveVisaProgressStepDto);
        } else if (eventType === 'complete') {
          finalResult = parsed as LiveVisaStatusResponse;
        }
      } catch {
        // Ignore malformed fragment
      }
    }
  }

  return finalResult ?? checkLiveVisaStatus(id, applicantId, signal);
}

export interface AiTrackedVisaItemDto {
  applicationId: number;
  documentNumber: string;
  headName: string;
  clientType: string;
  applicantNames: string;
  applicantCount: number;
  visaPackageName?: string | null;
  countryName: string;
  processingStatus: string;
  aiGovernmentStatus: string;
  checkedByAi: boolean;
  lastAiCheckedAtUtc?: string | null;
  createdAtUtc?: string | null;
  applicantWithPassports?: string | null;
  sharedToCustomer: boolean;
  sharedToCustomerAtUtc?: string | null;
  approvedAtUtc?: string | null;
  printDeadlineUtc?: string | null;
  headMobileNo?: string | null;
  headId?: number | null;
  agentId?: number | null;
  visaGroupId?: string | null;
  groupTotalCount?: number | null;
  groupSequence?: number | null;
  isGroupVisa?: boolean;
}

export interface AiTrackedVisaSummaryCountsDto {
  totalTracked: number;
  approvedCount: number;
  rejectedCount: number;
  printedCount?: number;
  pendingPrintCount?: number;
  sharedCount?: number;
  expiringSoonCount?: number;
}

export interface UpdateVisaSharedToCustomerResponse {
  applicationId: number;
  sharedToCustomer: boolean;
  sharedToCustomerAtUtc?: string | null;
}

export interface AiTrackedVisaListResponse {
  items: AiTrackedVisaItemDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  operationsReachable: boolean;
  summary: AiTrackedVisaSummaryCountsDto;
}

export type SystemTrackedVisaItemDto = AiTrackedVisaItemDto;
export type SystemTrackedVisaSummaryCountsDto = AiTrackedVisaSummaryCountsDto;
export type SystemTrackedVisaListResponse = AiTrackedVisaListResponse;

export async function getSystemTrackedVisas(
  params: { aiStatus?: string; searchTerm?: string; headId?: number; agentId?: number; page?: number; pageSize?: number } = {},
  signal?: AbortSignal
): Promise<SystemTrackedVisaListResponse> {
  return apiFetch<SystemTrackedVisaListResponse>('/api/sales/visas/system-tracked', {
    params: {
      aiStatus: params.aiStatus || undefined,
      searchTerm: params.searchTerm || undefined,
      headId: params.headId && params.headId > 0 ? params.headId : undefined,
      agentId: params.agentId && params.agentId > 0 ? params.agentId : undefined,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20
    },
    signal
  });
}

export async function updateVisaSharedToCustomer(
  applicationId: number,
  sharedToCustomer: boolean,
  signal?: AbortSignal
): Promise<UpdateVisaSharedToCustomerResponse> {
  return apiFetch<UpdateVisaSharedToCustomerResponse>(`/api/sales/visas/${applicationId}/shared-to-customer`, {
    method: 'PATCH',
    body: JSON.stringify({ sharedToCustomer }),
    signal
  });
}

export const getAiTrackedVisas = getSystemTrackedVisas;
