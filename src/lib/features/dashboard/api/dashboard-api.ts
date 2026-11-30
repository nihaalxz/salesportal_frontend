import { apiFetch } from '$lib/api/client';
import type { components } from '$lib/api/generated/api-types';

export type DashboardSummary = components['schemas']['DashboardSummaryResponse'];

export interface DashboardTrendPoint {
  label: string;
  date: string;
  totalValue: number;
  bookingCount: number;
}

export interface DashboardTrend {
  points: DashboardTrendPoint[];
}

/**
 * Fetches the dashboard summary metrics.
 */
export async function getDashboardSummary(signal?: AbortSignal): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>('/api/sales/dashboard/summary', { signal });
}

/**
 * Fetches the 7-day rolling daily sales trend.
 */
export async function getDashboardTrend(signal?: AbortSignal): Promise<DashboardTrend> {
  return apiFetch<DashboardTrend>('/api/sales/dashboard/trend', { signal });
}

export interface ProfileTargetMetrics {
  monthlyVolume: number;
  monthlyProfit: number;
  allTimeVolume: number;
  allTimeProfit: number;
  monthlyTarget?: number;
  profitTarget?: number;
}

export interface SalesmanSalaryProfileSummary {
  salaryProfileId: number;
  portalType: string;
  portalUserId: number;
  employeeName: string;
  employeeEmail: string;
  employeeCode: string;
  basicSalary: number;
  defaultMonthlyIncentive: number;
  currency: string;
  wallet: number;
  walletStatus: 'Owed' | 'Advance' | 'Settled' | string;
  effectiveFrom: string;
  status: string;
  lastAccruedMonth?: number | null;
  lastAccruedYear?: number | null;
  lastTransactionAt?: string | null;
  designation?: string | null;
}

export interface SalesmanSalaryWalletTransaction {
  id: number;
  salaryProfileId: number;
  transactionType: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  payrollMonth?: number | null;
  payrollYear?: number | null;
  salaryPaymentId?: number | null;
  financialTransactionId?: number | null;
  description: string;
  remarks?: string | null;
  createdBy: number;
  createdAt: string;
}

export interface SalesmanSalaryWalletResponse {
  hasProfile: boolean;
  profile: SalesmanSalaryProfileSummary | null;
  transactions: SalesmanSalaryWalletTransaction[];
}

export interface SalaryWalletFilterParams {
  month?: number | null;
  year?: number | null;
  type?: string;
}

/**
 * Fetches dedicated monthly volume and profit target metrics for profile.
 */
export async function getProfileTargetMetrics(signal?: AbortSignal): Promise<ProfileTargetMetrics> {
  return apiFetch<ProfileTargetMetrics>('/api/sales/dashboard/profile/target-metrics', { signal });
}

/**
 * Fetches the authenticated salesman's salary wallet balance and statement transactions.
 */
export async function getProfileSalaryWallet(
  params?: SalaryWalletFilterParams,
  signal?: AbortSignal
): Promise<SalesmanSalaryWalletResponse> {
  const search = new URLSearchParams();
  if (params?.month) search.set('month', String(params.month));
  if (params?.year) search.set('year', String(params.year));
  if (params?.type) search.set('type', params.type);
  const qs = search.toString();
  const url = qs
    ? `/api/sales/dashboard/profile/salary-wallet?${qs}`
    : '/api/sales/dashboard/profile/salary-wallet';
  return apiFetch<SalesmanSalaryWalletResponse>(url, { signal });
}
