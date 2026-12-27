import { apiFetch, DEFAULT_BASE_URL } from '$lib/api/client';
import { parseProblemDetails } from '$lib/api/problem-details';
import { getStoredToken } from '$lib/auth/session';

const EMAIL_REQUEST_TIMEOUT_MS = 45_000;

function withTimeoutSignal(callerSignal?: AbortSignal, timeoutMs = EMAIL_REQUEST_TIMEOUT_MS): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Mail server request timed out.', 'TimeoutError'));
  }, timeoutMs);

  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  };
}

export type EmailFolder = 'inbox' | 'starred' | 'sent' | 'drafts' | 'trash';

export interface CompanyMailDefaults {
  imapHost: string;
  imapPort: number;
  imapUseSsl: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUseSsl: boolean;
}

export interface ConnectedEmailAccount {
  id: number;
  provider: 'Google' | 'ImapSmtp';
  preset: 'google_oauth' | 'company_mail' | 'gmail_app' | 'custom';
  emailAddress: string;
  displayName?: string | null;
  isDefault: boolean;
}

export interface EmailAccountStatus {
  isConnected: boolean;
  provider?: 'Google' | 'ImapSmtp' | null;
  preset?: 'google_oauth' | 'company_mail' | 'gmail_app' | 'custom' | null;
  emailAddress?: string | null;
  displayName?: string | null;
  googleOAuthConfigured: boolean;
  companyMailDefaults: CompanyMailDefaults;
  activeAccountId?: number | null;
  accounts?: ConnectedEmailAccount[];
}

export interface ConnectImapAccountPayload {
  preset: 'company_mail' | 'gmail_app' | 'custom';
  emailAddress: string;
  password: string;
  displayName?: string;
  imapHost?: string;
  imapPort?: number;
  imapUseSsl?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpUseSsl?: boolean;
}

export interface EmailFoldersCount {
  inboxUnread: number;
  draftsCount: number;
}

export interface EmailMessageSummary {
  id: string;
  threadId?: string | null;
  from: string;
  fromName: string;
  to: string;
  subject: string;
  snippet: string;
  dateUtc: string;
  isRead: boolean;
  isStarred: boolean;
  hasAttachments: boolean;
  folder: string;
}

export interface EmailMessageListResponse {
  items: EmailMessageSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
}

export interface EmailAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface EmailMessageDetail {
  id: string;
  threadId?: string | null;
  from: string;
  fromName: string;
  to: string;
  cc?: string | null;
  bcc?: string | null;
  subject: string;
  htmlBody?: string | null;
  textBody?: string | null;
  dateUtc: string;
  isRead: boolean;
  isStarred: boolean;
  folder: string;
  messageIdHeader?: string | null;
  attachments: EmailAttachment[];
}

export async function getEmailAccountStatus(accountId?: number | null, signal?: AbortSignal): Promise<EmailAccountStatus> {
  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal);
  try {
    return await apiFetch<EmailAccountStatus>('/api/sales/email/account', {
      params: accountId ? { accountId } : undefined,
      signal: reqSignal
    });
  } finally {
    cleanup();
  }
}

export async function setDefaultEmailAccount(accountId: number): Promise<EmailAccountStatus> {
  const { signal, cleanup } = withTimeoutSignal();
  try {
    return await apiFetch<EmailAccountStatus>(`/api/sales/email/account/${accountId}/default`, {
      method: 'POST',
      signal
    });
  } finally {
    cleanup();
  }
}

export async function startGoogleEmailOAuth(frontendOrigin: string): Promise<{ authUrl: string }> {
  return apiFetch<{ authUrl: string }>('/api/sales/email/oauth/google/start', {
    params: { frontendOrigin }
  });
}

export async function connectImapEmailAccount(payload: ConnectImapAccountPayload): Promise<EmailAccountStatus> {
  const { signal, cleanup } = withTimeoutSignal();
  try {
    return await apiFetch<EmailAccountStatus>('/api/sales/email/account/imap', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  } finally {
    cleanup();
  }
}

export async function disconnectEmailAccount(accountId?: number | null): Promise<void> {
  await apiFetch<void>('/api/sales/email/account', {
    method: 'DELETE',
    params: accountId ? { accountId } : undefined
  });
}

export async function getEmailFolders(accountId?: number | null, signal?: AbortSignal): Promise<EmailFoldersCount> {
  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal);
  try {
    return await apiFetch<EmailFoldersCount>('/api/sales/email/folders', {
      params: accountId ? { accountId } : undefined,
      signal: reqSignal
    });
  } finally {
    cleanup();
  }
}

export async function listEmailMessages(params: {
  folder: EmailFolder;
  page?: number;
  pageSize?: number;
  q?: string;
  accountId?: number | null;
}, signal?: AbortSignal): Promise<EmailMessageListResponse> {
  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal);
  try {
    return await apiFetch<EmailMessageListResponse>('/api/sales/email/messages', {
      params: {
        folder: params.folder,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
        q: params.q?.trim() || undefined,
        accountId: params.accountId ?? undefined
      },
      signal: reqSignal
    });
  } finally {
    cleanup();
  }
}

