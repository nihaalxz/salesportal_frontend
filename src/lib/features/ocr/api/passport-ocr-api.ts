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

export async function compressPassportImage(
  file: File,
  maxDimension = 1800,
  quality = 0.86
): Promise<File> {
  const mime = (file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isCompressibleImage =
    !isPdf &&
    (mime.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name));

  // Keep PDFs, tiny files (<= 350 KB), and SSR/test runtimes untouched
  if (!isCompressibleImage || file.size <= 350 * 1024 || typeof document === 'undefined') {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return file;

      const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
      );
      if (!blob || blob.size >= file.size) {
        return file;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'passport';
      return new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: file.lastModified
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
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
