import { apiFetch } from '$lib/api/client';
import type { components } from '$lib/api/generated/api-types';

export type LeadPipelineStage =
  | 'Pending'
  | 'Followed Up'
  | 'Qualified'
  | 'Quotation Sent'
  | 'Completed'
  | 'Converted'
  | 'Lost';

export type LeadPriority = 'Hot' | 'Warm' | 'Cold';

export interface LeadActivity {
  id: number;
  leadId: number;
  activityType: string;
  outcome?: string | null;
  note?: string | null;
  nextReminderDate?: string | null;
  createdAt: string;
  createdById: number;
  createdByName?: string | null;
}

export interface LeadSummary {
  id: number;
  name: string;
  countryCode: string;
  mobileNo: string;
  email?: string | null;
  services?: string | null;
  description?: string | null;
  leadSource?: string | null;
  status: string;
  priority?: LeadPriority | string;
  estimatedValue?: number | null;
  nextActionNote?: string | null;
  lastFollowedUpAt?: string | null;
  followUpCount?: number;
  convertedHeadId?: number | null;
  convertedAt?: string | null;
  reminderActive?: boolean;
  reminderDate?: string | null;
  createdAt?: string | null;
  createdByName?: string | null;
  createdById?: number;
}

export interface LeadDetail extends LeadSummary {
  description?: string | null;
  lostReason?: string | null;
  activities?: LeadActivity[];
}

export interface LeadSummaryPagedList {
  items: LeadSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface LeadsQueryParams {
  page?: number;
  pageSize?: number;
  searchTerm?: string;
  status?: string;
  priority?: string;
  leadSource?: string;
  reminderFilter?: 'overdue' | 'due_today' | 'due_or_overdue' | 'upcoming' | string;
  sortBy?: 'createdAt' | 'reminderDate' | 'lastFollowedUpAt' | 'estimatedValue' | 'name' | 'status' | string;
  sortOrder?: 'asc' | 'desc';
}

export type CreateLeadRequest = components['schemas']['CreateLeadRequest'] & {
  email?: string | null;
  priority?: string | null;
  estimatedValue?: number | null;
  nextActionNote?: string | null;
};

export type UpdateLeadRequest = components['schemas']['UpdateLeadRequest'] & {
  email?: string | null;
  priority?: string | null;
  estimatedValue?: number | null;
  lostReason?: string | null;
  nextActionNote?: string | null;
};

export interface FollowUpLeadRequest {
  note?: string | null;
  channel?: string | null;
  outcome?: string | null;
  nextReminderDate?: string | null;
  clearReminder?: boolean;
  nextStatus?: string | null;
}

export interface LogLeadActivityRequest {
  activityType: string;
  outcome?: string | null;
  note?: string | null;
  nextReminderDate?: string | null;
}

export interface UpdateLeadStageRequest {
  status: string;
  lostReason?: string | null;
  note?: string | null;
}

export interface ConvertLeadRequest {
  existingHeadId?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  nationality?: string | null;
  address?: string | null;
}

export const PIPELINE_STAGES: { value: LeadPipelineStage; label: string; colorClass: string }[] = [
  { value: 'Pending', label: 'Pending', colorClass: 'border-t-amber-500' },
  { value: 'Followed Up', label: 'Followed Up', colorClass: 'border-t-sky-500' },
  { value: 'Qualified', label: 'Qualified', colorClass: 'border-t-indigo-500' },
  { value: 'Quotation Sent', label: 'Quotation Sent', colorClass: 'border-t-purple-500' },
  { value: 'Converted', label: 'Converted', colorClass: 'border-t-emerald-500' },
  { value: 'Completed', label: 'Completed', colorClass: 'border-t-green-600' },
  { value: 'Lost', label: 'Lost', colorClass: 'border-t-red-500' }
];

export const LEAD_PRIORITIES: LeadPriority[] = ['Hot', 'Warm', 'Cold'];

export function isLeadTerminal(status?: string | null): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'completed' || s === 'converted' || s === 'lost';
}

export type ReminderState = 'overdue' | 'today' | 'upcoming' | 'none';

export function getReminderState(reminderDate?: string | null, status?: string | null): ReminderState {
  if (!reminderDate || isLeadTerminal(status)) return 'none';
  const d = new Date(reminderDate);
  if (Number.isNaN(d.getTime())) return 'none';

  const now = new Date();
  const remDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  if (remDay < todayDay) return 'overdue';
  if (remDay === todayDay) return 'today';
  return 'upcoming';
}

export function formatWhatsAppUrl(countryCode?: string | null, mobileNo?: string | null): string {
  const digits = `${countryCode || ''}${mobileNo || ''}`.replace(/[^\d]/g, '');
  return digits ? `https://wa.me/${digits}` : '#';
}

export function formatTelHref(countryCode?: string | null, mobileNo?: string | null): string {
  const clean = `${countryCode || ''}${mobileNo || ''}`.replace(/\s+/g, '');
  return clean ? `tel:${clean}` : '#';
}

/**
 * Fetches paginated list of leads owned by the salesman.
 */
export async function getLeads(params: LeadsQueryParams, signal?: AbortSignal): Promise<LeadSummaryPagedList> {
  return apiFetch<LeadSummaryPagedList>('/api/sales/leads', {
    params: params as Record<string, string | number | boolean | null | undefined>,
    signal
  });
}

/**
 * Fetches details and activity timeline for a specific lead.
 */
export async function getLeadById(id: number, signal?: AbortSignal): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}`, { signal });
}

/**
 * Creates a new sales lead.
 */
export async function createLead(request: CreateLeadRequest): Promise<LeadDetail> {
  return apiFetch<LeadDetail>('/api/sales/leads', {
    method: 'POST',
    body: JSON.stringify(request)
  });
}

/**
 * Updates an existing sales lead.
 */
export async function updateLead(id: number, request: UpdateLeadRequest): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request)
  });
}

/**
 * Marks a lead as followed up, logs activity, and clears or schedules the next reminder.
 */
export async function followUpLead(id: number, request: FollowUpLeadRequest = {}): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}/follow-up`, {
    method: 'POST',
    body: JSON.stringify(request)
  });
}

/**
 * Logs a CRM note, call, WhatsApp, email, or quotation activity on a lead.
 */
export async function addLeadActivity(id: number, request: LogLeadActivityRequest): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}/activities`, {
    method: 'POST',
    body: JSON.stringify(request)
  });
}

/**
 * Updates the pipeline stage of a lead.
 */
export async function updateLeadStage(id: number, request: UpdateLeadStageRequest): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}/stage`, {
    method: 'PATCH',
    body: JSON.stringify(request)
  });
}

/**
 * Converts a lead into a Customer Head (or links an existing head).
 */
export async function convertLeadToHead(id: number, request: ConvertLeadRequest = {}): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`/api/sales/leads/${id}/convert`, {
    method: 'POST',
    body: JSON.stringify(request)
  });
}

/**
 * Archives (soft-deletes) a sales lead.
 */
export async function archiveLead(id: number): Promise<void> {
  return apiFetch<void>(`/api/sales/leads/${id}`, {
    method: 'DELETE'
  });
}