export async function getEmailMessage(folder: string, messageId: string, markAsRead = true, accountId?: number | null, signal?: AbortSignal): Promise<EmailMessageDetail> {
  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal);
  try {
    return await apiFetch<EmailMessageDetail>(`/api/sales/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}`, {
      params: { markAsRead, accountId: accountId ?? undefined },
      signal: reqSignal
    });
  } finally {
    cleanup();
  }
}

export async function downloadEmailAttachment(folder: string, messageId: string, attachmentId: string, fileName: string, accountId?: number | null): Promise<void> {
  const token = getStoredToken();
  const base = DEFAULT_BASE_URL.endsWith('/') ? DEFAULT_BASE_URL : `${DEFAULT_BASE_URL}/`;
  const qs = accountId ? `?accountId=${encodeURIComponent(String(accountId))}` : '';
  const url = `${base}api/sales/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}${qs}`;

  const { signal, cleanup } = withTimeoutSignal();
  try {
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal
    });
    if (!res.ok) {
      let body: any = null;
      try { body = await res.json(); } catch { }
      throw parseProblemDetails(res.status, body);
    }

    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } finally {
    cleanup();
  }
}

export async function sendEmailMessage(data: {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  htmlBody?: string;
  textBody?: string;
  inReplyTo?: string | null;
  threadId?: string | null;
  draftIdToDelete?: string | null;
  attachments?: File[];
  accountId?: number | null;
}): Promise<void> {
  const form = new FormData();
  form.append('to', data.to);
  if (data.cc) form.append('cc', data.cc);
  if (data.bcc) form.append('bcc', data.bcc);
  form.append('subject', data.subject);
  if (data.htmlBody) form.append('htmlBody', data.htmlBody);
  if (data.textBody) form.append('textBody', data.textBody);
  if (data.inReplyTo) form.append('inReplyTo', data.inReplyTo);
  if (data.threadId) form.append('threadId', data.threadId);
  if (data.draftIdToDelete) form.append('draftIdToDelete', data.draftIdToDelete);
  for (const file of data.attachments ?? []) {
    form.append('attachments', file);
  }

  const { signal, cleanup } = withTimeoutSignal(undefined, 60_000);
  try {
    await apiFetch('/api/sales/email/messages/send', {
      method: 'POST',
      body: form,
      params: data.accountId ? { accountId: data.accountId } : undefined,
      signal
    });
  } finally {
    cleanup();
  }
}

export async function saveEmailDraft(data: {
  draftId?: string | null;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  attachments?: File[];
  accountId?: number | null;
}): Promise<{ draftId: string }> {
  const form = new FormData();
  if (data.draftId) form.append('draftId', data.draftId);
  if (data.to) form.append('to', data.to);
  if (data.cc) form.append('cc', data.cc);
  if (data.bcc) form.append('bcc', data.bcc);
  if (data.subject) form.append('subject', data.subject);
  if (data.htmlBody) form.append('htmlBody', data.htmlBody);
  if (data.textBody) form.append('textBody', data.textBody);
  for (const file of data.attachments ?? []) {
    form.append('attachments', file);
  }

  return apiFetch<{ draftId: string }>('/api/sales/email/drafts', {
    method: 'POST',
    body: form,
    params: data.accountId ? { accountId: data.accountId } : undefined
  });
}

export async function updateEmailFlags(folder: string, messageId: string, flags: { isRead?: boolean; isStarred?: boolean }, accountId?: number | null): Promise<void> {
  await apiFetch(`/api/sales/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/flags`, {
    method: 'PATCH',
    body: JSON.stringify(flags),
    params: accountId ? { accountId } : undefined
  });
}

export async function moveEmailToTrash(folder: string, messageId: string, accountId?: number | null): Promise<void> {
  await apiFetch(`/api/sales/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
    params: accountId ? { accountId } : undefined
  });
}

export async function deleteEmailPermanently(folder: string, messageId: string, accountId?: number | null): Promise<void> {
  await apiFetch(`/api/sales/email/messages/${encodeURIComponent(folder)}/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    params: accountId ? { accountId } : undefined
  });
}

export type AiDraftMode = 'draft' | 'reply' | 'polish' | 'shorten' | 'grammar' | 'translate_ar' | 'translate_en';

export interface AiEmailStatus {
  isAvailable: boolean;
  endpoint: string;
  configuredModel: string;
  availableModels: string[];
  error?: string | null;
}

export interface AiDraftEmailPayload {
  mode: AiDraftMode;
  prompt?: string;
  tone?: string;
  language?: string;
  currentSubject?: string;
  currentBody?: string;
  replyContext?: string;
  recipientName?: string;
  senderName?: string;
  model?: string;
}

export interface AiDraftEmailResult {
  subject: string;
  body: string;
  modelUsed: string;
}

export async function getAiEmailStatus(): Promise<AiEmailStatus> {
  return apiFetch<AiEmailStatus>('/api/sales/email/ai/status');
}

