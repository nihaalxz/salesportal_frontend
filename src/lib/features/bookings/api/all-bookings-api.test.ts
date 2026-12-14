import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getAllBookings } from './all-bookings-api';

describe('All Bookings API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should format getAllBookings query params accurately', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [], page: 2, pageSize: 20, totalCount: 0, totalPages: 1 })
    } as Response);

    await getAllBookings({
      page: 2,
      pageSize: 20,
      serviceType: 'hotels',
      paymentStatus: 'paid',
      dealStatus: 'open',
      searchTerm: 'Hilton',
      headId: 12,
      agentId: 4
    });

    expect(globalFetchMock).toHaveBeenCalledOnce();
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/bookings/all?');
    expect(calledUrl).toContain('page=2');
    expect(calledUrl).toContain('pageSize=20');
    expect(calledUrl).toContain('serviceType=hotels');
    expect(calledUrl).toContain('paymentStatus=paid');
    expect(calledUrl).toContain('dealStatus=open');
    expect(calledUrl).toContain('searchTerm=Hilton');
    expect(calledUrl).toContain('headId=12');
    expect(calledUrl).toContain('agentId=4');
  });
});
