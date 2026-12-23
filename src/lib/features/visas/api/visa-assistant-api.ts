import { apiFetch, DEFAULT_BASE_URL } from '$lib/api/client';
import { getStoredToken } from '$lib/auth/session';
import type { LiveVisaStatusResponse, VisaCustomerReplyResponse } from './visas-api';

export interface VisaAssistantTurnDto {
  role: 'user' | 'assistant';
  content: string;
}

export interface VisaAssistantCardDto {
  applicationId: number;
  documentNumber: string;
  applicantName: string;
  visaType?: string | null;
  destinationCountry?: string | null;
  paymentStatus: string;
  processingStatus: string;
  governmentStatus: string;
  statusFreshness: string;
  freshnessLabel: string;
  lastVerifiedGovernmentStatusUtc?: string | null;
  lastOperatorCheckUtc?: string | null;
  assignedOperatorDisplayName?: string | null;
  governmentApplicationNumber?: string | null;
  missingDocuments: string[];
  availableVisaDocument?: string | null;
  rejectionReason?: string | null;
  operationsReachable: boolean;
  createdAtUtc: string;
}

export interface VisaAssistantClarificationOptionDto {
  applicationId: number;
  documentNumber: string;
  applicantName: string;
  processingStatus: string;
  destinationCountry?: string | null;
}

export interface VisaAssistantStatisticsDto {
  totalVisas: number;
  pendingVisas: number;
  pendingOverFiveDays: number;
  awaitingDocuments: number;
  approvedTotal: number;
  approvedTodayBahrain: number;
  rejectedTotal: number;
  rejectPendingTotal: number;
  withGovtReference: number;
  bahrainDate: string;
}

export interface VisaAssistantChatResponse {
  answerText: string;
  mode: string;
  usedAi: boolean;
  operationsReachable: boolean;
  freshnessSummary?: string | null;
  toolsExecuted: string[];
  applicationCards: VisaAssistantCardDto[];
  clarificationOptions: VisaAssistantClarificationOptionDto[];
  customerReplyDraft?: VisaCustomerReplyResponse | null;
  statistics?: VisaAssistantStatisticsDto | null;
  verificationNotices: string[];
  liveCheckResult?: LiveVisaStatusResponse | null;
}

export interface VisaAssistantChatRequest {
  message: string;
  contextApplicationId?: number | null;
  preferredLanguage?: string | null;
  conversationHistory?: VisaAssistantTurnDto[];
}

export interface StreamHandlers {
  onStatus?: (message: string) => void;
  onChunk?: (text: string) => void;
  onComplete?: (res: VisaAssistantChatResponse) => void;
}

export async function askVisaAssistant(
  payload: VisaAssistantChatRequest,
  signal?: AbortSignal
): Promise<VisaAssistantChatResponse> {
  return apiFetch<VisaAssistantChatResponse>('/api/sales/visa-assistant/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal
  });
}

export async function streamVisaAssistant(
  payload: VisaAssistantChatRequest,
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<VisaAssistantChatResponse> {
  const token = getStoredToken();
  const baseUrl = DEFAULT_BASE_URL.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(`${baseUrl}/api/sales/visa-assistant/chat/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal
  });

  if (!resp.ok || !resp.body) {
    return askVisaAssistant(payload, signal);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: VisaAssistantChatResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let separatorIdx: number;
    while ((separatorIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, separatorIdx);
      buffer = buffer.slice(separatorIdx + 2);

      let eventType = 'message';
      const dataLines: string[] = [];
      for (const line of rawEvent.split('\n')) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) continue;
      const jsonStr = dataLines.join('\n');
      try {
        const parsed = JSON.parse(jsonStr);
        if (eventType === 'status' && parsed?.message) {
          handlers.onStatus?.(parsed.message);
        } else if (eventType === 'chunk' && typeof parsed?.text === 'string') {
          handlers.onChunk?.(parsed.text);
        } else if (eventType === 'complete') {
          finalResult = parsed as VisaAssistantChatResponse;
          handlers.onComplete?.(finalResult);
        }
      } catch {
        // Ignore malformed SSE fragment cleanly
      }
    }
  }

  if (finalResult) return finalResult;
  return askVisaAssistant(payload, signal);
}
