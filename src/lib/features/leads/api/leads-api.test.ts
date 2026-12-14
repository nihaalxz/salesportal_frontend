import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getLeads,
  getLeadById,
  createLead,
  updateLead,
  archiveLead,
  followUpLead,
  addLeadActivity,
  updateLeadStage,
  convertLeadToHead,
  getReminderState,
  isLeadTerminal
} from './leads-api';

describe('Leads API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should format getLeads query parameters including CRM filters', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [], totalCount: 0 })
    } as Response);

    await getLeads({
      page: 1,
      searchTerm: 'Alice',
      status: 'Pending',
      priority: 'Hot',
      reminderFilter: 'due_or_overdue'
    });

    expect(globalFetchMock).toHaveBeenCalledOnce();
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/leads?');
    expect(calledUrl).toContain('searchTerm=Alice');
    expect(calledUrl).toContain('priority=Hot');
    expect(calledUrl).toContain('reminderFilter=due_or_overdue');
  });

  it('should format getLeadById path correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 50, name: 'John' })
    } as Response);

    const data = await getLeadById(50);
    expect(data.id).toBe(50);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/leads/50');
  });

  it('should format createLead request correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 101, name: 'Jane' })
    } as Response);

    const payload = {
      name: 'Jane Connor',
      countryCode: '+973',
      mobileNo: '33334444',
      services: ['Flights'],
      leadSource: 'WhatsApp',
      description: 'Test lead',
      reminderDate: '2026-07-20T12:00:00Z',
      priority: 'Hot'
    };

    const res = await createLead(payload);
    expect(res.id).toBe(101);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const options = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/leads');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body as string)).toEqual(payload);
  });

  it('should format updateLead request correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 50, name: 'Jane Updated' })
    } as Response);

    const payload = {
      name: 'Jane Connor Updated',
      status: 'Followed Up',
      countryCode: '+973',
      mobileNo: '33334444',
      services: ['Flights', 'Hotel Booking'],
      leadSource: 'WhatsApp',
      description: 'Follow-up info',
      reminderDate: null
    };

    const res = await updateLead(50, payload);
    expect(res.id).toBe(50);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const options = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/leads/50');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body as string)).toEqual(payload);
  });

  it('should format followUpLead, addLeadActivity, updateLeadStage, and convertLeadToHead calls correctly', async () => {
    globalFetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 50, status: 'Followed Up', followUpCount: 1 })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 50, activities: [{ id: 1, activityType: 'Call' }] })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 50, status: 'Qualified' })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 50, status: 'Converted', convertedHeadId: 12 })
      } as Response);

    await followUpLead(50, { channel: 'Call', note: 'Spoke with client', clearReminder: true });
    await addLeadActivity(50, { activityType: 'Call', outcome: 'Connected', note: 'Confirmed dates' });
    await updateLeadStage(50, { status: 'Qualified' });
    const converted = await convertLeadToHead(50, { email: 'client@example.com' });

    expect(converted.convertedHeadId).toBe(12);
    expect((globalFetchMock.mock.calls[0][0] as string)).toContain('/api/sales/leads/50/follow-up');
    expect((globalFetchMock.mock.calls[1][0] as string)).toContain('/api/sales/leads/50/activities');
    expect((globalFetchMock.mock.calls[2][0] as string)).toContain('/api/sales/leads/50/stage');
    expect((globalFetchMock.mock.calls[2][1] as RequestInit).method).toBe('PATCH');
    expect((globalFetchMock.mock.calls[3][0] as string)).toContain('/api/sales/leads/50/convert');
  });

  it('should classify terminal lead statuses and reminder states properly', () => {
    expect(isLeadTerminal('Completed')).toBe(true);
    expect(isLeadTerminal('Converted')).toBe(true);
    expect(isLeadTerminal('Lost')).toBe(true);
    expect(isLeadTerminal('Followed Up')).toBe(false);

    const past = new Date(Date.now() - 2 * 86400_000).toISOString();
    expect(getReminderState(past, 'Pending')).toBe('overdue');
    expect(getReminderState(past, 'Converted')).toBe('none');

    const today = new Date().toISOString();
    expect(getReminderState(today, 'Followed Up')).toBe('today');
  });

  it('should format archiveLead DELETE request correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      headers: new Headers(),
      json: async () => ({})
    } as Response);

    await archiveLead(50);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const options = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/leads/50');
    expect(options.method).toBe('DELETE');
  });
});
