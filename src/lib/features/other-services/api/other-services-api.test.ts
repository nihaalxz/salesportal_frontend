import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  getOtherServices, 
  getOtherServiceById, 
  createOtherService, 
  uploadOtherServiceDocuments,
  deleteOtherServiceDocument,
  validateDocumentFile,
  formatFileSize,
  lookupHeads 
} from './other-services-api';

describe('Other Services API Module', () => {
  const globalFetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', globalFetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should format getOtherServices queries correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ items: [], totalCount: 0 })
    } as Response);

    await getOtherServices({ page: 2, paymentStatus: 'pending', processingStatus: 'confirmed' });

    expect(globalFetchMock).toHaveBeenCalledOnce();
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/bookings/other?page=2&paymentStatus=pending&processingStatus=confirmed');
  });

  it('should resolve getOtherServiceById path correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 99 })
    } as Response);

    const data = await getOtherServiceById(99);
    expect(data.id).toBe(99);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/bookings/other/99');
  });

  it('should post createOtherService request and forward idempotency header', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ id: 1234 })
    } as Response);

    const requestBody = {
      clientType: 'customer',
      headId: 1,
      name: 'John Doe',
      isInhouse: true,
      amount: 150,
      serviceName: 'Insurance',
      paymentMethod: 'cash',
      status: 'pending'
    };

    const key = 'test-idempotency-key';
    const response = await createOtherService(requestBody, key);
    expect(response.id).toBe(1234);

    const fetchOptions = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(fetchOptions.method).toBe('POST');
    const headers = fetchOptions.headers as Headers;
    expect(headers.get('Idempotency-Key')).toBe(key);
    expect(fetchOptions.body).toBe(JSON.stringify(requestBody));
  });

  it('should format lookupHeads parameters correctly', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ([])
    } as Response);

    await lookupHeads('jane', 15);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('/api/sales/heads/lookup?search=jane&limit=15');
  });

  it('should upload multiple documents using FormData with files and documentTypes', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ([
        { id: 1, documentType: 'Dummy Ticket', fileName: 'ticket.pdf', documentPath: '/uploads/other_service_documents/a.pdf', fileSizeBytes: 1200 },
        { id: 2, documentType: 'NOC', fileName: 'noc.png', documentPath: '/uploads/other_service_documents/b.png', fileSizeBytes: 800 }
      ])
    } as Response);

    const f1 = new File(['%PDF-1.4'], 'ticket.pdf', { type: 'application/pdf' });
    const f2 = new File(['pngdata'], 'noc.png', { type: 'image/png' });

    const res = await uploadOtherServiceDocuments(55, [
      { file: f1, documentType: 'Dummy Ticket' },
      { file: f2, documentType: 'NOC' }
    ]);

    expect(res).toHaveLength(2);
    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const fetchOptions = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/bookings/other/55/documents');
    expect(fetchOptions.method).toBe('POST');
    expect(fetchOptions.body).toBeInstanceOf(FormData);
    const fd = fetchOptions.body as FormData;
    expect(fd.getAll('files')).toHaveLength(2);
    expect(fd.getAll('documentTypes')).toEqual(['Dummy Ticket', 'NOC']);
  });

  it('should send DELETE request for deleting an attached document', async () => {
    globalFetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      headers: new Headers()
    } as Response);

    await deleteOtherServiceDocument(55, 77);

    const calledUrl = globalFetchMock.mock.calls[0][0] as string;
    const fetchOptions = globalFetchMock.mock.calls[0][1] as RequestInit;
    expect(calledUrl).toContain('/api/sales/bookings/other/55/documents/77');
    expect(fetchOptions.method).toBe('DELETE');
  });

  it('should validate allowed extensions, empty files, and format file sizes', () => {
    const valid = new File(['abc'], 'insurance.pdf', { type: 'application/pdf' });
    const badExt = new File(['abc'], 'script.exe', { type: 'application/octet-stream' });
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });

    expect(validateDocumentFile(valid)).toBeNull();
    expect(validateDocumentFile(badExt)).toContain('unsupported format');
    expect(validateDocumentFile(empty)).toContain('empty');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
  });
});