export async function generateAiEmailDraft(payload: AiDraftEmailPayload): Promise<AiDraftEmailResult> {
  return apiFetch<AiDraftEmailResult>('/api/sales/email/ai/draft', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export interface EmailSignature {
  id: number;
  userEmailAccountId?: number | null;
  accountEmailAddress?: string | null;
  name: string;
  htmlBody: string;
  textBody?: string | null;
  isDefault: boolean;
  includeOnNew: boolean;
  includeOnReply: boolean;
  updatedAt: string;
}

export interface UpsertEmailSignaturePayload {
  name: string;
  userEmailAccountId?: number | null;
  htmlBody: string;
  textBody?: string | null;
  isDefault: boolean;
  includeOnNew: boolean;
  includeOnReply: boolean;
}

export interface UploadEmailSignatureImageResponse {
  url: string;
  fileName: string;
  sizeBytes: number;
}

export async function getEmailSignatures(): Promise<EmailSignature[]> {
  return apiFetch<EmailSignature[]>('/api/sales/email/signatures');
}

export async function createEmailSignature(payload: UpsertEmailSignaturePayload): Promise<EmailSignature> {
  return apiFetch<EmailSignature>('/api/sales/email/signatures', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateEmailSignature(signatureId: number, payload: UpsertEmailSignaturePayload): Promise<EmailSignature> {
  return apiFetch<EmailSignature>(`/api/sales/email/signatures/${signatureId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function setDefaultEmailSignature(signatureId: number): Promise<EmailSignature[]> {
  return apiFetch<EmailSignature[]>(`/api/sales/email/signatures/${signatureId}/default`, {
    method: 'POST'
  });
}

export async function deleteEmailSignature(signatureId: number): Promise<void> {
  await apiFetch<void>(`/api/sales/email/signatures/${signatureId}`, {
    method: 'DELETE'
  });
}

export async function uploadEmailSignatureImage(file: File): Promise<UploadEmailSignatureImageResponse> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<UploadEmailSignatureImageResponse>('/api/sales/email/signatures/upload-image', {
    method: 'POST',
    body: form
  });
}

export function resolveSignatureAssetUrls(html: string): string {
  if (!html) return '';
  const base = DEFAULT_BASE_URL.replace(/\/+$/, '');
  return html.replace(
    /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(\/(?:uploads|email-signature-assets)\/[^"']+)\2/gi,
    (_m, prefix, quote, relPath) => `${prefix}${quote}${base}${relPath}${quote}`
  );
}

export function pickSignatureForCompose(
  signatures: EmailSignature[],
  accountId: number | null | undefined,
  isReplyOrForward: boolean
): EmailSignature | null {
  if (!signatures.length) return null;

  const sortDefaults = (list: EmailSignature[]) =>
    [...list].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.id - a.id);

  const scoped = accountId != null ? sortDefaults(signatures.filter(s => s.userEmailAccountId === accountId)) : [];
  if (scoped.length > 0) {
    const candidate = scoped[0];
    return (isReplyOrForward ? candidate.includeOnReply : candidate.includeOnNew) ? candidate : null;
  }

  const globalList = sortDefaults(signatures.filter(s => s.userEmailAccountId == null));
  if (globalList.length > 0) {
    const candidate = globalList[0];
    return (isReplyOrForward ? candidate.includeOnReply : candidate.includeOnNew) ? candidate : null;
  }

  return null;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function composeEmailWithSignature(
  messageText: string,
  signature: EmailSignature | null,
  isReplyOrForward: boolean
): { htmlBody: string; textBody: string } {
  const normalized = messageText || '';
  const toHtml = (raw: string) => escapeHtmlText(raw).replace(/\n/g, '<br/>');

  if (!signature) {
    return {
      htmlBody: `<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.55; color: #1f2937;">${toHtml(normalized)}</div>`,
      textBody: normalized
    };
  }

  const sigPlain = (signature.textBody || '').trim();
  const sigTextBlock = sigPlain ? `\n\n-- \n${sigPlain}` : '';
  const sigHtmlBlock = `<div style="margin-top: 16px;">${signature.htmlBody}</div>`;

  if (isReplyOrForward) {
    const markers = ['\n\n--- On ', '\n\n---------- Forwarded message ---------'];
    let splitIdx = -1;
    for (const marker of markers) {
      const idx = normalized.indexOf(marker);
      if (idx !== -1 && (splitIdx === -1 || idx < splitIdx)) {
        splitIdx = idx;
      }
    }

    if (splitIdx !== -1) {
      const top = normalized.slice(0, splitIdx);
      const quoted = normalized.slice(splitIdx);
      return {
        htmlBody: `<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.55; color: #1f2937;">${toHtml(top)}${sigHtmlBlock}${toHtml(quoted)}</div>`,
        textBody: `${top}${sigTextBlock}${quoted}`
      };
    }
  }

  return {
    htmlBody: `<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.55; color: #1f2937;">${toHtml(normalized)}${sigHtmlBlock}</div>`,
    textBody: `${normalized}${sigTextBlock}`
  };
}
