import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getItineraries,
  getItineraryById,
  createItinerary,
  updateItineraryStatus,
  duplicateItinerary,
  deleteItinerary,
  formatWhatsAppItinerary,
  uploadItineraryImage,
  resolveItineraryImageUrl
} from './itinerary-api';

describe('Itineraries API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('passes list filter params including isTemplate and status', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [], totalCount: 0, page: 1, pageSize: 12, totalPages: 0 })
    } as Response);

    await getItineraries({
      page: 1,
      pageSize: 12,
      searchTerm: 'Georgia',
      status: 'Shared',
      isTemplate: false,
      headId: 42
    });

    expect(globalFetchMock).toHaveBeenCalledOnce();
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/itineraries?');
    expect(calledUrl).toContain('searchTerm=Georgia');
    expect(calledUrl).toContain('status=Shared');
    expect(calledUrl).toContain('isTemplate=false');
    expect(calledUrl).toContain('headId=42');
  });

  it('calls detail, create, duplicate, status, and delete endpoints accurately', async () => {
    globalFetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 7, documentNumber: 'TXSITN100007', days: [] })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 8, documentNumber: 'TXSITN100008', days: [] })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 9, documentNumber: 'TXSITN100009', isTemplate: true })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ id: 8, status: 'Accepted' })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
        headers: new Headers(),
        text: async () => ''
      } as Response);

    const detail = await getItineraryById(7);
    expect(detail.documentNumber).toBe('TXSITN100007');

    const created = await createItinerary({
      clientType: 'prospect',
      clientName: 'Tariq Ali',
      title: 'Georgia Escape',
      durationDays: 4,
      nights: 3,
      adultsCount: 2,
      childrenCount: 0,
      showPricesInPdf: true,
      isTemplate: false,
      days: []
    });
    expect(created.id).toBe(8);

    const dup = await duplicateItinerary(8, { asTemplate: true, templateName: 'Georgia Std' });
    expect(dup.isTemplate).toBe(true);

    const updated = await updateItineraryStatus(8, 'Accepted');
    expect(updated.status).toBe('Accepted');

    await deleteItinerary(8);
    expect(globalFetchMock.mock.calls[4][1]).toMatchObject({ method: 'DELETE' });
  });

  it('formats readable WhatsApp itinerary text respecting showPricesInPdf', () => {
    const withPrice = formatWhatsAppItinerary({
      title: '5D Georgia Alpine',
      destinations: 'Georgia, Tbilisi',
      durationDays: 5,
      nights: 4,
      startDate: '2027-02-10',
      endDate: '2027-02-14',
      showPricesInPdf: true,
      pricePerPerson: 245,
      totalEstimatedPrice: 490,
      currency: 'BHD',
      inclusionsText: 'Breakfast\nAirport Transfers',
      exclusionsText: 'Visa fees',
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Tbilisi',
          city: 'Tbilisi',
          accommodationName: 'Rooms Hotel',
          mealPlan: 'BB',
          activities: [{ timeSlot: '14:00', title: 'Hotel Check-In', location: 'Vera' }]
        }
      ]
    });

    expect(withPrice).toContain('*5D Georgia Alpine*');
    expect(withPrice).toContain('*Day 1: Arrival in Tbilisi* (Tbilisi)');
    expect(withPrice).toContain('BHD 490.000');
    expect(withPrice).toContain('✅ Breakfast');
    expect(withPrice).toContain('❌ Visa fees');

    const hiddenPrice = formatWhatsAppItinerary({
      title: 'No Price Brief',
      durationDays: 2,
      nights: 1,
      showPricesInPdf: false,
      totalEstimatedPrice: 300,
      days: []
    });
    expect(hiddenPrice).not.toContain('300.000');
  });

  it('uploads itinerary images via FormData and resolves relative image URLs', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ url: '/uploads/itinerary_images/banner.jpg', fileName: 'banner.jpg' })
    } as Response);

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'banner.jpg', { type: 'image/jpeg' });
    const uploaded = await uploadItineraryImage(file);
    expect(uploaded.url).toBe('/uploads/itinerary_images/banner.jpg');
    expect(globalFetchMock.mock.calls[0][1]?.body).toBeInstanceOf(FormData);

    expect(resolveItineraryImageUrl('/uploads/itinerary_images/banner.jpg')).toMatch(/\/uploads\/itinerary_images\/banner\.jpg$/);
    expect(resolveItineraryImageUrl('https://cdn.example.com/photo.jpg')).toBe('https://cdn.example.com/photo.jpg');
    expect(resolveItineraryImageUrl('')).toBe('');
  });
});
