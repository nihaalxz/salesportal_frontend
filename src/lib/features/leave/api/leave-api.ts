import { apiFetch, DEFAULT_BASE_URL } from '$lib/api/client';
import { getStoredToken } from '$lib/auth/session';

export interface LeaveProofDto {
  id: number;
  leaveRequestId: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface StaffLeaveRequest {
  id: number;
  portalType: string;
  portalUserId: number;
  salaryProfileId?: number | null;
  staffName: string;
  staffEmail: string;
  employeeCode: string;
  leaveType: 'medical' | 'non_medical' | string;
  durationType: 'half_day' | 'full_day' | 'custom' | string;
  halfDaySession?: string | null;
  startDate: string;
  endDate: string;
  totalDays: number;
  description: string;
  status: string;
  deductFromWallet: boolean;
  walletAdjustmentType?: string | null;
  walletImpactAmount: number;
  walletTransactionId?: number | null;
  reviewRemarks?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  proofs: LeaveProofDto[];
}

export async function fetchMyLeaveRequests(): Promise<StaffLeaveRequest[]> {
  return (await apiFetch<StaffLeaveRequest[]>('/api/sales/leave-requests')) || [];
}

export async function fetchLeaveRequestById(id: number | string): Promise<StaffLeaveRequest | null> {
  const numericId = Number(id);
  if (!Number.isFinite(numericId)) return null;
  const list = await fetchMyLeaveRequests();
  return list.find((item) => item.id === numericId) ?? null;
}

export async function submitLeaveRequest(formData: FormData): Promise<StaffLeaveRequest> {
  return await apiFetch<StaffLeaveRequest>('/api/sales/leave-requests', {
    method: 'POST',
    body: formData
  });
}

export async function cancelMyLeaveRequest(id: number): Promise<StaffLeaveRequest> {
  return await apiFetch<StaffLeaveRequest>(`/api/sales/leave-requests/${id}/cancel`, {
    method: 'PUT'
  });
}

export async function openLeaveProof(leaveId: number, proofId: number): Promise<void> {
  const base = DEFAULT_BASE_URL.replace(/\/+$/, '');
  const token = getStoredToken();
  const res = await fetch(`${base}/api/sales/leave-requests/${leaveId}/proofs/${proofId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) throw new Error(`Failed to open proof (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
