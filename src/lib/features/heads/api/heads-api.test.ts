import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getHeads, getHeadsSummary, getHeadById, getHeadLedger, createHead, lookupCombinedHeadOptions } from './heads-api';

describe('Heads API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should format getHeads query arguments correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [], totalCount: 0 })
    } as Response);

    await getHeads({ page: 2, searchTerm: 'john', sortBy: 'wallet' });

    expect(globalFetchMock).toHaveBeenCalledOnce();
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/heads?page=2&searchTerm=john&sortBy=wallet');
  });

  it('should resolve getHeadById path parameter', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 45 })
    } as Response);

    const data = await getHeadById(45);
    expect(data.id).toBe(45);
    
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/heads/45');
  });

  it('should format getHeadLedger path and query params', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [] })
    } as Response);

    await getHeadLedger(12, { page: 3, pageSize: 50 });

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/heads/12/ledger?page=3&pageSize=50');
  });

  it('should format createHead POST request correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 99, firstName: 'John' })
    } as Response);

    const payload = {
      firstName: 'John',
      lastName: 'Doe',
      type: 'customer',
      mobileNo: '12345678',
      email: 'john@example.com',
      nationality: 'Bahraini',
      address: 'Manama'
    };

    const res = await createHead(payload);
    expect(res.id).toBe(99);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const options = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/heads');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body as string)).toEqual(payload);
  });

  it('should call getHeadsSummary with active filter params', async () => {
    const mockSummary = {
      totalCount: 12,
      customerCount: 9,
      agentCount: 3,
      totalWallet: -150,
      totalPositiveWallet: 100,
      totalNegativeWallet: -250
    };
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockSummary
    } as Response);

    const res = await getHeadsSummary({ type: 'customer', searchTerm: 'ali', countryCode: '+973' });
    expect(res).toEqual(mockSummary);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/heads/summary?type=customer&searchTerm=ali&countryCode=%2B973');
  });

  it('should fallback to getHeads aggregation if summary endpoint returns 404', async () => {
    globalFetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 404, title: 'Not Found' })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          totalCount: 3,
          items: [
            { id: 1, type: 'customer', wallet: -120 },
            { id: 2, type: 'customer', wallet: 50 },
            { id: 3, type: 'agent', wallet: -30 }
          ]
        })
      } as Response);

    const res = await getHeadsSummary({ type: 'customer' });
    expect(res).toEqual({
      totalCount: 3,
      customerCount: 2,
      agentCount: 1,
      totalWallet: -100,
      totalPositiveWallet: 50,
      totalNegativeWallet: -150
    });
  });

  it('should forward search query and limit in lookupCombinedHeadOptions', async () => {
    globalFetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => [{ id: 10500, firstName: 'Nihaal', lastName: 'M', mobileNo: '74125893', wallet: 0 }]
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => [{ id: 77, firstName: 'Global', lastName: 'Travels', mobileNo: '33112233', wallet: 10 }]
      } as Response);

    const items = await lookupCombinedHeadOptions(undefined, 'nihaal', 100);

    expect(globalFetchMock).toHaveBeenCalledTimes(2);
    expect(globalFetchMock.mock.calls[0][0]).toContain('/api/sales/heads/lookup?search=nihaal&limit=100&type=customer');
    expect(globalFetchMock.mock.calls[1][0]).toContain('/api/sales/heads/lookup?search=nihaal&limit=100&type=agent');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: 10500, type: 'customer' });
    expect(items[1]).toMatchObject({ id: -77, type: 'agent' });
  });
});
