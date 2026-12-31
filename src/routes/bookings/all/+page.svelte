<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import GroupVisaBadge from '$lib/components/GroupVisaBadge.svelte';
  import { lookupHeads } from '$lib/features/heads/api/heads-api';
  import { formatDateOnly } from '$lib/formatters/date';
  import {
    getAllBookings,
    type UnifiedBookingSummary
  } from '$lib/features/bookings/api/all-bookings-api';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent } from '$lib/components/ui/card';
  import * as Alert from '$lib/components/ui/alert';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import {
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    FileText,
    AlertCircle,
    Eye,
    Search,
    X,
    Plane,
    Hotel,
    CalendarRange,
    Compass,
    Car,
    ConciergeBell,
    Layers,
    Plus
  } from 'lucide-svelte';

  const SERVICE_TABS = [
    { key: '', label: 'All Services', icon: Layers, badgeClass: 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600' },
    { key: 'flights', label: 'Flight Tickets', icon: Plane, badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200 border-sky-300 dark:border-sky-500/40' },
    { key: 'hotels', label: 'Hotel Bookings', icon: Hotel, badgeClass: 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200 border-rose-300 dark:border-rose-500/40' },
    { key: 'visas', label: 'Visa Services', icon: FileText, badgeClass: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-200 border-cyan-300 dark:border-cyan-500/40' },
    { key: 'vfs', label: 'VFS Service', icon: CalendarRange, badgeClass: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200 border-indigo-300 dark:border-indigo-500/40' },
    { key: 'holidays', label: 'Holiday Packages', icon: Compass, badgeClass: 'bg-teal-100 text-teal-900 dark:bg-teal-500/20 dark:text-teal-200 border-teal-300 dark:border-teal-500/40' },
    { key: 'transport', label: 'Transportation', icon: Car, badgeClass: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40' },
    { key: 'other-services', label: 'Other Services', icon: ConciergeBell, badgeClass: 'bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-500/20 dark:text-fuchsia-200 border-fuchsia-300 dark:border-fuchsia-500/40' }
  ] as const;

  let currentPage = $derived(Math.max(1, Number(page.url.searchParams.get('page') || '1')));
  let pageSize = $derived(Number(page.url.searchParams.get('pageSize') || '20'));
  let serviceType = $derived(page.url.searchParams.get('serviceType') || '');
  let processingStatus = $derived(page.url.searchParams.get('processingStatus') || '');
  let dealStatus = $derived(page.url.searchParams.get('dealStatus') || 'open');
  let startDate = $derived(page.url.searchParams.get('startDate') || '');
  let endDate = $derived(page.url.searchParams.get('endDate') || '');
  let searchTerm = $derived(page.url.searchParams.get('searchTerm') || page.url.searchParams.get('search') || '');
  let headIdParam = $derived(Number(page.url.searchParams.get('headId') || '0'));
  let agentIdParam = $derived(Number(page.url.searchParams.get('agentId') || '0'));
  let selectedHeadOptionId = $derived(
    headIdParam > 0 ? headIdParam : agentIdParam > 0 ? -agentIdParam : 0
  );

  let createMenuOpen = $state(false);
  let headOptions = $state<any[]>([]);
  let loadingHeads = $state(false);

  onMount(async () => {
    loadingHeads = true;
    try {
      const [customers, agents] = await Promise.all([
        lookupHeads('', 1000, 'customer').catch(() => []),
        lookupHeads('', 1000, 'agent').catch(() => [])
      ]);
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
    } finally {
      loadingHeads = false;
    }
  });

  function handleHeadFilterChange(optionId: number) {
    if (optionId > 0) {
      updateFilters({ headId: optionId, agentId: null });
    } else if (optionId < 0) {
      updateFilters({ agentId: Math.abs(optionId), headId: null });
    } else {
      updateFilters({ headId: null, agentId: null });
    }
  }

  let searchInput = $state(page.url.searchParams.get('searchTerm') || page.url.searchParams.get('search') || '');
  let lastSyncedSearchTerm = page.url.searchParams.get('searchTerm') || page.url.searchParams.get('search') || '';
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let hasPendingSearchDebounce = false;

  $effect(() => {
    const urlTerm = searchTerm;
    if (urlTerm !== lastSyncedSearchTerm) {
      lastSyncedSearchTerm = urlTerm;
      if (!hasPendingSearchDebounce && (typeof document === 'undefined' || document.activeElement?.id !== 'searchInput')) {
        searchInput = urlTerm;
      }
    }
  });

  $effect(() => {
    return () => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    };
  });

  function handleSearchInput(e: Event & { currentTarget: HTMLInputElement }) {
    searchInput = e.currentTarget.value;
    hasPendingSearchDebounce = true;
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      hasPendingSearchDebounce = false;
      const trimmed = searchInput.trim();
      lastSyncedSearchTerm = trimmed;
      updateFilters({ searchTerm: trimmed || null, search: null });
    }, 300);
  }

  function clearSearch() {
    searchInput = '';
    hasPendingSearchDebounce = false;
    lastSyncedSearchTerm = '';
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    updateFilters({ searchTerm: null, search: null });
  }

  function resetAllFilters() {
    searchInput = '';
    hasPendingSearchDebounce = false;
    lastSyncedSearchTerm = '';
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    goto('/bookings/all', { replaceState: true, keepFocus: true, noScroll: true });
  }

  let loading = $state(true);
  let error = $state<any>(null);
  let data = $state<{
    items: UnifiedBookingSummary[];
    totalCount: number;
    totalPages: number;
    serviceCounts: Record<string, number> | null;
  } | null>(null);
  let fallbackServiceCounts = $state<Record<string, number> | null>(null);
  let lastCountsFilterKey = '';

  let abortController: AbortController | null = null;
  let countsAbortController: AbortController | null = null;

  async function loadMissingServiceCounts(
    baseParams: {
      processingStatus?: string;
      dealStatus?: string;
      startDate?: string;
      endDate?: string;
      searchTerm?: string;
      headId?: number;
      agentId?: number;
    },
    filterKey: string,
    activeServiceKey: string,
    activeCount: number
  ) {
    if (countsAbortController) {
      countsAbortController.abort();
    }
    const countsController = new AbortController();
    countsAbortController = countsController;

    const initialKey = activeServiceKey || 'all';
    const nextCounts: Record<string, number> = { [initialKey]: activeCount };

    const missingTabs = SERVICE_TABS.filter((t) => (t.key || 'all') !== initialKey);
    try {
      const results = await Promise.all(
        missingTabs.map(async (tab) => {
          const res = await getAllBookings(
            {
              ...baseParams,
              page: 1,
              pageSize: 1,
              serviceType: tab.key || undefined
            },
            countsController.signal
          );
          return [tab.key || 'all', res.totalCount || 0] as const;
        })
      );

      if (!countsController.signal.aborted) {
        for (const [k, count] of results) {
          nextCounts[k] = count;
        }
        fallbackServiceCounts = nextCounts;
        lastCountsFilterKey = filterKey;
      }
    } catch {
      // Ignore abort / transient count fallback errors
    }
  }

  async function loadData(forceCounts = false) {
    if (abortController) {
      abortController.abort();
    }
    const controller = new AbortController();
    abortController = controller;

    loading = true;
    error = null;

    const baseParams = {
      processingStatus: processingStatus || undefined,
      dealStatus: dealStatus === 'all' ? undefined : dealStatus,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      searchTerm: searchTerm || undefined,
      headId: headIdParam > 0 ? headIdParam : undefined,
      agentId: agentIdParam > 0 ? agentIdParam : undefined
    };
    const filterKey = JSON.stringify(baseParams);

    try {
      const response = await getAllBookings(
        {
          ...baseParams,
          page: currentPage,
          pageSize,
          serviceType: serviceType || undefined
        },
        controller.signal
      );

      if (!controller.signal.aborted) {
        const apiCounts = response.serviceCounts ?? null;
        data = {
          items: response.items || [],
          totalCount: response.totalCount || 0,
          totalPages: Math.max(1, response.totalPages || 1),
          serviceCounts: apiCounts
        };

        if (apiCounts) {
          fallbackServiceCounts = apiCounts;
          lastCountsFilterKey = filterKey;
        } else if (forceCounts || lastCountsFilterKey !== filterKey || !fallbackServiceCounts) {
          loadMissingServiceCounts(baseParams, filterKey, serviceType, response.totalCount || 0);
        } else {
          // Keep existing counts in sync for the currently active tab
          const activeKey = serviceType || 'all';
          if (fallbackServiceCounts[activeKey] !== (response.totalCount || 0)) {
            fallbackServiceCounts = { ...fallbackServiceCounts, [activeKey]: response.totalCount || 0 };
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError' && !controller.signal.aborted) {
        error = err;
      }
    } finally {
      if (!controller.signal.aborted) {
        loading = false;
      }
    }
  }

  $effect(() => {
    loadData();
    return () => {
      if (abortController) {
        abortController.abort();
      }
    };
  });

  $effect(() => {
    return () => {
      if (countsAbortController) {
        countsAbortController.abort();
      }
    };
  });

  function updateFilters(newParams: Record<string, string | number | null>) {
    const url = new URL(page.url);
    Object.entries(newParams).forEach(([key, val]) => {
      if (val === null || val === '') {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, String(val));
      }
    });
    if (!('page' in newParams)) {
      url.searchParams.set('page', '1');
    }
    goto(url.toString(), { replaceState: true, keepFocus: true, noScroll: true });
  }

  function getServiceMeta(sType: string) {
    return SERVICE_TABS.find((t) => t.key === sType) || SERVICE_TABS[0];
  }

  function handleRowClick(booking: UnifiedBookingSummary) {
    goto(`/bookings/${booking.serviceType}/${booking.id}`);
  }

  const hasActiveFilters = $derived(
    Boolean(serviceType || processingStatus || dealStatus !== 'open' || startDate || endDate || searchTerm || headIdParam > 0 || agentIdParam > 0)
  );
</script>

<PageHeader title="All Bookings" description="Unified view across all 7 booking services — flights, hotels, visas, VFS, holidays, transportation, and other services.">
  <div class="flex items-center gap-2 relative">
    <div class="relative">
      <Button
        onclick={() => (createMenuOpen = !createMenuOpen)}
        variant="default"
        size="sm"
        class="gap-1.5"
      >
        <Plus class="h-4 w-4" />
        <span>New Booking</span>
      </Button>
      {#if createMenuOpen}
        <button
          type="button"
          class="fixed inset-0 z-30 cursor-default"
          aria-label="Close new booking menu"
          onclick={() => (createMenuOpen = false)}
        ></button>
        <div class="absolute left-0 md:left-auto md:right-0 mt-1.5 w-52 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card shadow-xl py-1.5 z-40">
          {#each SERVICE_TABS.slice(1) as svc}
            <a
              href={`/bookings/${svc.key}/new`}
              onclick={() => (createMenuOpen = false)}
              class="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <svc.icon class="h-3.5 w-3.5 shrink-0" />
              <span>{svc.label}</span>
            </a>
          {/each}
        </div>
      {/if}
    </div>

    <Button onclick={() => loadData(true)} variant="outline" size="sm" class="gap-1.5" disabled={loading}>
      <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
      <span>Reload</span>
    </Button>
  </div>
</PageHeader>

<!-- Service Filter Chips -->
<div class="flex items-center gap-1.5 flex-wrap pb-1 mb-4">
  {#each SERVICE_TABS as tab}
    {@const active = serviceType === tab.key}
    {@const countKey = tab.key || 'all'}
    {@const tabCount = data?.serviceCounts?.[countKey] ?? fallbackServiceCounts?.[countKey] ?? (active && data ? data.totalCount : null)}
    <button
      type="button"
      onclick={() => updateFilters({ serviceType: tab.key || null })}
      class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap shrink-0 {active
        ? 'bg-primary text-primary-foreground border-primary shadow-xs'
        : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60'}"
    >
      <tab.icon class="h-3.5 w-3.5 shrink-0" />
      <span>{tab.label}</span>
      {#if tabCount !== null && tabCount !== undefined}
        <span
          class="inline-flex items-center justify-center min-w-[1.25rem] h-4.5 px-1.5 rounded-full text-[10px] font-bold tabular-nums leading-none {active
            ? 'bg-primary-foreground/20 text-primary-foreground'
            : 'bg-muted text-foreground/80 border border-border/60'}"
        >
          {tabCount.toLocaleString()}
        </span>
      {/if}
    </button>
  {/each}
</div>

<!-- Filter Controls Panel -->
<Card class="mb-6 bg-card !overflow-visible relative z-20">
  <CardContent>
    <div class="flex flex-col gap-4">
      <!-- Row 1: Search & Date Range -->
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
        <!-- Search Bar -->
        <div class="flex flex-col gap-1.5 sm:col-span-6">
          <label for="allBookingsSearch" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Search</label>
          <div class="relative w-full">
            <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="allBookingsSearch"
              type="text"
              placeholder="Search doc #, customer, passenger, destination..."
              class="w-full h-9 text-xs bg-background border border-border rounded-md pl-8 pr-8 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
              value={searchInput}
              oninput={handleSearchInput}
            />
            {#if searchInput}
              <button
                type="button"
                onclick={clearSearch}
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs font-bold cursor-pointer"
                aria-label="Clear search"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            {/if}
          </div>
        </div>

        <!-- Date Range -->
        <div class="flex flex-col gap-1.5 sm:col-span-3">
          <label for="allStartDate" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">From</label>
          <input
            id="allStartDate"
            type="date"
            class="w-full h-9 text-xs bg-background border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            value={startDate}
            onchange={(e) => updateFilters({ startDate: e.currentTarget.value || null })}
          />
        </div>

        <div class="flex flex-col gap-1.5 sm:col-span-3">
          <label for="allEndDate" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">To</label>
          <input
            id="allEndDate"
            type="date"
            class="w-full h-9 text-xs bg-background border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            value={endDate}
            onchange={(e) => updateFilters({ endDate: e.currentTarget.value || null })}
          />
        </div>
      </div>

      <!-- Row 2: Head, Status Dropdowns & Reset -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <!-- Customer / Agent Head Filter -->
        <div class="flex flex-col gap-1.5 relative z-30">
          <label for="allHeadFilterSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Customer / Agent Head</label>
          <HeadSelect
            id="allHeadFilterSelect"
            placeholder="-- All Heads --"
            heads={headOptions}
            clientType="combined"
            value={selectedHeadOptionId}
            loading={loadingHeads}
            onchange={(optId) => handleHeadFilterChange(optId)}
          />
        </div>

        <!-- Processing Status Filter -->
        <div class="flex flex-col gap-1.5">
          <label for="allProcessingStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Booking Status</label>
          <select
            id="allProcessingStatusSelect"
            class="w-full h-9 text-xs bg-background border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
            value={processingStatus}
            onchange={(e) => updateFilters({ processingStatus: e.currentTarget.value })}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="confirmed">Confirmed</option>
            <option value="success">Success</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <!-- Deal Status Filter & Reset -->
        <div class="flex items-end gap-3">
          <div class="flex flex-col gap-1.5 flex-1 min-w-0">
            <label for="allDealStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Deal Status</label>
            <select
              id="allDealStatusSelect"
              class="w-full h-9 text-xs bg-background border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
              value={dealStatus}
              onchange={(e) => updateFilters({ dealStatus: e.currentTarget.value })}
            >
              <option value="all">All Deals</option>
              <option value="open">Open Deals</option>
              <option value="closed">Closed Deals</option>
            </select>
          </div>
          {#if hasActiveFilters}
            <Button variant="outline" size="sm" class="h-9 px-3 text-xs shrink-0" onclick={resetAllFilters} title="Reset filters">
              Reset
            </Button>
          {/if}
        </div>
      </div>
    </div>
  </CardContent>
</Card>

{#if error}
  <div class="space-y-6">
    <Alert.Root variant="destructive">
      <AlertCircle class="h-5 w-5" />
      <Alert.Title>Failed to load bookings</Alert.Title>
      <Alert.Description class="mt-2 text-sm">
        {error.detail || error.message || 'An unexpected connection failure occurred.'}
      </Alert.Description>
    </Alert.Root>
    <Button onclick={() => loadData(true)} variant="default" class="w-fit">
      <span>Retry Fetch</span>
    </Button>
  </div>
{:else if loading && !data}
  <div class="space-y-4">
    <Skeleton class="h-10 w-full" />
    <Skeleton class="h-12 w-full" />
    <Skeleton class="h-12 w-full" />
    <Skeleton class="h-12 w-full" />
  </div>
{:else if data}
  {#if data.items.length === 0}
    <div class="border border-dashed border-border rounded-lg p-12 text-center flex flex-col items-center justify-center gap-3">
      <Layers class="h-10 w-10 text-muted-foreground/30" />
      <div>
        <p class="text-sm font-semibold text-muted-foreground">No bookings found</p>
        <p class="text-xs text-muted-foreground/70 mt-1">Try adjusting your filters or create a new booking from the button above.</p>
      </div>
      {#if hasActiveFilters}
        <Button onclick={resetAllFilters} variant="outline" size="sm" class="mt-2">
          Clear Filters
        </Button>
      {/if}
    </div>
  {:else}
    <div class="border border-border rounded-lg overflow-hidden bg-card">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left border-collapse">
          <thead>
            <tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th scope="col" class="px-5 py-3.5">Booking Ref</th>
              <th scope="col" class="px-5 py-3.5">Service</th>
              <th scope="col" class="px-5 py-3.5">Customer / Head</th>
              <th scope="col" class="px-5 py-3.5">Details</th>
              <th scope="col" class="px-5 py-3.5 text-right">Amount</th>
              <th scope="col" class="px-5 py-3.5">Booking Status</th>
              <th scope="col" class="px-5 py-3.5">Deal Status</th>
              <th scope="col" class="px-5 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each data.items as booking (`${booking.serviceType}-${booking.id}`)}
              {@const meta = getServiceMeta(booking.serviceType)}
              <tr
                onclick={() => handleRowClick(booking)}
                class="hover:bg-muted/30 cursor-pointer transition-colors"
              >
                <td class="px-5 py-3.5">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-mono text-xs font-semibold text-foreground">{booking.documentNumber || `#${booking.id}`}</span>
                    {#if booking.serviceType === 'visas'}
                      <GroupVisaBadge
                        isGroupVisa={booking.isGroupVisa}
                        groupTotalCount={booking.groupTotalCount}
                        groupSequence={booking.groupSequence}
                      />
                    {/if}
                  </div>
                  <span class="text-[11px] text-muted-foreground block font-mono mt-0.5">
                    {formatDateOnly(booking.createdAt)}
                  </span>
                </td>

                <td class="px-5 py-3.5">
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap {meta.badgeClass}">
                    <meta.icon class="h-3.5 w-3.5 shrink-0" />
                    <span>{booking.serviceLabel}</span>
                  </span>
                </td>

                <td class="px-5 py-3.5 text-xs font-medium text-foreground">
                  {booking.headName || '-'}
                </td>

                <td class="px-5 py-3.5 max-w-[260px]">
                  {#if booking.primaryPerson}
                    <span class="text-xs font-semibold text-foreground block truncate" title={booking.primaryPerson}>
                      {booking.primaryPerson}
                    </span>
                  {/if}
                  {#if booking.details}
                    <span class="text-[11px] text-muted-foreground block truncate" title={booking.details}>
                      {booking.details}
                    </span>
                  {/if}
                  {#if booking.travelOrEventDate}
                    <span class="text-[10px] font-mono text-muted-foreground/80 block mt-0.5">
                      Date: {formatDateOnly(booking.travelOrEventDate)}
                    </span>
                  {/if}
                </td>

                <td class="px-5 py-3.5 font-mono text-xs font-semibold text-right whitespace-nowrap">
                  <MoneyDisplay amount={booking.payableAmount} />
                </td>

                <td class="px-5 py-3.5">
                  <StatusBadge status={booking.processingStatus} />
                </td>

                <td class="px-5 py-3.5 whitespace-nowrap">
                  <span class="text-xs font-semibold {booking.isDealClosed ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}">
                    {booking.isDealClosed ? 'Closed' : 'Open'}
                  </span>
                </td>

                <td class="px-5 py-3.5 text-right" onclick={(e) => e.stopPropagation()}>
                  <Button
                    onclick={() => handleRowClick(booking)}
                    variant="ghost"
                    size="icon"
                    class="h-8 w-8 text-muted-foreground hover:text-foreground"
                    aria-label="View Booking Details"
                  >
                    <Eye class="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pagination Footer -->
      <div class="px-6 py-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 bg-muted/10 text-xs">
        <span class="text-muted-foreground">
          Showing <strong>{data.items.length}</strong> of <strong>{data.totalCount}</strong> bookings (Page {currentPage} of {data.totalPages})
        </span>

        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2">
            <span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
            <select
              value={String(pageSize)}
              onchange={(e) => updateFilters({ pageSize: (e.target as HTMLSelectElement).value, page: 1 })}
              class="bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
            >
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </div>

          <div class="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              class="h-8 px-2.5"
              disabled={currentPage <= 1 || loading}
              onclick={() => updateFilters({ page: currentPage - 1 })}
            >
              <ChevronLeft class="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              class="h-8 px-2.5"
              disabled={currentPage >= data.totalPages || loading}
              onclick={() => updateFilters({ page: currentPage + 1 })}
            >
              <ChevronRight class="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  {/if}
{/if}
