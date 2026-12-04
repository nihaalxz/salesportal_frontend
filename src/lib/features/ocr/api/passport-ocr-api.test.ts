import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractPassportData, getPassportOcrStatus } from './passport-ocr-api';

describe('passport-ocr-api', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls GET /api/sales/ocr/passport/status', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ isAvailable: true, endpoint: 'http://localhost:8090', rapidOcrReady: true, tesseractReady: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    const status = await getPassportOcrStatus();
    expect(status.isAvailable).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/api/sales/ocr/passport/status');
  });

  it('uploads file to POST /api/sales/ocr/passport using FormData', async () => {
    const sample = {
      prefix: 'Mr.',
      firstName: 'Rahul',
      lastName: 'Sharma',
      fullName: 'Rahul Sharma',
      passportNumber: 'Z4829103',
      dateOfBirth: '1992-05-14',
      expiryDate: '2031-08-20',
      nationalityCode: 'IND',
      nationality: 'Indian',
      issuingCountryCode: 'IND',
      gender: 'M',
      mrzLine1: '',
      mrzLine2: '',
      mrzVerified: true,
      passportCheckValid: true,
      dobCheckValid: true,
      expiryCheckValid: true,
      compositeCheckValid: true,
      confidence: 'high',
      isExpired: false,
      expiresWithinSixMonths: false,
      warnings: [],
      engineUsed: 'rapidocr-mrz(0deg)'
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(sample), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );

    const file = new File(['dummy'], 'passport.jpg', { type: 'image/jpeg' });
    const res = await extractPassportData(file);

    expect(res.passportNumber).toBe('Z4829103');
    expect(res.mrzVerified).toBe(true);
    expect(fetchSpy.mock.calls[0][1]?.method).toBe('POST');
    expect(fetchSpy.mock.calls[0][1]?.body).toBeInstanceOf(FormData);
  });
});
