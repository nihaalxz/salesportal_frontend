import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { listEmailMessages, getEmailMessage, sendEmailMessage } from './email-api';

describe('Email API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('forwards cancellation signal to listEmailMessages while request is in flight', async () => {
    const callerController = new AbortController();
    let inFlightSignal: AbortSignal | undefined;

    globalFetchMock.mockImplementationOnce(async (_url: string, init?: RequestInit) => {
      inFlightSignal = init?.signal as AbortSignal | undefined;
      expect(inFlightSignal?.aborted).toBe(false);
      callerController.abort();
      expect(inFlightSignal?.aborted).toBe(true);
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ items: [], page: 1, pageSize: 25, totalCount: 0, hasMore: false })
      } as Response;
    });

    await listEmailMessages({ folder: 'inbox', page: 1, pageSize: 25, accountId: 4 }, callerController.signal);

    expect(globalFetchMock).toHaveBeenCalledOnce();
    expect(globalFetchMock.mock.calls[0][0]).toContain('/api/sales/email/messages?folder=inbox&page=1&pageSize=25&accountId=4');
    expect(inFlightSignal).toBeInstanceOf(AbortSignal);
  });

  it('forwards cancellation signal to getEmailMessage', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: '99', subject: 'Hi', attachments: [] })
    } as Response);

    const controller = new AbortController();
    await getEmailMessage('inbox', '99', true, 7, controller.signal);

    expect(globalFetchMock.mock.calls[0][0]).toContain('/api/sales/email/messages/inbox/99?markAsRead=true&accountId=7');
    const init = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('propagates SMTP error details from sendEmailMessage', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      headers: new Headers({ 'content-type': 'application/problem+json' }),
      json: async () => ({ status: 502, title: 'Send Email Failed', detail: 'SMTP error: 421 Try again later' })
    } as Response);

    await expect(
      sendEmailMessage({
        to: 'client@example.com',
        subject: 'Update',
        textBody: 'Hello',
        accountId: 4
      })
    ).rejects.toMatchObject({ detail: 'SMTP error: 421 Try again later' });
  });
});
