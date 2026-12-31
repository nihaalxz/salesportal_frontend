<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy, onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import GroupVisaBadge from '$lib/components/GroupVisaBadge.svelte';
  import KpiCard from '$lib/features/dashboard/components/KpiCard.svelte';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import { lookupCombinedHeadOptions } from '$lib/features/heads/api/heads-api';
  import {
    getSystemTrackedVisas,
    updateVisaSharedToCustomer,
    type SystemTrackedVisaItemDto,
    type SystemTrackedVisaListResponse
  } from '$lib/features/visas/api/visas-api';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    AlertTriangle,
    Bot,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Copy,
    Eye,
    MessageCircle,
    Printer,
    RefreshCw,
    Search,
    XCircle
  } from 'lucide-svelte';

  type TrackedTab = 'Approved' | 'Printed' | 'Rejected' | 'all';

  function resolveTab(rawStatus: string | null): TrackedTab {
    const norm = (rawStatus || '').trim().toLowerCase();
    if (norm === 'printed') return 'Printed';
    if (norm === 'rejected') return 'Rejected';
    if (norm === 'all') return 'all';
    return 'Approved';
  }

  let currentPage = $derived(Number(page.url.searchParams.get('page') || '1'));
  let pageSize = $derived(Number(page.url.searchParams.get('pageSize') || '20'));
  let activeTab = $derived<TrackedTab>(resolveTab(page.url.searchParams.get('status')));
  let searchTerm = $derived(page.url.searchParams.get('searchTerm') || '');
  let headIdParam = $derived(Number(page.url.searchParams.get('headId') || '0'));
  let agentIdParam = $derived(Number(page.url.searchParams.get('agentId') || '0'));
  let selectedHeadOptionId = $derived(
    headIdParam > 0 ? headIdParam : agentIdParam > 0 ? -agentIdParam : 0
  );

  let headOptions = $state<any[]>([]);
  let loadingHeads = $state(false);
  let searchInput = $state(page.url.searchParams.get('searchTerm') || '');
  let loading = $state(true);
  let error = $state<any>(null);
  let shareError = $state<string | null>(null);
  let data = $state<SystemTrackedVisaListResponse | null>(null);
  let abortController: AbortController | null = null;

  // Dynamic per-row saving state for Shared to Customer
  let savingSharedIds = $state<Record<number, boolean>>({});
  let copiedId = $state<number | null>(null);
  let copyTimeout: ReturnType<typeof setTimeout> | null = null;

  // Live 60s clock tick for 30-day Approved print expiry countdown
  let nowMs = $state(Date.now());
  let timerInterval: ReturnType<typeof setInterval> | null = null;

  onMount(async () => {
    timerInterval = setInterval(() => {
      nowMs = Date.now();
    }, 60_000);

    loadingHeads = true;
    try {
      headOptions = await lookupCombinedHeadOptions();
    } catch {
      headOptions = [];
    } finally {
      loadingHeads = false;
    }
  });

  onDestroy(() => {
    if (timerInterval) clearInterval(timerInterval);
    if (copyTimeout) clearTimeout(copyTimeout);
  });

  // Mobile KPI carousel state
  let carouselEl = $state<HTMLDivElement | null>(null);
  let activeSlide = $state(0);
  const TOTAL_KPI_SLIDES = 4;

  const MS_PER_HOUR = 3_600_000;
  const MS_PER_DAY = 86_400_000;

  interface PrintCountdown {
    tone: 'expired' | 'urgent' | 'warning' | 'ok';
    label: string;
    sublabel: string;
    badgeClass: string;
  }

  function getPrintDeadlineMs(item: SystemTrackedVisaItemDto): number | null {
    if (item.printDeadlineUtc) {
      const parsed = Date.parse(item.printDeadlineUtc);
      if (!Number.isNaN(parsed)) return parsed;
    }
    if (item.approvedAtUtc) {
      const approved = Date.parse(item.approvedAtUtc);
      if (!Number.isNaN(approved)) return approved + 30 * MS_PER_DAY;
    }
    return null;
  }

  function getPrintCountdown(item: SystemTrackedVisaItemDto, currentNowMs: number): PrintCountdown | null {
    if (item.aiGovernmentStatus !== 'Approved') return null;
    const deadlineMs = getPrintDeadlineMs(item);
    if (deadlineMs == null) return null;

    const diffMs = deadlineMs - currentNowMs;
    const dueStr = formatDateOnly(new Date(deadlineMs).toISOString());

    if (diffMs <= 0) {
      const expiredDays = Math.max(0, Math.floor(Math.abs(diffMs) / MS_PER_DAY));
      return {
        tone: 'expired',
        label: expiredDays === 0 ? 'Expired today' : `Expired ${expiredDays}d ago`,
        sublabel: `30d print limit passed (${dueStr})`,
        badgeClass: 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
      };
    }

    const daysLeft = Math.floor(diffMs / MS_PER_DAY);
    const hoursLeft = Math.floor((diffMs % MS_PER_DAY) / MS_PER_HOUR);

    if (diffMs <= 2 * MS_PER_DAY) {
      return {
        tone: 'urgent',
        label: daysLeft > 0 ? `${daysLeft}d ${hoursLeft}h left` : `${Math.max(1, hoursLeft)}h left to print`,
        sublabel: `Urgent · Expires ${dueStr}`,
        badgeClass: 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
      };
    }

    if (diffMs <= 7 * MS_PER_DAY) {
      return {
        tone: 'warning',
        label: `${daysLeft}d ${hoursLeft}h left`,
        sublabel: `Print by ${dueStr}`,
        badgeClass: 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
      };
    }

    return {
      tone: 'ok',
      label: `${daysLeft}d ${hoursLeft}h left`,
      sublabel: `Print by ${dueStr}`,
      badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    };
  }

  async function toggleSharedToCustomer(item: SystemTrackedVisaItemDto) {
    if (!data || savingSharedIds[item.applicationId]) return;
    const prevValue = Boolean(item.sharedToCustomer);
    const prevTimestamp = item.sharedToCustomerAtUtc ?? null;
    const nextValue = !prevValue;
    const nowIso = nextValue ? new Date().toISOString() : null;

    shareError = null;
    savingSharedIds = { ...savingSharedIds, [item.applicationId]: true };

    // Optimistic update on current response
    const currentShared = data.summary.sharedCount ?? data.items.filter((i) => i.sharedToCustomer).length;
    data = {
      ...data,
      summary: {
        ...data.summary,
        sharedCount: Math.max(0, currentShared + (nextValue ? 1 : -1))
      },
      items: data.items.map((row) =>
        row.applicationId === item.applicationId
          ? { ...row, sharedToCustomer: nextValue, sharedToCustomerAtUtc: nowIso }
          : row
      )
    };

    try {
      const updated = await updateVisaSharedToCustomer(item.applicationId, nextValue);
      if (data) {
        data = {
          ...data,
          items: data.items.map((row) =>
            row.applicationId === item.applicationId
              ? {
                  ...row,
                  sharedToCustomer: updated.sharedToCustomer,
                  sharedToCustomerAtUtc: updated.sharedToCustomerAtUtc ?? null
                }
              : row
          )
        };
      }
    } catch (err: any) {
      shareError = err?.message || 'Unable to save Shared to Customer status. Please try again.';
      // Revert optimistic update
      if (data) {
        data = {
          ...data,
          summary: {
            ...data.summary,
            sharedCount: currentShared
          },
          items: data.items.map((row) =>
            row.applicationId === item.applicationId
              ? { ...row, sharedToCustomer: prevValue, sharedToCustomerAtUtc: prevTimestamp }
              : row
          )
        };
      }
    } finally {
      const nextSaving = { ...savingSharedIds };
      delete nextSaving[item.applicationId];
      savingSharedIds = nextSaving;
    }
  }

  function buildCopyText(item: SystemTrackedVisaItemDto): string {
    const applicantLine = item.applicantWithPassports?.trim() || item.applicantNames || '—';
    return [
      `Visa Reference: ${item.documentNumber}`,
      `Applicant: ${applicantLine}`,
      `Head Name: ${item.headName}`,
      `Status: ${item.aiGovernmentStatus}`
    ].join('\n');
  }

  function resolveHeadMobile(item: SystemTrackedVisaItemDto): string | null {
    const direct = item.headMobileNo?.trim();
    if (direct) return direct;

    if (headOptions.length > 0) {
      let matchedHead: any = null;
      if (item.headId && item.headId > 0) {
        matchedHead = headOptions.find((h) => h.id === item.headId);
      } else if (item.agentId && item.agentId > 0) {
        matchedHead = headOptions.find((h) => h.id === -item.agentId!);
      }
      if (!matchedHead && item.headName) {
        const targetName = item.headName.trim().toLowerCase();
        const isAgentRow = item.clientType?.toLowerCase() === 'agent';
        const normalizeCandidate = (s: string) =>
          (isAgentRow ? s.replace(/\s*·\s*agent$/i, '') : s).trim().toLowerCase();

        matchedHead = headOptions.find((h) => {
          if (isAgentRow && h.type !== 'agent') return false;
          if (!isAgentRow && h.type === 'agent') return false;
          const full = normalizeCandidate(`${h.firstName || ''} ${h.lastName || ''}`);
          const company = (h.companyName || '').trim().toLowerCase();
          return full === targetName || company === targetName;
        });
      }
      const fallbackMob = matchedHead?.mobileNo?.trim();
      if (fallbackMob) return fallbackMob;
    }

    return null;
  }

  function buildWhatsAppSendUrl(item: SystemTrackedVisaItemDto): string | null {
    const raw = resolveHeadMobile(item);
    if (!raw) return null;
    let digits = raw.replace(/[^\d]/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (!digits) return null;
    const text = buildCopyText(item);
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  async function copyVisaSummary(item: SystemTrackedVisaItemDto) {
    const text = buildCopyText(item);
    try {
      if (browser && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (browser) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      copiedId = item.applicationId;
      if (copyTimeout) clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => {
        if (copiedId === item.applicationId) copiedId = null;
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  function handleCarouselScroll() {
    if (!carouselEl) return;
    const width = carouselEl.clientWidth || 1;
    const idx = Math.round(carouselEl.scrollLeft / (width * 0.84));
    activeSlide = Math.max(0, Math.min(TOTAL_KPI_SLIDES - 1, idx));
  }

  function scrollToSlide(idx: number) {
    if (!carouselEl) return;
    const clamped = Math.max(0, Math.min(TOTAL_KPI_SLIDES - 1, idx));
    const cards = carouselEl.querySelectorAll<HTMLElement>('[data-kpi-slide]');
    const target = cards[clamped];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      activeSlide = clamped;
    }
  }

  function updateFilters(updates: Record<string, string | number | undefined>) {
    const params = new URLSearchParams(page.url.searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined && val !== '') params.set(key, String(val));
      else params.delete(key);
    }
    if (!('page' in updates)) params.set('page', '1');
    goto(`?${params.toString()}`, { keepFocus: true, noScroll: true });
  }

  function switchTab(tab: TrackedTab) {
    updateFilters({ status: tab, page: 1 });
  }

  function handleHeadFilterChange(optionId: number) {
    if (optionId > 0) {
      updateFilters({ headId: optionId, agentId: undefined });
    } else if (optionId < 0) {
      updateFilters({ agentId: Math.abs(optionId), headId: undefined });
    } else {
      updateFilters({ headId: undefined, agentId: undefined });
    }
  }

  async function loadData() {
    if (abortController) abortController.abort();
    abortController = new AbortController();

    loading = true;
    error = null;
    try {
      const res = await getSystemTrackedVisas(
        {
          aiStatus: activeTab,
          searchTerm: searchTerm || undefined,
          headId: headIdParam > 0 ? headIdParam : undefined,
          agentId: agentIdParam > 0 ? agentIdParam : undefined,
          page: currentPage,
          pageSize
        },
        abortController.signal
      );
      if (!abortController.signal.aborted) {
        data = res;
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        error = err;
      }
    } finally {
      if (!abortController?.signal.aborted) {
        loading = false;
      }
    }
  }

  let searchTimeout: ReturnType<typeof setTimeout> | null = null;
  function handleSearchInput(val: string) {
    searchInput = val;
    if (searchTimeout) clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      updateFilters({ searchTerm: val.trim() || undefined });
    }, 350);
  }

  $effect(() => {
    void currentPage;
    void pageSize;
    void activeTab;
    void searchTerm;
    void headIdParam;
    void agentIdParam;
    void loadData();
    return () => {
      if (abortController) abortController.abort();
    };
  });

  const totalTracked = $derived(data?.summary.totalTracked ?? 0);
  const approvedCount = $derived(data?.summary.approvedCount ?? 0);
  const pendingPrintCount = $derived(
    data?.summary.pendingPrintCount ?? Math.max(0, approvedCount - (data?.summary.printedCount ?? 0))
  );
  const printedCount = $derived(data?.summary.printedCount ?? 0);
  const rejectedCount = $derived(data?.summary.rejectedCount ?? 0);
  const sharedCount = $derived(data?.summary.sharedCount ?? 0);
  const expiringSoonCount = $derived(data?.summary.expiringSoonCount ?? 0);
  const showDeadlineColumn = $derived(activeTab === 'Approved' || activeTab === 'all');
</script>

<PageHeader
  title="System Tracked Visas"
  description="Bahrain visa applications automatically verified by the system (Approved, Printed & Rejected)."
>
  <div class="flex items-center gap-2">
    <Button onclick={() => void loadData()} variant="outline" size="sm" class="gap-1.5 cursor-pointer" disabled={loading}>
      <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
      <span>Refresh</span>
    </Button>
  </div>
</PageHeader>

{#snippet kpiTracked()}
  <KpiCard
    id="sys-tracked-total"
    title="System Tracked"
    subtitle="Bahrain applications"
    infoText="Total Bahrain visa applications automatically tracked with confirmed Approved, Printed, or Rejected status."
    tone="indigo"
    variant="area"
    series={[14, 22, 19, 28, 34, 40, Math.max(12, totalTracked)]}
    deltaText={sharedCount > 0 ? `${sharedCount} shared to customer` : 'Auto-verified results'}
    deltaDirection={totalTracked > 0 ? 'up' : 'neutral'}
  >
    {#snippet icon()}
      <Bot class="h-5 w-5" />
    {/snippet}
    {#snippet value()}
      {totalTracked}
    {/snippet}
  </KpiCard>
{/snippet}

{#snippet kpiApproved()}
  <KpiCard
    id="sys-tracked-approved"
    title="Approved · Pending Print"
    subtitle="30-day print window"
    infoText="Bahrain visas approved on the eVisa portal and awaiting payment/printing within the 30-day limit."
    tone="emerald"
    variant="bars"
    series={[10, 18, 24, 20, 30, 36, Math.max(10, pendingPrintCount)]}
    deltaText={expiringSoonCount > 0 ? `${expiringSoonCount} due within 7 days` : 'Within 30-day window'}
    deltaDirection={expiringSoonCount > 0 ? 'down' : pendingPrintCount > 0 ? 'up' : 'neutral'}
  >
    {#snippet icon()}
      <CheckCircle2 class="h-5 w-5" />
    {/snippet}
    {#snippet value()}
      {pendingPrintCount}
    {/snippet}
  </KpiCard>
{/snippet}

{#snippet kpiPrinted()}
  <KpiCard
    id="sys-tracked-printed"
    title="Final Printed"
    subtitle="Issued & ready to print"
    infoText="Final stage ('Please print your Visa.'): portal payment completed and visa issued."
    tone="sky"
    variant="nodes"
    series={[6, 12, 10, 18, 22, 26, Math.max(8, printedCount)]}
    deltaText={printedCount > 0 ? 'Final stage reached' : 'Awaiting portal payment'}
    deltaDirection={printedCount > 0 ? 'up' : 'neutral'}
  >
    {#snippet icon()}
      <Printer class="h-5 w-5" />
    {/snippet}
    {#snippet value()}
      {printedCount}
    {/snippet}
  </KpiCard>
{/snippet}

{#snippet kpiRejected()}
  <KpiCard
    id="sys-tracked-rejected"
    title="System Rejected"
    subtitle="Portal declined"
    infoText="Bahrain applications marked rejected by the government portal check."
    tone="rose"
    variant="area"
    series={[12, 10, 14, 8, 10, 6, Math.max(4, rejectedCount)]}
    deltaText={rejectedCount > 0 ? 'Requires salesman review' : 'No rejections'}
    deltaDirection={rejectedCount > 0 ? 'down' : 'up'}
  >
    {#snippet icon()}
      <XCircle class="h-5 w-5" />
    {/snippet}
    {#snippet value()}
      {rejectedCount}
    {/snippet}
  </KpiCard>
{/snippet}

<!-- Desktop & Tablet KPI Grid (Dashboard KpiCard Design) -->
<div class="hidden sm:grid sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
  {@render kpiTracked()}
  {@render kpiApproved()}
  {@render kpiPrinted()}
  {@render kpiRejected()}
</div>

<!-- Mobile KPI Horizontal Carousel -->
<div class="sm:hidden mb-6">
  <div
    bind:this={carouselEl}
    onscroll={handleCarouselScroll}
    class="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-4 px-4 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    role="region"
    aria-label="System Tracked Visa Metrics Carousel"
  >
    <div data-kpi-slide class="shrink-0 w-[86%] snap-center">{@render kpiTracked()}</div>
    <div data-kpi-slide class="shrink-0 w-[86%] snap-center">{@render kpiApproved()}</div>
    <div data-kpi-slide class="shrink-0 w-[86%] snap-center">{@render kpiPrinted()}</div>
    <div data-kpi-slide class="shrink-0 w-[86%] snap-center">{@render kpiRejected()}</div>
  </div>

  <!-- Carousel Controls & Dots -->
  <div class="flex items-center justify-between px-1 mt-1.5">
    <span class="text-[11px] font-medium text-muted-foreground">
      Swipe cards · {activeSlide + 1} / {TOTAL_KPI_SLIDES}
    </span>
    <div class="flex items-center gap-1.5">
      {#each Array(TOTAL_KPI_SLIDES) as _, idx}
        <button
          type="button"
          onclick={() => scrollToSlide(idx)}
          aria-label={`Show KPI card ${idx + 1}`}
          class="h-1.5 rounded-full transition-all cursor-pointer {activeSlide === idx ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30'}"
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        onclick={() => scrollToSlide(activeSlide - 1)}
        disabled={activeSlide <= 0}
        class="h-7 w-7 cursor-pointer"
        aria-label="Previous metric card"
      >
        <ChevronLeft class="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onclick={() => scrollToSlide(activeSlide + 1)}
        disabled={activeSlide >= TOTAL_KPI_SLIDES - 1}
        class="h-7 w-7 cursor-pointer"
        aria-label="Next metric card"
      >
        <ChevronRight class="h-3.5 w-3.5" />
      </Button>
    </div>
  </div>
</div>

<!-- Separate Tab Sections for Approved, Printed, Rejected (+ All) -->
<div
  class="mb-4 flex flex-wrap items-center gap-2 border-b border-border pb-3"
  role="tablist"
  aria-label="Visa Status Sections"
>
  <button
    type="button"
    role="tab"
    aria-selected={activeTab === 'Approved'}
    onclick={() => switchTab('Approved')}
    class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer {activeTab === 'Approved'
      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-xs'
      : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40'}"
  >
    <CheckCircle2 class="h-3.5 w-3.5" />
    <span>Approved (Print Due)</span>
    <span class="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-mono">{pendingPrintCount}</span>
    {#if expiringSoonCount > 0}
      <span class="inline-flex items-center gap-1 rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold">
        <Clock class="h-2.5 w-2.5" />
        {expiringSoonCount} soon
      </span>
    {/if}
  </button>

  <button
    type="button"
    role="tab"
    aria-selected={activeTab === 'Printed'}
    onclick={() => switchTab('Printed')}
    class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer {activeTab === 'Printed'
      ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300 shadow-xs'
      : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40'}"
  >
    <Printer class="h-3.5 w-3.5" />
    <span>Printed</span>
    <span class="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-mono">{printedCount}</span>
  </button>

  <button
    type="button"
    role="tab"
    aria-selected={activeTab === 'Rejected'}
    onclick={() => switchTab('Rejected')}
    class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer {activeTab === 'Rejected'
      ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300 shadow-xs'
      : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40'}"
  >
    <XCircle class="h-3.5 w-3.5" />
    <span>Rejected</span>
    <span class="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-mono">{rejectedCount}</span>
  </button>

  <button
    type="button"
    role="tab"
    aria-selected={activeTab === 'all'}
    onclick={() => switchTab('all')}
    class="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer {activeTab === 'all'
      ? 'border-primary/50 bg-primary/10 text-primary shadow-xs'
      : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40'}"
  >
    <Bot class="h-3.5 w-3.5" />
    <span>All Tracked</span>
    <span class="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-mono">{totalTracked}</span>
  </button>
</div>

<!-- 30-Day Print Expiry Reminder inside Approved Tab -->
{#if activeTab === 'Approved' && data}
  {#if expiringSoonCount > 0}
    <Alert.Root class="mb-4 border-rose-500/40 bg-rose-500/10">
      <AlertTriangle class="h-4 w-4 text-rose-600" />
      <Alert.Description class="text-xs text-foreground">
        <strong>30-Day Print Deadline Reminder:</strong> {expiringSoonCount} approved visa{expiringSoonCount === 1 ? ' has' : 's have'} <strong>7 days or less</strong> remaining (or expired) in the 30-day printing window. Complete printing before portal approval expires.
      </Alert.Description>
    </Alert.Root>
  {:else if pendingPrintCount > 0}
    <Alert.Root class="mb-4 border-amber-500/30 bg-amber-500/10">
      <Clock class="h-4 w-4 text-amber-600" />
      <Alert.Description class="text-xs text-foreground">
        <strong>30-Day Printing Rule:</strong> Bahrain eVisa approvals allow <strong>30 days</strong> from approval date to complete payment &amp; print before expiring. Visas below are ordered by soonest deadline first.
      </Alert.Description>
    </Alert.Root>
  {/if}
{/if}

<!-- Search Bar -->
<Card class="bg-card border-border mb-6 overflow-visible relative z-30">
  <CardContent class="p-4">
    <div class="flex flex-col sm:flex-row gap-3 sm:items-end justify-between">
      <div class="flex-1 space-y-1">
        <label for="systemTrackedSearch" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Search</label>
        <div class="relative">
          <Search class="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="systemTrackedSearch"
            type="text"
            placeholder="Search Document No., Head, Applicant, or Visa Package..."
            value={searchInput}
            oninput={(e) => handleSearchInput(e.currentTarget.value)}
            class="w-full h-9 text-xs bg-background border border-border rounded-lg pl-9 pr-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
        </div>
      </div>

      <div class="w-full sm:w-72 space-y-1 relative z-30">
        <label for="systemTrackedHeadFilter" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Filter by Head</label>
        <HeadSelect
          id="systemTrackedHeadFilter"
          value={selectedHeadOptionId}
          heads={headOptions}
          clientType="combined"
          loading={loadingHeads}
          placeholder="All Heads & Agents"
          onchange={(id) => handleHeadFilterChange(id)}
        />
      </div>

      {#if searchTerm || selectedHeadOptionId !== 0}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onclick={() => {
            searchInput = '';
            updateFilters({ searchTerm: undefined, headId: undefined, agentId: undefined });
          }}
          class="text-xs cursor-pointer self-start sm:self-end h-9"
        >
          Clear Filters
        </Button>
      {/if}
    </div>
  </CardContent>
</Card>

{#if data && !data.operationsReachable}
  <Alert.Root class="mb-4 bg-amber-500/10 border-amber-500/30">
    <AlertCircle class="h-4 w-4 text-amber-600" />
    <Alert.Description class="text-xs text-foreground">
      Operations verification service is temporarily unreachable. Showing confirmed records once reconnected.
    </Alert.Description>
  </Alert.Root>
{/if}

{#if shareError}
  <Alert.Root variant="destructive" class="mb-4">
    <AlertCircle class="h-4 w-4" />
    <Alert.Description class="text-xs">{shareError}</Alert.Description>
  </Alert.Root>
{/if}

{#if error}
  <Alert.Root variant="destructive">
    <AlertCircle class="h-5 w-5" />
    <Alert.Title>Failed to load System Tracked visas</Alert.Title>
    <Alert.Description class="mt-1 text-xs">
      {error?.detail || error?.message || 'An unexpected error occurred.'}
    </Alert.Description>
  </Alert.Root>
{:else if loading && !data}
  <div class="space-y-3">
    <Skeleton class="h-12 w-full" />
    <Skeleton class="h-12 w-full" />
    <Skeleton class="h-12 w-full" />
  </div>
{:else if data}
  {#if data.items.length === 0}
    <div class="border border-dashed border-border rounded-lg p-12 text-center flex flex-col items-center justify-center gap-3">
      <Bot class="h-10 w-10 text-muted-foreground/30" />
      <div>
        <p class="text-sm font-semibold text-muted-foreground">
          No {activeTab === 'all' ? 'Approved, Printed, or Rejected' : activeTab} Bahrain visas found
        </p>
        <p class="text-xs text-muted-foreground/70 mt-1">
          {activeTab === 'Approved'
            ? 'Approved Bahrain visas awaiting printing will appear here with a 30-day expiry timer.'
            : activeTab === 'Printed'
              ? "Visas marked 'Please print your Visa.' on evisa.gov.bh will appear in this section."
              : 'Bahrain visas matching this section will appear here automatically once verified by the system.'}
        </p>
      </div>
    </div>
  {:else}
    <!-- Mobile Card List View -->
    <div class="md:hidden space-y-3">
      {#each data.items as item (item.applicationId)}
        {@const shared = Boolean(item.sharedToCustomer)}
        {@const savingShare = Boolean(savingSharedIds[item.applicationId])}
        {@const isCopied = copiedId === item.applicationId}
        {@const countdown = getPrintCountdown(item, nowMs)}
        {@const whatsappUrl = buildWhatsAppSendUrl(item)}
        <Card class="border {shared ? 'border-emerald-500/40 bg-emerald-500/[0.03]' : 'border-border bg-card'}">
          <CardContent class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <button
                type="button"
                onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                class="text-left cursor-pointer"
              >
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono text-xs font-bold text-primary">{item.documentNumber}</span>
                  <GroupVisaBadge
                    isGroupVisa={item.isGroupVisa}
                    groupTotalCount={item.groupTotalCount}
                    groupSequence={item.groupSequence}
                    applicantCount={item.applicantCount}
                  />
                </div>
                <span class="text-sm font-semibold text-foreground block mt-0.5">{item.applicantWithPassports || item.applicantNames}</span>
              </button>
              <StatusBadge status={item.aiGovernmentStatus} />
            </div>

            {#if countdown}
              <div class="rounded-md border px-2.5 py-2 text-xs flex items-center justify-between gap-2 {countdown.badgeClass}">
                <span class="inline-flex items-center gap-1.5 font-semibold">
                  <Clock class="h-3.5 w-3.5 shrink-0" />
                  {countdown.label}
                </span>
                <span class="text-[11px] opacity-90">{countdown.sublabel}</span>
              </div>
            {/if}

            <div class="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span class="text-[10px] uppercase text-muted-foreground block">Head Name</span>
                <span class="font-medium text-foreground">{item.headName}</span>
              </div>
              <div>
                <span class="text-[10px] uppercase text-muted-foreground block">Visa Package</span>
                <span class="font-medium text-foreground">{item.visaPackageName || '-'}</span>
              </div>
            </div>

            {#if item.lastAiCheckedAtUtc}
              <div class="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Bot class="h-3.5 w-3.5 text-primary" />
                <span>Checked: {formatDateTime(item.lastAiCheckedAtUtc)}</span>
              </div>
            {/if}

            <div class="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
              <label
                class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none px-2.5 py-1.5 rounded-md border transition-colors {savingShare ? 'opacity-60 pointer-events-none' : ''} {shared
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'}"
              >
                <input
                  type="checkbox"
                  checked={shared}
                  disabled={savingShare}
                  onchange={() => void toggleSharedToCustomer(item)}
                  class="h-3.5 w-3.5 rounded border-border accent-emerald-600 cursor-pointer"
                />
                <span>{savingShare ? 'Saving...' : 'Shared to Customer'}</span>
              </label>

              <div class="flex items-center gap-1.5">
                {#if whatsappUrl}
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition-colors"
                    title={`Send details to ${item.headName} via WhatsApp`}
                  >
                    <MessageCircle class="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                {:else}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled
                    class="h-8 text-xs gap-1.5 opacity-50 cursor-not-allowed"
                    title="Head WhatsApp / mobile number not available"
                  >
                    <MessageCircle class="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </Button>
                {/if}

                <Button
                  type="button"
                  size="sm"
                  variant={isCopied ? 'default' : 'outline'}
                  onclick={() => void copyVisaSummary(item)}
                  class="h-8 text-xs gap-1.5 cursor-pointer {isCopied ? 'bg-emerald-600 hover:bg-emerald-600 text-white' : ''}"
                >
                  {#if isCopied}
                    <Check class="h-3.5 w-3.5" />
                    <span>Copied</span>
                  {:else}
                    <Copy class="h-3.5 w-3.5" />
                    <span>Copy</span>
                  {/if}
                </Button>

                <Button
                  type="button"
                  onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="View Visa Details"
                >
                  <Eye class="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      {/each}
    </div>

    <!-- Desktop Table View -->
    <div class="hidden md:block border border-border rounded-lg overflow-hidden bg-card">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left border-collapse">
          <thead>
            <tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th scope="col" class="px-5 py-4">Document Number</th>
              <th scope="col" class="px-5 py-4">Head</th>
              <th scope="col" class="px-5 py-4">Applicant Name</th>
              <th scope="col" class="px-5 py-4">Visa Package</th>
              <th scope="col" class="px-5 py-4">Checked by System</th>
              {#if showDeadlineColumn}
                <th scope="col" class="px-5 py-4">Print Deadline (30d)</th>
              {/if}
              <th scope="col" class="px-5 py-4">Shared to Customer</th>
              <th scope="col" class="px-5 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each data.items as item (item.applicationId)}
              {@const shared = Boolean(item.sharedToCustomer)}
              {@const savingShare = Boolean(savingSharedIds[item.applicationId])}
              {@const isCopied = copiedId === item.applicationId}
              {@const countdown = getPrintCountdown(item, nowMs)}
              {@const whatsappUrl = buildWhatsAppSendUrl(item)}
              <tr
                onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                class="hover:bg-muted/30 cursor-pointer transition-colors {shared ? 'bg-emerald-500/[0.03]' : ''}"
              >
                <td class="px-5 py-4">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-mono text-xs font-semibold text-foreground">{item.documentNumber}</span>
                    <GroupVisaBadge
                      isGroupVisa={item.isGroupVisa}
                      groupTotalCount={item.groupTotalCount}
                      groupSequence={item.groupSequence}
                      applicantCount={item.applicantCount}
                    />
                  </div>
                  {#if item.createdAtUtc}
                    <span class="text-[11px] text-muted-foreground font-mono block mt-0.5">{formatDateOnly(item.createdAtUtc)}</span>
                  {/if}
                </td>

                <td class="px-5 py-4 text-foreground font-medium">
                  <div>{item.headName}</div>
                  <span class="text-[10px] uppercase tracking-wider text-muted-foreground">{item.clientType}</span>
                </td>

                <td class="px-5 py-4 text-foreground">
                  <span class="font-medium block">{item.applicantWithPassports || item.applicantNames}</span>
                  {#if item.applicantCount > 1}
                    <Badge variant="outline" class="mt-1 text-[10px]">{item.applicantCount} applicants</Badge>
                  {/if}
                </td>

                <td class="px-5 py-4 text-foreground font-medium">
                  {item.visaPackageName || '-'}
                </td>

                <td class="px-5 py-4">
                  <div class="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.aiGovernmentStatus} />
                    <Badge variant="outline" class="text-[10px] gap-1 border-primary/30 text-primary bg-primary/5">
                      <Bot class="h-3 w-3" />
                      <span>Checked by System</span>
                    </Badge>
                  </div>
                  {#if item.lastAiCheckedAtUtc}
                    <span class="text-[11px] text-muted-foreground block mt-1">
                      Checked: {formatDateTime(item.lastAiCheckedAtUtc)}
                    </span>
                  {/if}
                </td>

                {#if showDeadlineColumn}
                  <td class="px-5 py-4 whitespace-nowrap">
                    {#if countdown}
                      <div class="inline-flex flex-col gap-0.5">
                        <span class="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold {countdown.badgeClass}">
                          <Clock class="h-3 w-3 shrink-0" />
                          {countdown.label}
                        </span>
                        <span class="text-[11px] text-muted-foreground">{countdown.sublabel}</span>
                      </div>
                    {:else}
                      <span class="text-xs text-muted-foreground">—</span>
                    {/if}
                  </td>
                {/if}

                <td class="px-5 py-4" onclick={(e) => e.stopPropagation()}>
                  <div class="flex flex-col gap-1">
                    <label
                      class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none px-2.5 py-1.5 rounded-md border transition-colors w-fit {savingShare ? 'opacity-60 pointer-events-none' : ''} {shared
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'}"
                    >
                      <input
                        type="checkbox"
                        checked={shared}
                        disabled={savingShare}
                        onchange={() => void toggleSharedToCustomer(item)}
                        class="h-3.5 w-3.5 rounded border-border accent-emerald-600 cursor-pointer"
                      />
                      <span>{savingShare ? 'Saving...' : shared ? 'Shared' : 'Mark Shared'}</span>
                    </label>
                    {#if shared && item.sharedToCustomerAtUtc}
                      <span class="text-[10px] text-muted-foreground">
                        {formatDateTime(item.sharedToCustomerAtUtc)}
                      </span>
                    {/if}
                  </div>
                </td>

                <td class="px-5 py-4 text-right whitespace-nowrap" onclick={(e) => e.stopPropagation()}>
                  <div class="inline-flex items-center justify-end gap-1.5">
                    {#if whatsappUrl}
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition-colors"
                        title={`Send details to ${item.headName} via WhatsApp`}
                      >
                        <MessageCircle class="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    {:else}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled
                        class="h-8 text-xs gap-1.5 opacity-50 cursor-not-allowed"
                        title="Head WhatsApp / mobile number not available"
                      >
                        <MessageCircle class="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </Button>
                    {/if}

                    <Button
                      type="button"
                      size="sm"
                      variant={isCopied ? 'default' : 'outline'}
                      onclick={() => void copyVisaSummary(item)}
                      class="h-8 text-xs gap-1.5 cursor-pointer {isCopied ? 'bg-emerald-600 hover:bg-emerald-600 text-white' : ''}"
                      title="Copy Visa Summary"
                    >
                      {#if isCopied}
                        <Check class="h-3.5 w-3.5" />
                        <span>Copied</span>
                      {:else}
                        <Copy class="h-3.5 w-3.5" />
                        <span>Copy</span>
                      {/if}
                    </Button>

                    <Button
                      onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                      variant="ghost"
                      size="icon"
                      class="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="View Visa Details"
                    >
                      <Eye class="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>

    {#if data.totalPages > 1}
      <div class="mt-3 px-4 sm:px-6 py-3 border border-border rounded-lg bg-card flex items-center justify-between text-xs text-muted-foreground">
        <span>Page {data.page} of {data.totalPages} ({data.totalCount} records)</span>
        <div class="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={data.page <= 1}
            onclick={() => updateFilters({ page: data!.page - 1 })}
            class="h-7 px-2 cursor-pointer"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={data.page >= data.totalPages}
            onclick={() => updateFilters({ page: data!.page + 1 })}
            class="h-7 px-2 cursor-pointer"
          >
            <ChevronRight class="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    {/if}
  {/if}
{/if}
