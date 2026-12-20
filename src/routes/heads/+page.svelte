<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import CustomerBalanceBadge from '$lib/features/customer-accounts/components/CustomerBalanceBadge.svelte';
  import NationalitySelect from '$lib/components/NationalitySelect.svelte';
  import PhoneCodeSelect from '$lib/components/PhoneCodeSelect.svelte';
  import {
    getHeads,
    getHeadsSummary,
    getAvailableCountryCodes,
    type CountryCodeOption,
    type HeadSummaryStats
  } from '$lib/features/heads/api/heads-api';
  import KpiCard from '$lib/features/dashboard/components/KpiCard.svelte';
  import { parseHeadsUrlParams, serializeHeadsUrlParams, DEFAULTS } from '$lib/features/heads/utils/url-state';
  import { openCreateHeadModal } from '$lib/services/shortcuts';
  import { countries } from '$lib/utils/countries';
  import { formatDate } from '$lib/formatters/date';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import { onMount } from 'svelte';
  import { 
    Search, 
    ArrowUpDown, 
    ArrowUp, 
    ArrowDown, 
    ChevronLeft, 
    ChevronRight, 
    User, 
    Users,
    Wallet,
    Scale,
    ArrowDownLeft,
    Mail, 
    Phone,
    ShieldAlert,
    RefreshCw,
    Plus,
    Calendar,
    X
  } from 'lucide-svelte';

  let loading = $state(true);
  let error = $state<any>(null);
  let headsData = $state<any>(null);
  let summaryStats = $state<HeadSummaryStats | null>(null);
  let lastSummaryKey = '';
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let kpiCarouselEl = $state<HTMLDivElement | null>(null);
  let activeKpiSlide = $state(0);

  function handleKpiCarouselScroll() {
    if (!kpiCarouselEl) return;
    const firstCard = kpiCarouselEl.firstElementChild as HTMLElement | null;
    if (!firstCard) return;
    const step = firstCard.offsetWidth + 12; // card width + gap-3 (12px)
    if (step > 0) {
      activeKpiSlide = Math.min(3, Math.max(0, Math.round(kpiCarouselEl.scrollLeft / step)));
    }
  }

  function scrollToKpiSlide(index: number) {
    if (!kpiCarouselEl) return;
    const firstCard = kpiCarouselEl.firstElementChild as HTMLElement | null;
    if (!firstCard) return;
    const step = firstCard.offsetWidth + 12;
    kpiCarouselEl.scrollTo({ left: index * step, behavior: 'smooth' });
    activeKpiSlide = index;
  }
  let searchInput = $state(parseHeadsUrlParams($page.url.searchParams).searchTerm || '');
  let lastUrlSearchTerm = parseHeadsUrlParams($page.url.searchParams).searchTerm || '';
  let pendingSearchDebounce = false;

  let abortController: AbortController | null = null;
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    const handleHeadCreated = () => {
      fetchHeadsData(searchParamsKey, true);
    };
    window.addEventListener('head-created', handleHeadCreated);
    return () => {
      window.removeEventListener('head-created', handleHeadCreated);
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
      if (abortController) abortController.abort();
    };
  });



  let availableCountryCodes = $state<CountryCodeOption[]>([]);
  let loadingCountryCodes = $state(false);
  let countryCodesAbortController: AbortController | null = null;

  async function loadCountryCodes(type: string) {
    if (countryCodesAbortController) {
      countryCodesAbortController.abort();
    }
    countryCodesAbortController = new AbortController();
    loadingCountryCodes = true;
    try {
      availableCountryCodes = await getAvailableCountryCodes(type, countryCodesAbortController.signal);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Failed to load country codes', err);
      }
    } finally {
      if (!countryCodesAbortController.signal.aborted) {
        loadingCountryCodes = false;
      }
    }
  }

  function handleCountryCodeChange(e: Event) {
    const code = (e.target as HTMLSelectElement).value;
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    currentParams.countryCode = code || undefined;
    currentParams.page = 1;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { keepFocus: true });
  }

  function formatLocalYmd(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function handleDateRangeUpdate(startDate?: string, endDate?: string) {
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    currentParams.startDate = startDate || undefined;
    currentParams.endDate = endDate || undefined;
    currentParams.page = 1;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { replaceState: true, keepFocus: true });
  }

  function applyDatePreset(preset: 'all' | 'today' | 'this_month' | 'last_month') {
    const now = new Date();
    if (preset === 'all') {
      handleDateRangeUpdate(undefined, undefined);
      return;
    }
    if (preset === 'today') {
      const ymd = formatLocalYmd(now);
      handleDateRangeUpdate(ymd, ymd);
      return;
    }
    if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      handleDateRangeUpdate(formatLocalYmd(start), formatLocalYmd(end));
      return;
    }
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    handleDateRangeUpdate(formatLocalYmd(start), formatLocalYmd(end));
  }

  let searchParamsKey = $derived($page.url.searchParams.toString());
  let requestId = 0;

  async function fetchHeadsData(paramsString: string, forceSummary = false) {
    if (abortController) {
      abortController.abort();
    }
    const controller = new AbortController();
    abortController = controller;

    const thisRequestId = ++requestId;
    loading = true;
    error = null;

    const urlParams = new URLSearchParams(paramsString);
    const queryParams = parseHeadsUrlParams(urlParams);
    const summaryFilterKey = `${queryParams.type || ''}|${queryParams.searchTerm || ''}|${queryParams.countryCode || ''}|${queryParams.startDate || ''}|${queryParams.endDate || ''}`;
    const shouldFetchSummary = forceSummary || summaryStats === null || summaryFilterKey !== lastSummaryKey;
    const urlSearch = queryParams.searchTerm || '';
    if (urlSearch !== lastUrlSearchTerm) {
      lastUrlSearchTerm = urlSearch;
      const isFocused = typeof document !== 'undefined' && document.activeElement === searchInputEl;
      if (!pendingSearchDebounce && !isFocused) {
        searchInput = urlSearch;
      }
    }

    try {
      const [result, summaryResult] = await Promise.all([
        getHeads(queryParams, controller.signal),
        shouldFetchSummary
          ? getHeadsSummary(
              {
                searchTerm: queryParams.searchTerm,
                type: queryParams.type,
                countryCode: queryParams.countryCode,
                startDate: queryParams.startDate,
                endDate: queryParams.endDate
              },
              controller.signal
            ).catch((summaryErr) => {
              if (summaryErr?.name === 'AbortError') throw summaryErr;
              return null;
            })
          : Promise.resolve(summaryStats)
      ]);
      if (thisRequestId === requestId && !controller.signal.aborted) {
        headsData = result;
        if (shouldFetchSummary && summaryResult) {
          summaryStats = summaryResult;
          lastSummaryKey = summaryFilterKey;
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError' && thisRequestId === requestId) {
        error = err;
      }
    } finally {
      if (thisRequestId === requestId && !controller.signal.aborted) {
        loading = false;
      }
    }
  }

  function handleSearchInput(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    searchInput = value;
    pendingSearchDebounce = true;

    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      pendingSearchDebounce = false;
      const currentParams = parseHeadsUrlParams($page.url.searchParams);
      const nextTerm = value.trim() || undefined;
      lastUrlSearchTerm = nextTerm || '';
      currentParams.searchTerm = nextTerm;
      currentParams.page = 1;
      const newQuery = serializeHeadsUrlParams(currentParams);
      goto(`?${newQuery.toString()}`, { replaceState: true, keepFocus: true });
    }, 300);
  }

  function handleSort(column: string) {
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    if (currentParams.sortBy === column) {
      currentParams.sortOrder = currentParams.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      currentParams.sortBy = column;
      currentParams.sortOrder = 'asc';
    }
    currentParams.page = 1;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { replaceState: true, keepFocus: true });
  }

  function handlePageChange(newPage: number) {
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    currentParams.page = newPage;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { keepFocus: true });
  }

  function handlePageSizeChange(size: number) {
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    currentParams.pageSize = size;
    currentParams.page = 1;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { replaceState: true, keepFocus: true });
  }

  function handleRetry() {
    fetchHeadsData(searchParamsKey, true);
  }

  $effect(() => {
    const key = searchParamsKey;
    fetchHeadsData(key);
  });

  const parsedParams = $derived(parseHeadsUrlParams($page.url.searchParams));
  const pageNum = $derived(parsedParams.page ?? 1);
  const pageSizeNum = $derived(parsedParams.pageSize ?? 10);
  const activeTab = $derived(parsedParams.type || 'all');
  const selectedCountryCode = $derived(parsedParams.countryCode || '');
  const selectedStartDate = $derived(parsedParams.startDate || '');
  const selectedEndDate = $derived(parsedParams.endDate || '');
  const activeDatePreset = $derived.by(() => {
    if (!selectedStartDate && !selectedEndDate) return 'all';
    const now = new Date();
    const today = formatLocalYmd(now);
    if (selectedStartDate === today && selectedEndDate === today) return 'today';
    const thisMonthStart = formatLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
    const thisMonthEnd = formatLocalYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    if (selectedStartDate === thisMonthStart && selectedEndDate === thisMonthEnd) return 'this_month';
    const lastMonthStart = formatLocalYmd(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const lastMonthEnd = formatLocalYmd(new Date(now.getFullYear(), now.getMonth(), 0));
    if (selectedStartDate === lastMonthStart && selectedEndDate === lastMonthEnd) return 'last_month';
    return 'custom';
  });

  const totalHeadsCount = $derived(summaryStats?.totalCount ?? headsData?.totalCount ?? 0);
  const creditToCollect = $derived(Math.abs(summaryStats?.totalNegativeWallet ?? 0));
  const debitAmount = $derived(summaryStats?.totalPositiveWallet ?? 0);
  const netAmount = $derived(summaryStats?.totalWallet ?? (debitAmount - creditToCollect));

  const headWalletSample = $derived.by(() => {
    const items: any[] = headsData?.items ?? [];
    if (items.length < 2) return [18, 34, 28, 46, 38, 52, 44];
    return items.slice(0, 7).map((h) => Math.max(8, Math.abs(Number(h.wallet ?? 0)) + 10));
  });
  const creditSample = $derived.by(() => {
    const items: any[] = headsData?.items ?? [];
    const vals = items.filter((h) => Number(h.wallet ?? 0) < 0).slice(0, 7).map((h) => Math.abs(Number(h.wallet ?? 0)));
    return vals.length >= 2 ? vals : [24, 42, 30, 56, 38, 48, creditToCollect > 0 ? 52 : 16];
  });
  const debitSample = $derived.by(() => {
    const items: any[] = headsData?.items ?? [];
    const vals = items.filter((h) => Number(h.wallet ?? 0) > 0).slice(0, 7).map((h) => Number(h.wallet ?? 0));
    return vals.length >= 2 ? vals : [16, 30, 44, 28, 50, 36, debitAmount > 0 ? 54 : 18];
  });

  $effect(() => {
    const tab = activeTab;
    loadCountryCodes(tab);
    return () => {
      if (countryCodesAbortController) {
        countryCodesAbortController.abort();
      }
    };
  });

  function handleTabChange(tab: string) {
    const currentParams = parseHeadsUrlParams($page.url.searchParams);
    currentParams.type = tab === 'all' ? undefined : tab;
    currentParams.countryCode = undefined;
    currentParams.page = 1;
    const newQuery = serializeHeadsUrlParams(currentParams);
    goto(`?${newQuery.toString()}`, { keepFocus: true });
  }
</script>

<PageHeader title="Heads" description="View and manage primary customer balance ledgers.">
  <Button onclick={openCreateHeadModal} class="gap-1.5 bg-green-600 text-white hover:bg-green-700">
    <Plus class="h-4 w-4" />
    <span>Create Head</span>
  </Button>
</PageHeader>

<div class="space-y-6">
  <!-- KPI Cards Grid (Mobile Carousel + Desktop Grid) -->
  {#if loading && !summaryStats && !headsData}
    <div class="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-4 sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {#each Array(4) as _}
        <div class="snap-start shrink-0 w-[78%] sm:w-auto sm:shrink flex flex-col justify-between gap-2.5 rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-sm">
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5">
              <Skeleton class="h-9 w-9 rounded-xl" />
              <Skeleton class="h-4 w-24" />
            </div>
            <Skeleton class="h-5 w-5 rounded-full" />
          </div>
          <div class="flex items-end justify-between gap-2.5">
            <Skeleton class="h-6 w-24" />
            <Skeleton class="h-[36px] w-[76px] rounded-lg" />
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <div>
      <div
        bind:this={kpiCarouselEl}
        onscroll={handleKpiCarouselScroll}
        class="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-4 sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <!-- Total Heads -->
        <div class="snap-start shrink-0 w-[78%] sm:w-auto sm:shrink min-w-0">
          <KpiCard
            id="heads-total"
            title="Total Heads"
            infoText="Total registered heads matching the active tab and filters."
            tone="indigo"
            variant="nodes"
            compact
            series={headWalletSample}
          >
            {#snippet icon()}
              <Users class="h-4 w-4" />
            {/snippet}
            {#snippet value()}
              <span>{totalHeadsCount.toLocaleString()}</span>
            {/snippet}
          </KpiCard>
        </div>

        <!-- Credit to Collect -->
        <div class="snap-start shrink-0 w-[78%] sm:w-auto sm:shrink min-w-0">
          <KpiCard
            id="heads-credit-collect"
            title="Credit to Collect"
            infoText="Total negative wallet balances owed by heads to Texas Travels (receivables to collect)."
            tone="rose"
            variant="area"
            compact
            series={creditSample}
          >
            {#snippet icon()}
              <ArrowDownLeft class="h-4 w-4" />
            {/snippet}
            {#snippet value()}
              <MoneyDisplay amount={creditToCollect} currency="BHD" class="font-sans! font-bold!" />
            {/snippet}
          </KpiCard>
        </div>

        <!-- Advance Held -->
        <div class="snap-start shrink-0 w-[78%] sm:w-auto sm:shrink min-w-0">
          <KpiCard
            id="heads-debit"
            title="Advance Held"
            infoText="Total positive advance wallet balances held across matching heads."
            tone="amber"
            variant="bars"
            compact
            series={debitSample}
          >
            {#snippet icon()}
              <Wallet class="h-4 w-4" />
            {/snippet}
            {#snippet value()}
              <MoneyDisplay amount={debitAmount} currency="BHD" class="font-sans! font-bold!" />
            {/snippet}
          </KpiCard>
        </div>

        <!-- Net Amount -->
        <div class="snap-start shrink-0 w-[78%] sm:w-auto sm:shrink min-w-0">
          <KpiCard
            id="heads-net-amount"
            title="Net Amount"
            infoText="Combined net balance across matching heads (Advance Held − Credit to Collect)."
            tone={netAmount >= 0 ? 'emerald' : 'purple'}
            variant="area"
            compact
            series={headWalletSample}
          >
            {#snippet icon()}
              <Scale class="h-4 w-4" />
            {/snippet}
            {#snippet value()}
              <MoneyDisplay amount={netAmount} currency="BHD" class="font-sans! font-bold!" />
            {/snippet}
          </KpiCard>
        </div>
      </div>

      <!-- Mobile Carousel Dots -->
      <div class="flex items-center justify-center gap-1.5 mt-2 sm:hidden" aria-label="KPI carousel pagination">
        {#each ['Total Heads', 'Credit to Collect', 'Advance Held', 'Net Amount'] as label, i}
          <button
            type="button"
            onclick={() => scrollToKpiSlide(i)}
            aria-label={`View ${label}`}
            class="h-1.5 rounded-full transition-all duration-200 {activeKpiSlide === i
              ? 'w-5 bg-primary'
              : 'w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50'}"
          ></button>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Navigation Tabs -->
  <div class="border-b border-border">
    <nav class="flex gap-6 -mb-[1px]">
      <button
        onclick={() => handleTabChange('all')}
        class="hidden pb-3 text-sm font-medium transition-colors border-b-2 focus:outline-none {activeTab === 'all' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        All Heads
      </button>
      <button
        onclick={() => handleTabChange('customer')}
        class="pb-3 text-sm font-medium transition-colors border-b-2 focus:outline-none {activeTab === 'customer' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        Customers
      </button>
      <button
        onclick={() => handleTabChange('agent')}
        class="pb-3 text-sm font-medium transition-colors border-b-2 focus:outline-none {activeTab === 'agent' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        Agents
      </button>
    </nav>
  </div>

  <!-- Filters Bar -->
  <div class="space-y-3">
    <div class="flex flex-col sm:flex-row gap-4 items-center justify-between">
      <div class="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto flex-wrap">
        <div class="relative w-full sm:w-64 md:w-80">
          <Search class="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            bind:ref={searchInputEl}
            bind:value={searchInput}
            oninput={handleSearchInput}
            placeholder="Search name, email, phone..."
            class="pl-9 h-10"
          />
        </div>

        <!-- Dynamic Country Code Filter Dropdown -->
        <div class="w-full sm:w-auto">
          <select
            value={selectedCountryCode}
            onchange={handleCountryCodeChange}
            disabled={loadingCountryCodes}
            class="w-full sm:w-auto bg-background border border-input rounded-md px-3 py-2 text-xs focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer h-10 min-w-[170px]"
            aria-label="Filter by Country Code"
          >
            <option value="">All Countries ({availableCountryCodes.reduce((acc, c) => acc + c.count, 0)})</option>
            {#each availableCountryCodes as opt}
              <option value={opt.countryCode}>
                {opt.flag} {opt.countryName} ({opt.countryCode}) ({opt.count})
              </option>
            {/each}
          </select>
        </div>
      </div>

      <div class="flex items-center gap-2 self-end sm:self-auto">
        <span class="text-xs text-muted-foreground">Rows per page:</span>
        <select
          value={parsedParams.pageSize}
          onchange={(e) => handlePageSizeChange(parseInt((e.target as HTMLSelectElement).value, 10))}
          class="bg-background border border-input rounded px-2.5 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
        >
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
          <option value={200}>200</option>
          <option value={500}>500</option>
          <option value={1000}>1000 (All)</option>
        </select>
      </div>
    </div>

    <!-- Datewise Filter Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs font-medium text-muted-foreground flex items-center gap-1 mr-1">
          <Calendar class="h-3.5 w-3.5" />
          <span>Created Date:</span>
        </span>
        <Button
          variant={activeDatePreset === 'all' ? 'default' : 'outline'}
          size="sm"
          class="h-7 text-xs px-2.5 rounded-full"
          onclick={() => applyDatePreset('all')}
        >
          All
        </Button>
        <Button
          variant={activeDatePreset === 'today' ? 'default' : 'outline'}
          size="sm"
          class="h-7 text-xs px-2.5 rounded-full"
          onclick={() => applyDatePreset('today')}
        >
          Today
        </Button>
        <Button
          variant={activeDatePreset === 'this_month' ? 'default' : 'outline'}
          size="sm"
          class="h-7 text-xs px-2.5 rounded-full"
          onclick={() => applyDatePreset('this_month')}
        >
          This Month
        </Button>
        <Button
          variant={activeDatePreset === 'last_month' ? 'default' : 'outline'}
          size="sm"
          class="h-7 text-xs px-2.5 rounded-full"
          onclick={() => applyDatePreset('last_month')}
        >
          Last Month
        </Button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-1.5">
          <label for="headsStartDate" class="text-[11px] font-medium text-muted-foreground">From</label>
          <input
            id="headsStartDate"
            type="date"
            value={selectedStartDate}
            onchange={(e) => handleDateRangeUpdate(e.currentTarget.value || undefined, selectedEndDate || undefined)}
            class="h-8 text-xs bg-background border border-input rounded-md px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div class="flex items-center gap-1.5">
          <label for="headsEndDate" class="text-[11px] font-medium text-muted-foreground">To</label>
          <input
            id="headsEndDate"
            type="date"
            value={selectedEndDate}
            onchange={(e) => handleDateRangeUpdate(selectedStartDate || undefined, e.currentTarget.value || undefined)}
            class="h-8 text-xs bg-background border border-input rounded-md px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        {#if selectedStartDate || selectedEndDate}
          <Button
            variant="ghost"
            size="sm"
            class="h-8 text-xs px-2 text-muted-foreground hover:text-foreground gap-1"
            onclick={() => handleDateRangeUpdate(undefined, undefined)}
          >
            <X class="h-3.5 w-3.5" />
            <span>Clear</span>
          </Button>
        {/if}
      </div>
    </div>
  </div>

  {#if error}
    <Alert.Root variant="destructive">
      <ShieldAlert class="h-5 w-5" />
      <Alert.Title>Failed to load customer Heads</Alert.Title>
      <Alert.Description class="mt-2 flex flex-col gap-3">
        <p>{error.detail || error.message || 'An error occurred while communicating with the server.'}</p>
        <Button onclick={handleRetry} variant="outline" size="sm" class="w-fit gap-2">
          <RefreshCw class="h-4 w-4" />
          <span>Retry Loading</span>
        </Button>
      </Alert.Description>
    </Alert.Root>

  {:else if loading && !headsData}
    <!-- Loading Skeletons -->
    <Card>
      <CardContent class="p-0">
        <div class="space-y-4 p-6">
          {#each Array(5) as _}
            <div class="flex items-center gap-4 py-2 border-b border-border last:border-0">
              <Skeleton class="h-5 w-1/4" />
              <Skeleton class="h-5 w-1/4" />
              <Skeleton class="h-5 w-1/6" />
              <Skeleton class="h-5 w-1/12 ml-auto" />
            </div>
          {/each}
        </div>
      </CardContent>
    </Card>

  {:else if !headsData || !headsData.items || headsData.items.length === 0}
    <!-- Empty State -->
    <Card class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center p-12 text-center">
        <User class="h-12 w-12 text-muted-foreground/50 mb-4" />
        <h3 class="text-lg font-semibold text-foreground">No customer records found</h3>
        <p class="text-sm text-muted-foreground mt-1 max-w-sm">
          {#if parsedParams.searchTerm}
            No Heads match your search criteria "{parsedParams.searchTerm}". Try clearing search.
          {:else if parsedParams.startDate || parsedParams.endDate}
            No Heads match the selected date range{activeTab === 'agent' ? ' (date filtering applies to customer heads with creation dates)' : ''}.
          {:else if parsedParams.countryCode}
            No {activeTab === 'agent' ? 'agents' : 'customer Heads'} found for country code {parsedParams.countryCode}.
          {:else}
            You don't have any customer Heads associated with your salesman profile.
          {/if}
        </p>
      </CardContent>
    </Card>

  {:else}
    <!-- Responsive Table -->
    <Card class="overflow-hidden border border-border">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-sm">
          <thead>
            <tr class="bg-muted/40 border-b border-border font-medium text-muted-foreground select-none">
              <th 
                onclick={() => handleSort('lastName')}
                class="px-6 py-4 cursor-pointer hover:bg-muted/80 transition-colors"
                aria-sort={parsedParams.sortBy === 'lastName' ? (parsedParams.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
              >
                <div class="flex items-center gap-1.5">
                  <span>Name</span>
                  {#if parsedParams.sortBy === 'lastName'}
                    {#if parsedParams.sortOrder === 'asc'}
                      <ArrowUp class="h-3.5 w-3.5" />
                    {:else}
                      <ArrowDown class="h-3.5 w-3.5" />
                    {/if}
                  {:else}
                    <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                  {/if}
                </div>
              </th>
              <th class="px-6 py-4">Contact</th>
              <th class="px-6 py-4">Type</th>
              <th 
                onclick={() => handleSort('wallet')}
                class="px-6 py-4 cursor-pointer hover:bg-muted/80 transition-colors text-right"
                aria-sort={parsedParams.sortBy === 'wallet' ? (parsedParams.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
              >
                <div class="flex items-center gap-1.5 justify-end">
                  <span>Balance</span>
                  {#if parsedParams.sortBy === 'wallet'}
                    {#if parsedParams.sortOrder === 'asc'}
                      <ArrowUp class="h-3.5 w-3.5" />
                    {:else}
                      <ArrowDown class="h-3.5 w-3.5" />
                    {/if}
                  {:else}
                    <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                  {/if}
                </div>
              </th>
              <th class="px-6 py-4">Status</th>
              <th
                onclick={() => handleSort('createdAt')}
                class="px-6 py-4 cursor-pointer hover:bg-muted/80 transition-colors"
                aria-sort={parsedParams.sortBy === 'createdAt' ? (parsedParams.sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
              >
                <div class="flex items-center gap-1.5">
                  <span>Created</span>
                  {#if parsedParams.sortBy === 'createdAt'}
                    {#if parsedParams.sortOrder === 'asc'}
                      <ArrowUp class="h-3.5 w-3.5" />
                    {:else}
                      <ArrowDown class="h-3.5 w-3.5" />
                    {/if}
                  {:else}
                    <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                  {/if}
                </div>
              </th>

            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each headsData.items as head (head.id)}
              <tr 
              onclick={() => {
                  const tab = $page.url.searchParams.get('tab');
                  const dest = `/heads/${head.id}?type=${head.type}${tab ? `&tab=${tab}` : ''}`;
                  goto(dest);
                }}

                class="hover:bg-muted/30 cursor-pointer transition-colors group"
              >
                <td class="px-6 py-4 font-semibold text-foreground group-hover:text-green-600 transition-colors">
                  {head.firstName || ''} {head.lastName || ''}
                </td>
                <td class="px-6 py-4 text-muted-foreground text-xs space-y-1">
                  <div class="flex items-center gap-1.5">
                    <Mail class="h-3.5 w-3.5 shrink-0" />
                    <span>{head.email}</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <Phone class="h-3.5 w-3.5 shrink-0" />
                    <span>{head.mobileNo}</span>
                  </div>
                </td>
                <td class="px-6 py-4">
                  <span class="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                    {head.type}
                  </span>
                </td>
                <td class="px-6 py-4 text-right">
                  <CustomerBalanceBadge balance={head.wallet ?? 0} />
                </td>
                <td class="px-6 py-4">
                  <StatusBadge status={head.status} />
                </td>
                <td class="px-6 py-4 text-xs text-muted-foreground whitespace-nowrap font-mono">
                  {head.createdAt ? formatDate(head.createdAt) : '—'}
                </td>

              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pagination Footer -->
      <div class="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-border bg-muted/20 text-xs">
        <span class="text-muted-foreground">
          Showing <strong>{((pageNum - 1) * pageSizeNum) + 1}</strong> to 
          <strong>{Math.min(pageNum * pageSizeNum, headsData.totalCount)}</strong> of 
          <strong>{headsData.totalCount}</strong> records
        </span>

        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2">
            <span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
            <select
              value={parsedParams.pageSize}
              onchange={(e) => handlePageSizeChange(parseInt((e.target as HTMLSelectElement).value, 10))}
              class="bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
              <option value={500}>500</option>
              <option value={1000}>1000 (All)</option>
            </select>
          </div>

          <div class="flex items-center gap-1">
            <Button
              onclick={() => handlePageChange(pageNum - 1)}
              disabled={pageNum <= 1}
              variant="outline"
              size="icon"
              class="h-8 w-8"
            >
              <ChevronLeft class="h-4 w-4" />
            </Button>
            {#each Array(headsData.totalPages) as _, i}
              {#if i + 1 === pageNum || i + 1 === 1 || i + 1 === headsData.totalPages || Math.abs(i + 1 - pageNum) <= 1}
                <Button
                  onclick={() => handlePageChange(i + 1)}
                  variant={pageNum === i + 1 ? 'default' : 'outline'}
                  class="h-8 w-8 text-xs p-0"
                >
                  {i + 1}
                </Button>
              {:else if i === 1 || i + 2 === headsData.totalPages}
                <span class="px-1 text-muted-foreground">...</span>
              {/if}
            {/each}
            <Button
              onclick={() => handlePageChange(pageNum + 1)}
              disabled={pageNum >= headsData.totalPages}
              variant="outline"
              size="icon"
              class="h-8 w-8"
            >
              <ChevronRight class="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  {/if}
</div>


