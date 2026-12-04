import { apiFetch } from '$lib/api/client';

export interface PassportOcrStatus {
  isAvailable: boolean;
  endpoint: string;
  rapidOcrReady: boolean;
  tesseractReady: boolean;
  error?: string | null;
}

export interface PassportOcrResult {
  prefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  passportNumber: string;
  dateOfBirth: string;
  expiryDate: string;
  nationalityCode: string;
  nationality: string;
  issuingCountryCode: string;
  gender: string;
  mrzLine1: string;
  mrzLine2: string;
  mrzVerified: boolean;
  passportCheckValid: boolean;
  dobCheckValid: boolean;
  expiryCheckValid: boolean;
  compositeCheckValid: boolean;
  confidence: 'high' | 'medium' | 'low' | string;
  isExpired: boolean;
  expiresWithinSixMonths: boolean;
  warnings: string[];
  engineUsed: string;
}

export async function getPassportOcrStatus(): Promise<PassportOcrStatus> {
  return apiFetch<PassportOcrStatus>('/api/sales/ocr/passport/status');
}

export async function extractPassportData(file: File): Promise<PassportOcrResult> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<PassportOcrResult>('/api/sales/ocr/passport', {
    method: 'POST',
    body: form
  });
}
