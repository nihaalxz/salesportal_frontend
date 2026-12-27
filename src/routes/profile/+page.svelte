<script lang="ts">
  import {
    formatDate,
    formatDateTime,
    parseDate
  } from '$lib/formatters/date';
  import { formatMoney } from '$lib/formatters/money';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import { authState } from '$lib/auth/session';
  import { apiFetch, getAvatarUrl } from '$lib/api/client';
  import { lookupHeads } from '$lib/features/heads/api/heads-api';
  import {
    getProfileTargetMetrics,
    getProfileSalaryWallet,
    type SalesmanSalaryWalletResponse
  } from '$lib/features/dashboard/api/dashboard-api';
  import { 
    fetchSalesmanApplicationProfitList,
    type ApplicationProfitItem 
  } from '$lib/features/profit/api/profit-api';
  import { Card, CardHeader, CardTitle, CardContent } from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import * as Alert from '$lib/components/ui/alert';
  import { 
    User, 
    Mail, 
    Briefcase, 
    Lock, 
    CheckCircle, 
    TrendingUp, 
    Loader2,
    Camera,
    Calendar,
    Filter,
    Search,
    ExternalLink,
    FileText,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    CheckCircle2,
    Clock,
    RefreshCw,
    Target,
    Wallet,
    ArrowDownLeft,
    ArrowUpRight,
    Info,
    Users,
    X
  } from 'lucide-svelte';

  // Profile image upload state
  let profilePic = $state<string | null>(null);
  let originalPic = $state<string | null>(null);
  let savingPic = $state(false);
  let avatarSuccessMsg = $state('');
  let avatarErrorMsg = $state('');

  // Local state for password change
  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');
  let changingPassword = $state(false);
  let passwordSuccessMsg = $state('');
  let passwordErrorMsg = $state('');

  // Targets state
  let volumeTarget = $state(0);
  let profitTarget = $state(0);

  // Applications & Breakdown state
  let allApplications = $state<ApplicationProfitItem[]>([]);
  let isLoadingApplications = $state(true);
  let isRefreshing = $state(false);

  // Filter state
  type DatePreset = 'today' | 'this_month' | 'last_month' | 'last_3_months';
  let datePreset = $state<DatePreset>('this_month');
  let selectedServiceFilter = $state<string>('All');
  let selectedHeadOptionId = $state<number>(0);
  let headOptions = $state<any[]>([]);
  let loadingHeads = $state(false);
  let searchInput = $state('');
  let searchTerm = $state('');
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let currentPage = $state(1);
  const itemsPerPage = 10;

  function handleProfitSearchInput(e: Event & { currentTarget: HTMLInputElement }) {
    searchInput = e.currentTarget.value;
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      searchTerm = searchInput;
    }, 150);
  }

  $effect(() => {
    return () => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    };
  });

  // Salary Wallet & Statement state
  let salaryWallet = $state<SalesmanSalaryWalletResponse | null>(null);
  let isLoadingSalary = $state(false);
  let salaryError = $state('');
  let salaryFilterMonth = $state('');
  let salaryFilterYear = $state('');
  let salaryFilterType = $state('');
  let salarySearch = $state('');

  async function loadSalaryWallet() {
    isLoadingSalary = true;
    salaryError = '';
    try {
      salaryWallet = await getProfileSalaryWallet({
        month: salaryFilterMonth ? Number(salaryFilterMonth) : null,
        year: salaryFilterYear ? Number(salaryFilterYear) : null,
        type: salaryFilterType || undefined
      });
    } catch (err: any) {
      salaryError = err?.detail || err?.message || 'Unable to load salary wallet right now.';
    } finally {
      isLoadingSalary = false;
    }
  }

  async function loadData() {
    isLoadingApplications = true;

    const targetMetricsPromise = getProfileTargetMetrics()
      .then((targetMetrics) => {
        if (targetMetrics?.monthlyTarget !== undefined) {
          volumeTarget = targetMetrics.monthlyTarget;
        }
        if (targetMetrics?.profitTarget !== undefined) {
          profitTarget = targetMetrics.profitTarget;
        }
      })
      .catch(() => {
        // Non-fatal if target quotas unavailable
      });

    const salaryPromise = loadSalaryWallet();

    loadingHeads = true;
    const headsPromise = Promise.all([
      lookupHeads('', 1000, 'customer').catch(() => []),
      lookupHeads('', 1000, 'agent').catch(() => [])
    ])
      .then(([customers, agents]) => {
        const customerItems = (customers || []).map((c: any) => ({
          ...c,
          firstName: c.firstName || '',
          lastName: c.lastName || '',
          type: 'customer'
        }));
        const agentItems = (agents || []).map((a: any) => ({
          ...a,
          id: a.id > 0 ? -a.id : a.id,
          firstName: a.firstName || a.companyName || 'Agent',
          lastName: [a.lastName, 'Agent'].filter(Boolean).join(' · '),
          type: 'agent'
        }));
        headOptions = [...customerItems, ...agentItems];
      })
      .finally(() => {
        loadingHeads = false;
      });

    try {
      allApplications = await fetchSalesmanApplicationProfitList();
    } catch {
      allApplications = [];
    } finally {
      await Promise.all([targetMetricsPromise, salaryPromise, headsPromise]);
      isLoadingApplications = false;
      isRefreshing = false;
    }
  }

  onMount(() => {
    loadData();
  });

  async function refreshData() {
    isRefreshing = true;
    await loadData();
  }

  function getUtcDateString(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  function formatUtcYmd(year: number, monthIndexZeroBased: number, day: number): string {
    return new Date(Date.UTC(year, monthIndexZeroBased, day)).toISOString().slice(0, 10);
  }

  function getUtcThisMonthRange(): { startDate: string; endDate: string } {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    return {
      startDate: formatUtcYmd(year, month, 1),
      endDate: formatUtcYmd(year, month + 1, 0)
    };
  }

  function isUtcDateInRange(rawDate: string | null | undefined, startDateStr: string, endDateStr: string): boolean {
    const parsed = parseDate(rawDate);
    if (!parsed) return false;
    const itemDateStr = getUtcDateString(parsed);
    if (startDateStr && itemDateStr < startDateStr) return false;
    if (endDateStr && itemDateStr > endDateStr) return false;
    return true;
  }

  const currentMonthQuotaMetrics = $derived.by(() => {
    const { startDate, endDate } = getUtcThisMonthRange();
    let volume = 0;
    let finalizedProfit = 0;

    for (const item of allApplications) {
      if (isUtcDateInRange(item.createdAt, startDate, endDate)) {
        volume += item.payableAmount;
      }
      if (item.isSettled && isUtcDateInRange(item.finalizedAt || item.createdAt, startDate, endDate)) {
        finalizedProfit += item.profitAmount;
      }
    }

    return { volume, finalizedProfit };
  });

  const currentVolume = $derived(currentMonthQuotaMetrics.volume);
  const currentProfit = $derived(currentMonthQuotaMetrics.finalizedProfit);

  const volumePercent = $derived(
    volumeTarget > 0 ? Math.min(100, Math.max(0, (currentVolume / volumeTarget) * 100)) : 0
  );
  const profitPercent = $derived(
    profitTarget > 0 ? Math.min(100, Math.max(0, (currentProfit / profitTarget) * 100)) : 0
  );

  // Derived user details from auth state
  const userName = $derived($authState.user?.name ?? 'John Salesman');
  const userEmail = $derived($authState.user?.email ?? 'john.sales@texastravelsbh.com');
  const userRole = $derived($authState.user?.role ?? 'Salesman');

  // Derive initials
  const userInitials = $derived(
    userName
      .split(' ')
      .map(w => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'JS'
  );

  // Tab navigation state ('account' | 'targets' | 'salary')
  let activeTab = $derived<'account' | 'targets' | 'salary'>(
    (() => {
      const tab = $page.url.searchParams.get('tab');
      if (tab === 'targets' || tab === 'profit') return 'targets';
      if (tab === 'salary') return 'salary';
      return 'account';
    })()
  );

  function handleTabChange(tab: 'account' | 'targets' | 'salary') {
    const params = new URLSearchParams($page.url.searchParams);
    params.set('tab', tab);
    goto(`?${params.toString()}`, { replaceState: true, keepFocus: true });
  }

  const SALARY_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatSalaryPeriod(month?: number | null, year?: number | null): string {
    if (!month || !year) return '—';
    const label = SALARY_MONTH_NAMES[month - 1] ?? String(month);
    return `${label} ${year}`;
  }

  function mirrorAccountsAmount(amount: number): number {
    return amount === 0 ? 0 : -amount;
  }

  function formatMirroredWalletMoney(rawAccountsAmount: number, currency = 'BHD'): string {
    return formatMoney(mirrorAccountsAmount(rawAccountsAmount), currency);
  }

  function getWalletDisplayMeta(wallet: number, walletStatus: string) {
    if (wallet < 0 || walletStatus === 'Owed') {
      return {
        label: 'Salary Due to You',
        shortLabel: 'Due to You',
        description: 'Unpaid accrued salary / incentive owed by the company',
        badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        amountClass: 'text-emerald-600 dark:text-emerald-400'
      };
    }
    if (wallet > 0 || walletStatus === 'Advance') {
      return {
        label: 'Advance Balance',
        shortLabel: 'Advance Held',
        description: 'Paid ahead / advance balance recoverable from future payroll',
        badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        amountClass: 'text-amber-600 dark:text-amber-400'
      };
    }
    return {
      label: 'Settled',
      shortLabel: 'Settled',
      description: 'All accrued salaries and advances are settled to zero',
      badgeClass: 'bg-muted text-muted-foreground border-border',
      amountClass: 'text-foreground'
    };
  }

  function getSalaryTxMeta(txType: string) {
    switch (txType) {
      case 'MonthlyAccrual':
        return {
          label: 'Monthly Accrual',
          badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
          isCreditToStaff: true
        };
      case 'ExtraIncentiveAccrual':
        return {
          label: 'Extra Incentive Accrual',
          badgeClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20',
          isCreditToStaff: true
        };
      case 'SalaryPayout':
        return {
          label: 'Salary Payout',
          badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
          isCreditToStaff: false
        };
      case 'ExtraIncentivePayout':
        return {
          label: 'Extra Incentive Payout',
          badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
          isCreditToStaff: false
        };
      case 'Advance':
        return {
          label: 'Salary Advance',
          badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
          isCreditToStaff: false
        };
      case 'Deduction':
        return {
          label: 'Deduction',
          badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
          isCreditToStaff: false
        };
      case 'OpeningBalance':
        return {
          label: 'Opening Balance',
          badgeClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
          isCreditToStaff: false
        };
      default:
        return {
          label: txType || 'Adjustment',
          badgeClass: 'bg-muted text-muted-foreground border-border',
          isCreditToStaff: false
        };
    }
  }

  const availableSalaryYears = $derived.by(() => {
    const currentYear = new Date().getFullYear();
    const years = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
    for (const tx of salaryWallet?.transactions ?? []) {
      if (tx.payrollYear) years.add(tx.payrollYear);
      const createdYear = new Date(tx.createdAt).getFullYear();
      if (!isNaN(createdYear)) years.add(createdYear);
    }
    return Array.from(years).sort((a, b) => b - a);
  });

  const filteredSalaryTransactions = $derived.by(() => {
    const txs = salaryWallet?.transactions ?? [];
    const q = salarySearch.trim().toLowerCase();
    if (!q) return txs;
    return txs.filter(tx => {
      const typeLabel = getSalaryTxMeta(tx.transactionType).label.toLowerCase();
      return (
        tx.description?.toLowerCase().includes(q) ||
        tx.remarks?.toLowerCase().includes(q) ||
        tx.transactionType?.toLowerCase().includes(q) ||
        typeLabel.includes(q) ||
        String(tx.id).includes(q)
      );
    });
  });

  function clearSalaryFilters() {
    salaryFilterMonth = '';
    salaryFilterYear = '';
    salaryFilterType = '';
    salarySearch = '';
    loadSalaryWallet();
  }

  // Initialize profile pic when authState is hydrated
  $effect(() => {
    if ($authState.user && profilePic === null && originalPic === null) {
      const resolved = getAvatarUrl($authState.user.avatar);
      profilePic = resolved;
      originalPic = resolved;
    }
  });

  const hasUnsavedPic = $derived(profilePic !== originalPic);

  function handleFileChange(e: Event) {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files[0]) {
      const file = target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        profilePic = event.target?.result as string;
        avatarSuccessMsg = '';
        avatarErrorMsg = '';
      };
      reader.readAsDataURL(file);
    }
  }

  function cancelProfilePicChange() {
    profilePic = originalPic;
    avatarSuccessMsg = '';
    avatarErrorMsg = '';
  }

  async function saveProfilePic() {
    if (!profilePic) return;
    savingPic = true;
    avatarSuccessMsg = '';
    avatarErrorMsg = '';

    try {
      const res = await apiFetch<{ avatar: string }>('/api/auth/me/avatar', {
        method: 'POST',
        body: JSON.stringify({ avatarData: profilePic })
      });

      const resolved = getAvatarUrl(res.avatar);
      originalPic = resolved;
      profilePic = resolved;

      authState.update(state => {
        if (state.user) {
          state.user.avatar = res.avatar;
        }
        return state;
      });

      avatarSuccessMsg = 'Profile picture successfully updated!';
    } catch (err: any) {
      avatarErrorMsg = err?.detail || err?.message || 'Failed to update profile picture.';
      profilePic = originalPic;
    } finally {
      savingPic = false;
    }
  }

  async function handlePasswordUpdate(e: SubmitEvent) {
    e.preventDefault();
    passwordSuccessMsg = '';
    passwordErrorMsg = '';

    if (!currentPassword) {
      passwordErrorMsg = 'Please enter your current password.';
      return;
    }
    if (newPassword.length < 6) {
      passwordErrorMsg = 'New password must be at least 6 characters.';
      return;
    }
    if (newPassword !== confirmPassword) {
      passwordErrorMsg = 'New passwords do not match.';
      return;
    }

    changingPassword = true;
    
    try {
      await apiFetch('/api/auth/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });

      passwordSuccessMsg = 'Password successfully updated!';
      currentPassword = '';
      newPassword = '';
      confirmPassword = '';
    } catch (err: any) {
      passwordErrorMsg = err?.detail || err?.message || 'Failed to update password. Please check your current password.';
    } finally {
      changingPassword = false;
    }
  }

  // ─── Filter & Aggregations Logic (UTC calendar boundaries aligned with Dashboard & Backend SQL) ─
  const dateRange = $derived.by(() => {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const thisMonth = getUtcThisMonthRange();

    if (datePreset === 'today') {
      const todayStr = getUtcDateString(now);
      return { startDateStr: todayStr, endDateStr: todayStr, label: 'Today' };
    }
    if (datePreset === 'this_month') {
      return { startDateStr: thisMonth.startDate, endDateStr: thisMonth.endDate, label: 'This Month' };
    }
    if (datePreset === 'last_month') {
      return {
        startDateStr: formatUtcYmd(year, month - 1, 1),
        endDateStr: formatUtcYmd(year, month, 0),
        label: 'Last Month'
      };
    }
    if (datePreset === 'last_3_months') {
      return {
        startDateStr: formatUtcYmd(year, month - 2, 1),
        endDateStr: thisMonth.endDate,
        label: 'Last 3 Months'
      };
    }
    return { startDateStr: thisMonth.startDate, endDateStr: thisMonth.endDate, label: 'This Month' };
  });

  const isLastThreeMonths = $derived(datePreset === 'last_3_months');

  const mergedHeadOptions = $derived.by(() => {
    const map = new Map<number, any>();
    for (const opt of headOptions) {
      map.set(Number(opt.id), opt);
    }
    for (const item of allApplications) {
      if (item.headId && item.headId > 0 && !map.has(item.headId)) {
        map.set(item.headId, {
          id: item.headId,
          firstName: item.headName || item.clientName || `Head #${item.headId}`,
          lastName: '',
          type: 'customer'
        });
      } else if (item.agentId && item.agentId > 0 && !map.has(-item.agentId)) {
        map.set(-item.agentId, {
          id: -item.agentId,
          firstName: item.headName || item.clientName || `Agent #${item.agentId}`,
          lastName: 'Agent',
          type: 'agent'
        });
      }
    }
    return Array.from(map.values());
  });

  const headOptionByIdMap = $derived.by(() => {
    const map = new Map<number, any>();
    for (const opt of mergedHeadOptions) {
      map.set(Number(opt.id), opt);
    }
    return map;
  });

  const selectedHeadLabel = $derived.by(() => {
    if (!selectedHeadOptionId) return '';
    const match = headOptionByIdMap.get(Number(selectedHeadOptionId));
    if (!match) return '';
    return `${match.firstName || ''} ${match.lastName || ''}`.trim();
  });

  const matchingMetaApplications = $derived.by(() => {
    let list = allApplications;

    if (selectedHeadOptionId > 0) {
      list = list.filter(item => item.headId === selectedHeadOptionId);
    } else if (selectedHeadOptionId < 0) {
      const targetAgentId = Math.abs(selectedHeadOptionId);
      list = list.filter(item => item.agentId === targetAgentId);
    }

    if (selectedServiceFilter !== 'All') {
      list = list.filter(item => item.serviceType.toLowerCase() === selectedServiceFilter.toLowerCase());
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      list = list.filter(item =>
        item.documentNumber.toLowerCase().includes(term) ||
        item.clientName.toLowerCase().includes(term) ||
        (item.headName && item.headName.toLowerCase().includes(term)) ||
        item.serviceType.toLowerCase().includes(term)
      );
    }

    return list;
  });

  const filteredApplications = $derived.by(() => {
    const { startDateStr, endDateStr } = dateRange;
    if (!startDateStr && !endDateStr) return matchingMetaApplications;

    return matchingMetaApplications.filter(item =>
      isUtcDateInRange(item.createdAt, startDateStr, endDateStr) ||
      (item.isSettled && isUtcDateInRange(item.finalizedAt || item.createdAt, startDateStr, endDateStr))
    );
  });

  const filteredSummary = $derived.by(() => {
    const { startDateStr, endDateStr } = dateRange;
    const bookedInRange = (item: ApplicationProfitItem) =>
      (!startDateStr && !endDateStr) || isUtcDateInRange(item.createdAt, startDateStr, endDateStr);
    const closedInRange = (item: ApplicationProfitItem) =>
      item.isSettled && ((!startDateStr && !endDateStr) || isUtcDateInRange(item.finalizedAt || item.createdAt, startDateStr, endDateStr));

    const bookedList = matchingMetaApplications.filter(bookedInRange);
    const closedList = matchingMetaApplications.filter(closedInRange);

    const totalSales = bookedList.reduce((sum, item) => sum + item.payableAmount, 0);
    const totalCost = bookedList.reduce((sum, item) => sum + item.supplierCost, 0);
    const settledProfit = closedList.reduce((sum, item) => sum + item.profitAmount, 0);
    const totalBookings = bookedList.length;
    const settledBookings = closedList.length;

    const serviceTypes = ['Visa', 'VFS', 'Flight', 'Hotel', 'Transport', 'Holiday', 'Other'] as const;
    const breakdown = serviceTypes.map(st => {
      const matchingBooked = bookedList.filter(a => a.serviceType.toLowerCase() === st.toLowerCase());
      const matchingClosed = closedList.filter(a => a.serviceType.toLowerCase() === st.toLowerCase());
      return {
        serviceType: st,
        bookingCount: matchingBooked.length,
        finalizedCount: matchingClosed.length,
        payableAmount: matchingBooked.reduce((sum, m) => sum + m.payableAmount, 0),
        supplierCost: matchingBooked.reduce((sum, m) => sum + m.supplierCost, 0),
        profitAmount: matchingClosed.reduce((sum, m) => sum + m.profitAmount, 0)
      };
    }).filter(b => b.bookingCount > 0 || b.finalizedCount > 0);

    type HeadAgg = {
      headKey: string;
      optionId: number;
      headName: string;
      headType: 'Customer' | 'Agent' | 'Walk-in';
      bookingCount: number;
      finalizedCount: number;
      payableAmount: number;
      supplierCost: number;
      profitAmount: number;
    };

    const headMap = new Map<string, HeadAgg>();
    function getHeadMeta(item: ApplicationProfitItem): { key: string; optionId: number; name: string; headType: 'Customer' | 'Agent' | 'Walk-in' } {
      if (item.headId && item.headId > 0) {
        const opt = headOptionByIdMap.get(item.headId);
        const optName = opt ? `${opt.firstName || ''} ${opt.lastName || ''}`.trim() : '';
        return {
          key: `customer:${item.headId}`,
          optionId: item.headId,
          name: item.headName || optName || item.clientName || `Head #${item.headId}`,
          headType: 'Customer'
        };
      }
      if (item.agentId && item.agentId > 0) {
        const opt = headOptionByIdMap.get(-item.agentId!);
        const optName = opt ? `${opt.firstName || ''}`.trim() : '';
        return {
          key: `agent:${item.agentId}`,
          optionId: -item.agentId,
          name: item.headName || optName || item.clientName || `Agent #${item.agentId}`,
          headType: 'Agent'
        };
      }
      const fallbackLabel = (item.headName || item.clientName || 'Walk-in / Unassigned').trim();
      return {
        key: `unassigned:${fallbackLabel.toLowerCase()}`,
        optionId: 0,
        name: fallbackLabel,
        headType: 'Walk-in'
      };
    }

    for (const item of bookedList) {
      const meta = getHeadMeta(item);
      const existing = headMap.get(meta.key) ?? {
        headKey: meta.key,
        optionId: meta.optionId,
        headName: meta.name,
        headType: meta.headType,
        bookingCount: 0,
        finalizedCount: 0,
        payableAmount: 0,
        supplierCost: 0,
        profitAmount: 0
      };
      existing.bookingCount += 1;
      existing.payableAmount += item.payableAmount;
      existing.supplierCost += item.supplierCost;
      headMap.set(meta.key, existing);
    }

    for (const item of closedList) {
      const meta = getHeadMeta(item);
      const existing = headMap.get(meta.key) ?? {
        headKey: meta.key,
        optionId: meta.optionId,
        headName: meta.name,
        headType: meta.headType,
        bookingCount: 0,
        finalizedCount: 0,
        payableAmount: 0,
        supplierCost: 0,
        profitAmount: 0
      };
      existing.finalizedCount += 1;
      existing.profitAmount += item.profitAmount;
      headMap.set(meta.key, existing);
    }

    const headBreakdown = Array.from(headMap.values()).sort(
      (a, b) => b.profitAmount - a.profitAmount || b.bookingCount - a.bookingCount
    );

    return {
      totalSales,
      totalCost,
      totalProfit: settledProfit,
      settledProfit,
      totalBookings,
      settledBookings,
      breakdown,
      headBreakdown
    };
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filteredApplications.length / itemsPerPage)));

  const paginatedApplications = $derived.by(() => {
    const startIdx = (currentPage - 1) * itemsPerPage;
    return filteredApplications.slice(startIdx, startIdx + itemsPerPage);
  });

  // Reset page to 1 whenever filters change
  $effect(() => {
    datePreset;
    selectedServiceFilter;
    selectedHeadOptionId;
    searchTerm;
    currentPage = 1;
  });

  function getServiceBadgeClass(service: string): string {
    switch (service.toLowerCase()) {
      case 'visa':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'flight':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800';
      case 'hotel':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'vfs':
        return 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      case 'transport':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'holiday':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  }

</script>

<PageHeader title="Profile Settings" description="View account details, monthly sales targets, and authoritative profit breakdown." />

<div class="w-full space-y-6">
  <!-- Profile Header Card -->
  <Card class="bg-card border-none shadow-md overflow-hidden relative">
    <div class="absolute inset-0 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent"></div>
    <CardContent class="pt-6 relative z-10">
      <div class="flex flex-col sm:flex-row items-center gap-6">
        <div class="relative group h-20 w-20 rounded-full overflow-hidden shrink-0 border border-primary/30 shadow-sm bg-background">
          {#if profilePic}
            <img src={profilePic} alt="Profile" class="h-full w-full object-cover" />
          {:else}
            <div class="h-full w-full bg-primary/20 text-primary flex items-center justify-center font-bold text-2xl">
              {userInitials}
            </div>
          {/if}
          <!-- Change Hover Overlay -->
          <label class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center cursor-pointer text-white text-[10px] font-semibold">
            <Camera class="h-5 w-5 mb-0.5" />
            <span>Change</span>
            <input type="file" accept="image/*" class="hidden" onchange={handleFileChange} />
          </label>
        </div>
        <div class="flex-1 text-center sm:text-left space-y-1">
          <div class="flex flex-col sm:flex-row sm:items-center gap-2">
            <h2 class="text-xl font-bold text-foreground">{userName}</h2>
            <span class="inline-flex items-center w-fit px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success/10 text-success border border-success/20 self-center">
              Active Account
            </span>
          </div>
          <p class="text-xs text-muted-foreground flex items-center justify-center sm:justify-start gap-1">
            <Mail class="h-3.5 w-3.5" />
            <span>{userEmail}</span>
          </p>
          <p class="text-xs text-muted-foreground flex items-center justify-center sm:justify-start gap-1">
            <Briefcase class="h-3.5 w-3.5" />
            <span>{userRole} • sales team member</span>
          </p>

          {#if avatarErrorMsg}
            <p class="text-xs text-destructive pt-1 text-center sm:text-left">{avatarErrorMsg}</p>
          {/if}
          {#if avatarSuccessMsg}
            <p class="text-xs text-success font-medium pt-1 text-center sm:text-left">{avatarSuccessMsg}</p>
          {/if}

          {#if hasUnsavedPic}
            <div class="pt-2 flex items-center justify-center sm:justify-start gap-2">
              <Button size="sm" onclick={saveProfilePic} disabled={savingPic} class="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground">
                {#if savingPic}
                  <Loader2 class="h-3 w-3 animate-spin mr-1" />
                  Saving...
                {:else}
                  Save Photo
                {/if}
              </Button>
              <Button size="sm" variant="outline" onclick={cancelProfilePicChange} disabled={savingPic} class="h-8 text-xs border-border hover:bg-muted text-foreground">
                Cancel
              </Button>
            </div>
          {/if}
        </div>

        {#if salaryWallet?.hasProfile && salaryWallet.profile}
          {@const meta = getWalletDisplayMeta(salaryWallet.profile.wallet, salaryWallet.profile.walletStatus)}
          <button
            type="button"
            onclick={() => handleTabChange('salary')}
            class="sm:ml-auto w-full sm:w-auto text-left rounded-xl border border-border/80 bg-background/80 hover:bg-background px-4 py-3 shadow-sm transition-colors cursor-pointer group"
          >
            <div class="flex items-center justify-between gap-4">
              <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Wallet class="h-3.5 w-3.5 text-primary" />
                Salary Wallet
              </span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border {meta.badgeClass}">
                {meta.shortLabel}
              </span>
            </div>
            <div class="mt-1 flex items-baseline justify-between gap-3">
              <span class="text-lg font-bold font-mono tabular-nums {meta.amountClass}">
                {formatMirroredWalletMoney(salaryWallet.profile.wallet, salaryWallet.profile.currency)}
              </span>
              <span class="text-[11px] text-primary group-hover:underline">View Statement →</span>
            </div>
          </button>
        {/if}
      </div>
    </CardContent>
  </Card>

  <!-- Profile Navigation Tabs -->
  <div class="border-b border-border overflow-x-auto">
    <nav class="flex gap-6 -mb-[1px] min-w-max">
      <button
        type="button"
        onclick={() => handleTabChange('account')}
        class="pb-3 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 focus:outline-none cursor-pointer {activeTab === 'account' ? 'border-primary text-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        <User class="h-4 w-4" />
        <span>Account & Security</span>
      </button>
      <button
        type="button"
        onclick={() => handleTabChange('targets')}
        class="pb-3 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 focus:outline-none cursor-pointer {activeTab === 'targets' ? 'border-primary text-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        <TrendingUp class="h-4 w-4" />
        <span>Targets & Profit Breakdown</span>
      </button>
      <button
        type="button"
        onclick={() => handleTabChange('salary')}
        class="pb-3 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 focus:outline-none cursor-pointer {activeTab === 'salary' ? 'border-primary text-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        <Wallet class="h-4 w-4" />
        <span>Salary Wallet & Statement</span>
      </button>
    </nav>
  </div>

  {#if activeTab === 'account'}
    <!-- Account Settings Tab Content -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Account Info Details -->
      <Card class="bg-card">
        <CardHeader class="pb-3">
          <CardTitle class="text-base flex items-center gap-2">
            <User class="h-4.5 w-4.5 text-indigo-500" />
            <span>Account Details</span>
          </CardTitle>
        </CardHeader>
        <CardContent class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-1">
            <span class="text-[10px] uppercase font-bold text-muted-foreground">Full Name</span>
            <p class="text-sm font-medium text-foreground">{userName}</p>
          </div>
          <div class="space-y-1">
            <span class="text-[10px] uppercase font-bold text-muted-foreground">Email Address</span>
            <p class="text-sm font-medium text-foreground">{userEmail}</p>
          </div>
          <div class="space-y-1">
            <span class="text-[10px] uppercase font-bold text-muted-foreground">User Position</span>
            <p class="text-sm font-medium text-foreground">{userRole}</p>
          </div>
          <div class="space-y-1">
            <span class="text-[10px] uppercase font-bold text-muted-foreground">Account Status</span>
            <p class="text-sm font-medium text-success flex items-center gap-1.5">
              <CheckCircle2 class="h-4 w-4 text-success" />
              <span>Active Account</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <!-- Password Change Security -->
      <Card class="bg-card">
        <CardHeader class="pb-3">
          <CardTitle class="text-base flex items-center gap-2">
            <Lock class="h-4.5 w-4.5 text-rose-500" />
            <span>Update Password</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onsubmit={handlePasswordUpdate} class="space-y-4">
            {#if passwordErrorMsg}
              <div class="p-3 bg-destructive/10 border border-destructive/20 rounded text-destructive text-xs">
                {passwordErrorMsg}
              </div>
            {/if}

            {#if passwordSuccessMsg}
              <div class="p-3 bg-success/10 border border-success/20 rounded text-success text-xs font-medium flex items-center gap-1.5">
                <CheckCircle class="h-4 w-4 shrink-0 text-success" />
                <span>{passwordSuccessMsg}</span>
              </div>
            {/if}

            <div class="space-y-1.5">
              <label for="currentPasswordInput" class="text-xs font-semibold text-muted-foreground">Current Password</label>
              <Input 
                id="currentPasswordInput"
                type="password" 
                placeholder="••••••••" 
                bind:value={currentPassword}
                required
              />
            </div>

            <div class="space-y-1.5">
              <label for="newPasswordInput" class="text-xs font-semibold text-muted-foreground">New Password</label>
              <Input 
                id="newPasswordInput"
                type="password" 
                placeholder="••••••••" 
                bind:value={newPassword}
                required
              />
            </div>

            <div class="space-y-1.5">
              <label for="confirmPasswordInput" class="text-xs font-semibold text-muted-foreground">Confirm New Password</label>
              <Input 
                id="confirmPasswordInput"
                type="password" 
                placeholder="••••••••" 
                bind:value={confirmPassword}
                required
              />
            </div>

            <Button type="submit" class="w-full mt-2" disabled={changingPassword}>
              {#if changingPassword}
                <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
                <span>Saving Credentials...</span>
              {:else}
                <span>Change Password</span>
              {/if}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  {:else if activeTab === 'targets'}
    <!-- Targets & Profit Tab Content -->
    <div class="space-y-6">
      <!-- Target & Progress Summary -->
      <Card class="bg-card border border-border shadow-xs">
        <CardHeader class="pb-3 border-b border-border/50">
          <CardTitle class="text-base flex items-center justify-between">
            <span class="flex items-center gap-2">
              <Target class="h-4.5 w-4.5 text-emerald-500" />
              <span>Monthly Sales Target & Performance</span>
            </span>
            <span class="text-xs font-normal text-muted-foreground">Current month quota metrics</span>
          </CardTitle>
        </CardHeader>
        <CardContent class="pt-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Monthly Sales Volume Target -->
            <div class="space-y-2 bg-muted/20 p-4 rounded-xl border border-border">
              <div class="flex items-center justify-between text-xs font-semibold">
                <span class="text-muted-foreground uppercase flex items-center gap-1.5">
                  <DollarSign class="h-3.5 w-3.5 text-primary" />
                  Monthly Sales Volume Target
                </span>
                {#if volumeTarget > 0}
                  <span class="font-mono text-foreground font-bold">
                    <MoneyDisplay amount={currentVolume} /> / <MoneyDisplay amount={volumeTarget} />
                  </span>
                {:else}
                  <span class="font-mono text-muted-foreground font-semibold">
                    <MoneyDisplay amount={currentVolume} /> <span class="text-[10px] text-muted-foreground font-normal">(No target set)</span>
                  </span>
                {/if}
              </div>
              {#if volumeTarget > 0}
                <div class="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                  <div class="h-full bg-primary rounded-full transition-all duration-500" style="width: {volumePercent}%"></div>
                </div>
                <div class="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Progress toward volume quota</span>
                  <span class="font-bold text-foreground">{volumePercent.toFixed(1)}% achieved</span>
                </div>
              {:else}
                <p class="text-[10px] text-muted-foreground">No monthly volume target assigned by Accounts yet.</p>
              {/if}
            </div>

            <!-- Monthly Profit Target -->
            <div class="space-y-2 bg-muted/20 p-4 rounded-xl border border-border">
              <div class="flex items-center justify-between text-xs font-semibold">
                <span class="text-muted-foreground uppercase flex items-center gap-1.5">
                  <TrendingUp class="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Monthly Finalized Profit Target
                </span>
                {#if profitTarget > 0}
                  <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    <MoneyDisplay amount={currentProfit} /> / <MoneyDisplay amount={profitTarget} />
                  </span>
                {:else}
                  <span class="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                    <MoneyDisplay amount={currentProfit} /> <span class="text-[10px] text-muted-foreground font-normal">(No target set)</span>
                  </span>
                {/if}
              </div>
              {#if profitTarget > 0}
                <div class="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                  <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width: {profitPercent}%"></div>
                </div>
                <div class="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Progress toward finalized profit quota</span>
                  <span class="font-bold text-emerald-600 dark:text-emerald-400">{profitPercent.toFixed(1)}% achieved</span>
                </div>
              {:else}
                <p class="text-[10px] text-muted-foreground">No monthly profit target assigned by Accounts yet.</p>
              {/if}
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- ─── Full-Width Section: Authoritative Profit & Application-Wise Breakdown ─── -->
      <Card class="bg-card shadow-sm border border-border">
        <CardHeader class="pb-4 border-b border-border space-y-4">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle class="text-lg font-bold flex items-center gap-2 text-foreground">
                <TrendingUp class="h-5 w-5 text-emerald-500" />
                <span>Authoritative Profit & Application Breakdown</span>
              </CardTitle>
              <p class="text-xs text-muted-foreground mt-0.5">
                Detailed application-wise profitability and service aggregates for <strong class="text-foreground">{dateRange.label}</strong>.
              </p>
            </div>

            <div class="flex items-center gap-2 flex-wrap">
              <Button 
                variant="outline" 
                size="sm" 
                onclick={refreshData} 
                disabled={isRefreshing || isLoadingApplications}
                class="h-8 text-xs gap-1.5"
              >
                <RefreshCw class="h-3.5 w-3.5 {isRefreshing ? 'animate-spin' : ''}" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>

          <!-- Date Filtering Controls Bar -->
          <div class="pt-2 flex flex-col gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-semibold text-muted-foreground flex items-center gap-1 mr-1">
                <Calendar class="h-3.5 w-3.5" />
                <span>Date Range:</span>
              </span>

              <Button 
                variant={datePreset === 'today' ? 'default' : 'outline'} 
                size="sm" 
                class="h-7 text-xs px-2.5 rounded-full" 
                onclick={() => datePreset = 'today'}
              >
                Today
              </Button>
              <Button 
                variant={datePreset === 'this_month' ? 'default' : 'outline'} 
                size="sm" 
                class="h-7 text-xs px-2.5 rounded-full" 
                onclick={() => datePreset = 'this_month'}
              >
                This Month
              </Button>
              <Button 
                variant={datePreset === 'last_month' ? 'default' : 'outline'} 
                size="sm" 
                class="h-7 text-xs px-2.5 rounded-full" 
                onclick={() => datePreset = 'last_month'}
              >
                Last Month
              </Button>
              <Button 
                variant={datePreset === 'last_3_months' ? 'default' : 'outline'} 
                size="sm" 
                class="h-7 text-xs px-2.5 rounded-full" 
                onclick={() => datePreset = 'last_3_months'}
              >
                Last 3 Months
              </Button>
            </div>

            <!-- Service filter pills, head filter and search bar -->
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
              <div class="flex flex-wrap items-center gap-1.5">
                {#each ['All', 'Visa', 'VFS', 'Flight', 'Hotel', 'Transport', 'Holiday', 'Other'] as s}
                  <Button 
                    variant={selectedServiceFilter === s ? 'secondary' : 'ghost'}
                    size="sm"
                    class="h-7 text-xs px-2.5 {selectedServiceFilter === s ? 'font-bold shadow-xs' : 'text-muted-foreground'}"
                    onclick={() => selectedServiceFilter = s}
                  >
                    {s}
                  </Button>
                {/each}
              </div>

              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                <div class="flex items-center gap-1.5 w-full sm:w-64 relative z-30">
                  <div class="flex-1 min-w-0">
                    <HeadSelect
                      id="profitHeadFilterSelect"
                      placeholder="-- All Heads --"
                      heads={mergedHeadOptions}
                      clientType="combined"
                      bind:value={selectedHeadOptionId}
                      loading={loadingHeads}
                    />
                  </div>
                  {#if selectedHeadOptionId !== 0}
                    <Button
                      variant="ghost"
                      size="icon"
                      class="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                      title="Clear head filter"
                      onclick={() => selectedHeadOptionId = 0}
                    >
                      <X class="h-3.5 w-3.5" />
                    </Button>
                  {/if}
                </div>

                <div class="relative w-full sm:w-56">
                  <Search class="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input 
                    type="text" 
                    placeholder="Search App # or Client..." 
                    class="h-9 text-xs pl-8 bg-background" 
                    value={searchInput}
                    oninput={handleProfitSearchInput}
                  />
                </div>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent class="space-y-6 pt-6">
          <!-- KPI Metric Chips for the filtered period -->
          <div class="grid grid-cols-2 {isLastThreeMonths ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3">
            <div class="p-3 bg-muted/20 border border-border rounded-xl space-y-1">
              <span class="text-[10px] font-semibold uppercase text-muted-foreground">Applications</span>
              <p class="text-base font-bold font-mono text-foreground">
                {filteredSummary.totalBookings} <span class="text-xs font-normal text-muted-foreground">({filteredSummary.settledBookings} settled)</span>
              </p>
            </div>

            {#if !isLastThreeMonths}
              <div class="p-3 bg-muted/20 border border-border rounded-xl space-y-1">
                <span class="text-[10px] font-semibold uppercase text-muted-foreground">Total Sales</span>
                <p class="text-base font-bold font-mono text-foreground">
                  <MoneyDisplay amount={filteredSummary.totalSales} />
                </p>
              </div>
            {/if}

            <div class="p-3 bg-muted/20 border border-border rounded-xl space-y-1">
              <span class="text-[10px] font-semibold uppercase text-muted-foreground">Supplier Cost</span>
              <p class="text-base font-bold font-mono text-muted-foreground">
                <MoneyDisplay amount={filteredSummary.totalCost} />
              </p>
            </div>

            <div class="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1">
              <span class="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">Finalized Profit</span>
              <p class="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                <MoneyDisplay amount={filteredSummary.settledProfit} />
              </p>
            </div>
          </div>

          <!-- Service-wise Aggregation Table -->
          {#if filteredSummary.breakdown.length > 0}
            <div class="space-y-2">
              <h4 class="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <TrendingUp class="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Service Aggregates ({dateRange.label}{selectedHeadLabel ? ` · ${selectedHeadLabel}` : ''})</span>
              </h4>

              <div class="border border-border rounded-lg overflow-x-auto">
                <table class="w-full text-xs">
                  <thead class="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th class="py-2.5 px-3 text-left">Service</th>
                      <th class="py-2.5 px-3 text-center">Applications</th>
                      {#if !isLastThreeMonths}
                        <th class="py-2.5 px-3 text-right">Sales</th>
                      {/if}
                      <th class="py-2.5 px-3 text-right">Cost</th>
                      <th class="py-2.5 px-3 text-right">Finalized Profit</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    {#each filteredSummary.breakdown as b}
                      <tr class="hover:bg-muted/20 transition-colors">
                        <td class="py-2.5 px-3 font-medium text-foreground">
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border {getServiceBadgeClass(b.serviceType)}">
                            {b.serviceType}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-center font-mono text-muted-foreground">
                          {b.bookingCount} <span class="text-[10px] text-muted-foreground/70">({b.finalizedCount} settled)</span>
                        </td>
                        {#if !isLastThreeMonths}
                          <td class="py-2.5 px-3 text-right font-mono text-muted-foreground">
                            <MoneyDisplay amount={b.payableAmount} />
                          </td>
                        {/if}
                        <td class="py-2.5 px-3 text-right font-mono text-muted-foreground">
                          <MoneyDisplay amount={b.supplierCost} />
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          <MoneyDisplay amount={b.profitAmount} />
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </div>
          {/if}

          <!-- Head-wise Profit Summary Table -->
          {#if filteredSummary.headBreakdown.length > 0 && selectedHeadOptionId === 0}
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Users class="h-3.5 w-3.5 text-primary" />
                  <span>Head-wise Profit Summary ({dateRange.label})</span>
                </h4>
                <span class="text-[11px] text-muted-foreground">Click a head row to filter</span>
              </div>

              <div class="border border-border rounded-lg overflow-x-auto">
                <table class="w-full text-xs">
                  <thead class="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th class="py-2.5 px-3 text-left">Head / Client</th>
                      <th class="py-2.5 px-3 text-center">Type</th>
                      <th class="py-2.5 px-3 text-center">Applications</th>
                      {#if !isLastThreeMonths}
                        <th class="py-2.5 px-3 text-right">Sales</th>
                      {/if}
                      <th class="py-2.5 px-3 text-right">Cost</th>
                      <th class="py-2.5 px-3 text-right">Finalized Profit</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    {#each filteredSummary.headBreakdown as hb (hb.headKey)}
                      <tr
                        class="hover:bg-muted/20 transition-colors {hb.optionId !== 0 ? 'cursor-pointer' : ''}"
                        onclick={() => {
                          if (hb.optionId !== 0) selectedHeadOptionId = hb.optionId;
                        }}
                      >
                        <td class="py-2.5 px-3 font-medium text-foreground">
                          {hb.headName}
                        </td>
                        <td class="py-2.5 px-3 text-center">
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border {hb.headType === 'Agent' ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' : hb.headType === 'Customer' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' : 'bg-muted text-muted-foreground border-border'}">
                            {hb.headType}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-center font-mono text-muted-foreground">
                          {hb.bookingCount} <span class="text-[10px] text-muted-foreground/70">({hb.finalizedCount} settled)</span>
                        </td>
                        {#if !isLastThreeMonths}
                          <td class="py-2.5 px-3 text-right font-mono text-muted-foreground">
                            <MoneyDisplay amount={hb.payableAmount} />
                          </td>
                        {/if}
                        <td class="py-2.5 px-3 text-right font-mono text-muted-foreground">
                          <MoneyDisplay amount={hb.supplierCost} />
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          <MoneyDisplay amount={hb.profitAmount} />
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </div>
          {/if}

          <!-- Individual Application-wise Breakdown Table -->
          <div class="space-y-3 pt-2">
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                <FileText class="h-3.5 w-3.5 text-primary" />
                <span>Individual Application-wise Profit Ledger ({filteredApplications.length})</span>
              </h4>
              <span class="text-[11px] text-muted-foreground font-mono">
                Showing {filteredApplications.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} - {Math.min(currentPage * itemsPerPage, filteredApplications.length)} of {filteredApplications.length}
              </span>
            </div>

            {#if isLoadingApplications}
              <div class="py-12 flex flex-col items-center justify-center gap-2 border border-dashed border-border rounded-xl bg-muted/10">
                <Loader2 class="h-6 w-6 animate-spin text-primary" />
                <p class="text-xs text-muted-foreground">Loading application profit records...</p>
              </div>
            {:else if paginatedApplications.length === 0}
              <div class="py-12 text-center border border-dashed border-border rounded-xl bg-muted/10 space-y-2">
                <Filter class="h-8 w-8 text-muted-foreground/40 mx-auto" />
                <p class="text-sm font-semibold text-foreground">No applications found</p>
                <p class="text-xs text-muted-foreground max-w-sm mx-auto">
                  No application bookings match the selected date range ({dateRange.label}), service filter{selectedHeadLabel ? `, or head (${selectedHeadLabel})` : ''}.
                </p>
              </div>
            {:else}
              <div class="border border-border rounded-xl overflow-x-auto shadow-xs">
                <table class="w-full text-xs text-left border-collapse">
                  <thead class="bg-muted/40 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th class="py-3 px-3.5">App / Ref #</th>
                      <th class="py-3 px-3.5">Service</th>
                      <th class="py-3 px-3.5">Client / Details</th>
                      <th class="py-3 px-3.5">Date</th>
                      {#if !isLastThreeMonths}
                        <th class="py-3 px-3.5 text-right">Selling Price</th>
                      {/if}
                      <th class="py-3 px-3.5 text-right">Cost</th>
                      <th class="py-3 px-3.5 text-right">Finalized Profit</th>
                      <th class="py-3 px-3.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    {#each paginatedApplications as app}
                      <tr class="hover:bg-muted/20 transition-colors">
                        <td class="py-3 px-3.5">
                          <a 
                            href={app.detailUrl} 
                            class="font-mono font-bold text-primary hover:underline inline-flex items-center gap-1"
                            title="View details for {app.documentNumber}"
                          >
                            <span>{app.documentNumber}</span>
                            <ExternalLink class="h-2.5 w-2.5 opacity-60" />
                          </a>
                        </td>

                        <td class="py-3 px-3.5">
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border {getServiceBadgeClass(app.serviceType)}">
                            {app.serviceType}
                          </span>
                        </td>

                        <td class="py-3 px-3.5 font-medium text-foreground truncate max-w-[180px]">
                          {app.clientName}
                        </td>

                        <td class="py-3 px-3.5 text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                          <div>{formatDate(app.createdAt)}</div>
                          {#if app.isSettled && app.finalizedAt}
                            <div class="text-[10px] text-emerald-600 dark:text-emerald-400">
                              Closed: {formatDate(app.finalizedAt)}
                            </div>
                          {/if}
                        </td>

                        {#if !isLastThreeMonths}
                          <td class="py-3 px-3.5 text-right font-mono font-semibold text-foreground">
                            <MoneyDisplay amount={app.payableAmount} />
                          </td>
                        {/if}

                        <td class="py-3 px-3.5 text-right font-mono text-muted-foreground">
                          <MoneyDisplay amount={app.supplierCost} />
                        </td>

                        <td class="py-3 px-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {#if app.isSettled}
                            <MoneyDisplay amount={app.profitAmount} />
                          {:else}
                            <span class="text-muted-foreground/60 font-normal" title="Pending deal closure / cost approval">—</span>
                          {/if}
                        </td>

                        <td class="py-3 px-3.5 text-center">
                          {#if app.costSource === 'Rejection'}
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              Rejection
                            </span>
                          {:else if app.isSettled}
                            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 class="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                              Settled
                            </span>
                          {:else}
                            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock class="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                              Open
                            </span>
                          {/if}
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>

              <!-- Pagination Footer -->
              {#if totalPages > 1}
                <div class="flex items-center justify-between pt-2">
                  <span class="text-xs text-muted-foreground font-mono">
                    Page {currentPage} of {totalPages}
                  </span>
                  <div class="flex items-center gap-1.5">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      class="h-7 text-xs px-2.5 gap-1"
                      disabled={currentPage <= 1}
                      onclick={() => currentPage = Math.max(1, currentPage - 1)}
                    >
                      <ChevronLeft class="h-3 w-3" />
                      <span>Previous</span>
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      class="h-7 text-xs px-2.5 gap-1"
                      disabled={currentPage >= totalPages}
                      onclick={() => currentPage = Math.min(totalPages, currentPage + 1)}
                    >
                      <span>Next</span>
                      <ChevronRight class="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              {/if}
            {/if}
          </div>
        </CardContent>
      </Card>
    </div>
  {:else if activeTab === 'salary'}
    <!-- Salary Wallet & Statement Tab Content -->
    <div class="space-y-6">
      {#if isLoadingSalary && !salaryWallet}
        <Card class="bg-card">
          <CardContent class="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 class="h-7 w-7 animate-spin text-primary" />
            <p class="text-sm font-medium">Loading your salary wallet & statement...</p>
          </CardContent>
        </Card>
      {:else if salaryError && !salaryWallet}
        <Alert.Root variant="destructive">
          <Info class="h-4 w-4" />
          <Alert.Title>Could not load salary wallet</Alert.Title>
          <Alert.Description class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{salaryError}</span>
            <Button size="sm" variant="outline" onclick={loadSalaryWallet}>
              <RefreshCw class="h-3.5 w-3.5 mr-1.5" />
              Retry
            </Button>
          </Alert.Description>
        </Alert.Root>
      {:else if !salaryWallet?.hasProfile || !salaryWallet.profile}
        <Card class="bg-card">
          <CardContent class="py-14 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
            <div class="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
              <Wallet class="h-6 w-6 text-muted-foreground" />
            </div>
            <h3 class="text-base font-semibold text-foreground">No Salary Profile Linked Yet</h3>
            <p class="text-sm text-muted-foreground">
              Your Sales Portal account ({userEmail}) is not yet linked to a staff payroll profile in Accounts Portal. Please contact Finance / HR if you expect to see salary records here.
            </p>
            <Button size="sm" variant="outline" onclick={loadSalaryWallet} disabled={isLoadingSalary}>
              {#if isLoadingSalary}
                <Loader2 class="h-3.5 w-3.5 animate-spin mr-1.5" />
              {:else}
                <RefreshCw class="h-3.5 w-3.5 mr-1.5" />
              {/if}
              Check Again
            </Button>
          </CardContent>
        </Card>
      {:else}
        {@const profile = salaryWallet.profile}
        {@const walletMeta = getWalletDisplayMeta(profile.wallet, profile.walletStatus)}

        {#if salaryError}
          <Alert.Root variant="destructive">
            <Info class="h-4 w-4" />
            <Alert.Description>{salaryError}</Alert.Description>
          </Alert.Root>
        {/if}

        <!-- Salary Wallet Summary KPI Cards -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <!-- Wallet Balance Card -->
          <Card class="bg-card border-border shadow-sm">
            <CardHeader class="pb-2">
              <div class="flex items-center justify-between gap-2">
                <CardTitle class="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Wallet class="h-4 w-4 text-primary" />
                  <span>Salary Wallet Balance</span>
                </CardTitle>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border {walletMeta.badgeClass}">
                  {walletMeta.label}
                </span>
              </div>
            </CardHeader>
            <CardContent class="space-y-2">
              <div class="text-2xl font-bold font-mono tabular-nums {walletMeta.amountClass}">
                {formatMirroredWalletMoney(profile.wallet, profile.currency)}
              </div>
              <p class="text-xs text-muted-foreground">{walletMeta.description}</p>
            </CardContent>
          </Card>

          <!-- Compensation Package Card -->
          <Card class="bg-card border-border shadow-sm">
            <CardHeader class="pb-2">
              <div class="flex items-center justify-between gap-2">
                <CardTitle class="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <DollarSign class="h-4 w-4 text-emerald-500" />
                  <span>Monthly Package</span>
                </CardTitle>
                {#if profile.employeeCode}
                  <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    {profile.employeeCode}
                  </span>
                {/if}
              </div>
            </CardHeader>
            <CardContent class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="text-xs text-muted-foreground">Basic Salary</span>
                <MoneyDisplay amount={profile.basicSalary} currency={profile.currency} class="text-lg font-bold text-foreground" />
              </div>
              <div class="flex items-baseline justify-between">
                <span class="text-xs text-muted-foreground">Fixed Monthly Incentive</span>
                <MoneyDisplay amount={profile.defaultMonthlyIncentive} currency={profile.currency} class="text-sm font-semibold text-foreground" />
              </div>
              <div class="pt-1 border-t border-border/60 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{profile.designation || 'Sales Staff'}</span>
                <span>Effective {formatDate(profile.effectiveFrom)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <!-- Salary Wallet Statement Table -->
        <Card class="bg-card border-border shadow-sm">
          <CardHeader class="pb-4 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle class="text-base flex items-center gap-2">
                  <FileText class="h-4.5 w-4.5 text-primary" />
                  <span>Salary Wallet Statement</span>
                </CardTitle>
                <p class="text-xs text-muted-foreground mt-1">
                  Read-only payroll ledger showing monthly salary accruals, extra incentives, salary payouts, advances, and deductions.
                </p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="outline" onclick={loadSalaryWallet} disabled={isLoadingSalary} class="h-8 text-xs gap-1.5">
                  {#if isLoadingSalary}
                    <Loader2 class="h-3.5 w-3.5 animate-spin" />
                  {:else}
                    <RefreshCw class="h-3.5 w-3.5" />
                  {/if}
                  <span>Refresh</span>
                </Button>
              </div>
            </div>

            <!-- Statement Filters -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div class="relative lg:col-span-2">
                <Search class="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  bind:value={salarySearch}
                  placeholder="Search description, remarks, or Tx ID..."
                  class="h-9 pl-8 text-xs"
                />
              </div>

              <select
                bind:value={salaryFilterType}
                onchange={loadSalaryWallet}
                class="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">All Transaction Types</option>
                <option value="MonthlyAccrual">Monthly Accrual</option>
                <option value="SalaryPayout">Salary Payout</option>
                <option value="ExtraIncentiveAccrual">Extra Incentive Accrual</option>
                <option value="ExtraIncentivePayout">Extra Incentive Payout</option>
                <option value="Advance">Salary Advance</option>
                <option value="Deduction">Deduction</option>
                <option value="OpeningBalance">Opening Balance</option>
                <option value="Adjustment">Adjustment</option>
              </select>

              <select
                bind:value={salaryFilterMonth}
                onchange={loadSalaryWallet}
                class="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">All Months</option>
                {#each SALARY_MONTH_NAMES as monthName, idx}
                  <option value={String(idx + 1)}>{monthName}</option>
                {/each}
              </select>

              <div class="flex items-center gap-2">
                <select
                  bind:value={salaryFilterYear}
                  onchange={loadSalaryWallet}
                  class="h-9 flex-1 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">All Years</option>
                  {#each availableSalaryYears as yr}
                    <option value={String(yr)}>{yr}</option>
                  {/each}
                </select>
                {#if salaryFilterMonth || salaryFilterYear || salaryFilterType || salarySearch}
                  <Button size="sm" variant="ghost" onclick={clearSalaryFilters} class="h-9 px-2.5 text-xs">
                    Clear
                  </Button>
                {/if}
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {#if isLoadingSalary && salaryWallet.transactions.length === 0}
              <div class="py-12 flex items-center justify-center gap-2 text-muted-foreground text-sm">
                <Loader2 class="h-4 w-4 animate-spin text-primary" />
                <span>Refreshing statement...</span>
              </div>
            {:else if filteredSalaryTransactions.length === 0}
              <div class="py-12 text-center space-y-2">
                <p class="text-sm font-medium text-foreground">No salary transactions match your filters</p>
                <p class="text-xs text-muted-foreground">Try clearing filters or selecting a different payroll period.</p>
              </div>
            {:else}
              <div class="overflow-x-auto rounded-lg border border-border">
                <table class="w-full text-sm">
                  <thead class="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                    <tr>
                      <th class="px-4 py-3 text-left font-medium">Date & Time</th>
                      <th class="px-4 py-3 text-left font-medium">Type</th>
                      <th class="px-4 py-3 text-left font-medium">Period</th>
                      <th class="px-4 py-3 text-left font-medium">Description & Remarks</th>
                      <th class="px-4 py-3 text-right font-medium">Movement</th>
                      <th class="px-4 py-3 text-right font-medium">Balance After</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border bg-card">
                    {#each filteredSalaryTransactions as tx (tx.id)}
                      {@const txMeta = getSalaryTxMeta(tx.transactionType)}
                      {@const isEarned = tx.amount < 0}
                      {@const afterMeta = getWalletDisplayMeta(tx.balanceAfter, tx.balanceAfter < 0 ? 'Owed' : tx.balanceAfter > 0 ? 'Advance' : 'Settled')}
                      <tr class="hover:bg-muted/30 transition-colors">
                        <td class="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                          <div class="font-medium text-foreground">{formatDateTime(tx.createdAt)}</div>
                          <div class="text-[11px] font-mono">TX #{tx.id}</div>
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border {txMeta.badgeClass}">
                            {txMeta.label}
                          </span>
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap text-xs text-foreground">
                          {formatSalaryPeriod(tx.payrollMonth, tx.payrollYear)}
                        </td>
                        <td class="px-4 py-3 text-xs max-w-md">
                          <div class="font-medium text-foreground">{tx.description || txMeta.label}</div>
                          {#if tx.remarks}
                            <div class="text-muted-foreground mt-0.5">{tx.remarks}</div>
                          {/if}
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap text-right">
                          <div class="inline-flex items-center gap-1 font-mono font-semibold text-xs tabular-nums {tx.amount === 0 ? 'text-muted-foreground' : isEarned ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-600 dark:text-blue-400'}">
                            {#if tx.amount === 0}
                              <span>{formatMoney(0, profile.currency)}</span>
                            {:else if isEarned}
                              <ArrowDownLeft class="h-3.5 w-3.5" />
                              <span>{formatMirroredWalletMoney(tx.amount, profile.currency)}</span>
                            {:else}
                              <ArrowUpRight class="h-3.5 w-3.5" />
                              <span>{formatMirroredWalletMoney(tx.amount, profile.currency)}</span>
                            {/if}
                          </div>
                          <div class="text-[10px] text-muted-foreground">
                            {tx.amount === 0 ? 'No change' : isEarned ? 'Credited to wallet' : 'Paid / Deducted'}
                          </div>
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap text-right">
                          <div class="font-mono font-semibold text-xs tabular-nums {afterMeta.amountClass}">
                            {formatMirroredWalletMoney(tx.balanceAfter, profile.currency)}
                          </div>
                          <div class="text-[10px] text-muted-foreground">{afterMeta.shortLabel}</div>
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {/if}
          </CardContent>
        </Card>
      {/if}
    </div>
  {/if}
</div>
