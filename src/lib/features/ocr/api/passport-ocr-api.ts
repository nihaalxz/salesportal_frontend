import { apiFetch } from '$lib/api/client';
import { compressUploadImage } from '$lib/utils/file-compression';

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

export function compressPassportImage(
  file: File,
  maxDimension = 1800,
  quality = 0.86
): Promise<File> {
  return compressUploadImage(file, {
    maxDimension,
    quality,
    minSizeBytes: 350 * 1024
  });
}

export function isTransientOcrError(err: any): boolean {
  const status = Number(err?.status || 0);
  if (status === 503 || status === 502 || status === 504 || status === 429) return true;
  const text = `${err?.detail || ''} ${err?.message || ''}`.toLowerCase();
  return (
    text.includes('503') ||
    text.includes('high demand') ||
    text.includes('overloaded') ||
    text.includes('temporarily busy') ||
    text.includes('rate limit')
  );
}

export function formatFriendlyOcrError(err: any): string {
  if (isTransientOcrError(err)) {
    return 'Scanner is busy right now. Tap Retry or enter the fields manually.';
  }
  return err?.detail || err?.message || 'Unable to read passport file.';
}

export async function extractPassportData(file: File): Promise<PassportOcrResult> {
  const preparedFile = await compressPassportImage(file);
  const form = new FormData();
  form.append('file', preparedFile);
  return apiFetch<PassportOcrResult>('/api/sales/ocr/passport', {
    method: 'POST',
    body: form
  });
}
