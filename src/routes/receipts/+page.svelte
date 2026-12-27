<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import { getReceipts } from '$lib/features/receipts/api/receipts-api';
  import { lookupCombinedHeadOptions } from '$lib/features/heads/api/heads-api';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import { 
    Search, 
    ChevronLeft, 
    ChevronRight, 
    CreditCard, 
    ShieldAlert,
    RefreshCw,
    Plus,
    CheckCircle,
    Eye,
    AlertCircle,
    X
  } from 'lucide-svelte';

  let loading = $state(true);
  let error = $state<any>(null);
  let receiptsData = $state<any>(null);
  let searchInput = $state('');
  let lastSyncedSearchTerm = '';
  let headOptions = $state<any[]>([]);
  let loadingHeads = $state(false);

  let abortController: AbortController | null = null;
  let searchDebounceTimer: any;
  let hasPendingSearchDebounce = false;

  $effect(() => {
    return () => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    };
  });

  const pageNum = $derived(parseInt($page.url.searchParams.get('page') || '1', 10));
  const pageSizeNum = $derived(parseInt($page.url.searchParams.get('pageSize') || '10', 10));
  const headIdParam = $derived(Number($page.url.searchParams.get('headId') || '0'));
  const agentIdParam = $derived(Number($page.url.searchParams.get('agentId') || '0'));
  const selectedHeadOptionId = $derived(
    headIdParam > 0 ? headIdParam : agentIdParam > 0 ? -agentIdParam : 0
  );
  const hasActiveFilters = $derived(
    Boolean(searchInput.trim() || headIdParam > 0 || agentIdParam > 0)
  );

  onMount(async () => {
    loadingHeads = true;
    try {
      headOptions = await lookupCombinedHeadOptions();
    } finally {
      loadingHeads = false;
    }
  });

  async function fetchReceipts(urlSearchParams: URLSearchParams) {
    if (abortController) {
      abortController.abort();
    }
    abortController = new AbortController();

    loading = true;
    error = null;

    const page = parseInt(urlSearchParams.get('page') || '1', 10);
    const pageSize = parseInt(urlSearchParams.get('pageSize') || '10', 10);
    const searchTerm = urlSearchParams.get('searchTerm') || undefined;
    const headId = Number(urlSearchParams.get('headId') || '0') || undefined;
    const agentId = Number(urlSearchParams.get('agentId') || '0') || undefined;

    const urlTerm = searchTerm || '';
    if (urlTerm !== lastSyncedSearchTerm) {
      lastSyncedSearchTerm = urlTerm;
      if (!hasPendingSearchDebounce) {
        searchInput = urlTerm;
      }
    }

    try {
      receiptsData = await getReceipts(
        { page, pageSize, searchTerm, headId, agentId },
        abortController.signal
      );
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        error = err;
      }
    } finally {
      if (!abortController.signal.aborted) {
        loading = false;
      }
    }
  }

  function handleHeadFilterChange(optionId: number) {
    const currentParams = new URLSearchParams($page.url.searchParams);
    currentParams.delete('headId');
    currentParams.delete('agentId');
    if (optionId > 0) {
      currentParams.set('headId', String(optionId));
    } else if (optionId < 0) {
      currentParams.set('agentId', String(Math.abs(optionId)));
    }
    currentParams.set('page', '1');
    goto(`?${currentParams.toString()}`, { keepFocus: true });
  }

  function clearAllFilters() {
    searchInput = '';
    hasPendingSearchDebounce = false;
    lastSyncedSearchTerm = '';
    clearTimeout(searchDebounceTimer);
    goto('/receipts', { replaceState: true, keepFocus: true, noScroll: true });
  }

  function handleSearchInput(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    searchInput = value;
    hasPendingSearchDebounce = true;

    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      hasPendingSearchDebounce = false;
      const trimmed = value.trim();
      lastSyncedSearchTerm = trimmed;
      const currentParams = new URLSearchParams($page.url.searchParams);
      if (trimmed) {
        currentParams.set('searchTerm', trimmed);
      } else {
        currentParams.delete('searchTerm');
      }
      currentParams.set('page', '1');
      goto(`?${currentParams.toString()}`, { replaceState: true, keepFocus: true, noScroll: true });
    }, 300);
  }

  function handlePageChange(newPage: number) {
    const currentParams = new URLSearchParams($page.url.searchParams);
    currentParams.set('page', String(newPage));
    goto(`?${currentParams.toString()}`, { keepFocus: true });
  }

  function handlePageSizeChange(newSize: number) {
    const currentParams = new URLSearchParams($page.url.searchParams);
    currentParams.set('pageSize', String(newSize));
    currentParams.set('page', '1');
    goto(`?${currentParams.toString()}`, { keepFocus: true });
  }

  $effect(() => {
    fetchReceipts($page.url.searchParams);
    return () => {
      if (abortController) {
        abortController.abort();
      }
    };
  });
</script>

<PageHeader title="Receipts history" description="View payments received and balance allocations.">
  <Button onclick={() => goto('/receipts/new')} class="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground">
    <Plus class="h-4 w-4" />
    <span>New Receipt</span>
  </Button>
</PageHeader>

<div class="space-y-6">
  <!-- Search & Head Filter -->
  <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
    <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
      <div class="relative w-full sm:max-w-sm">
        <Search class="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={searchInput}
          oninput={handleSearchInput}
          placeholder="Search by Document Ref, receipts or customer heads..."
          class="pl-9 h-10"
        />
      </div>

      <div class="w-full sm:w-72">
        <HeadSelect
          id="receiptsHeadFilter"
          value={selectedHeadOptionId}
          heads={headOptions}
          clientType="combined"
          loading={loadingHeads}
          placeholder="All Heads & Agents"
          onchange={(id) => handleHeadFilterChange(id)}
        />
      </div>

      {#if hasActiveFilters}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onclick={clearAllFilters}
          class="h-10 gap-1.5 text-muted-foreground hover:text-foreground shrink-0 self-start sm:self-auto"
        >
          <X class="h-4 w-4" />
          <span>Clear Filters</span>
        </Button>
      {/if}
    </div>
  </div>

  {#if error}
    <Alert.Root variant="destructive">
      <ShieldAlert class="h-5 w-5" />
      <Alert.Title>Failed to load receipts</Alert.Title>
      <Alert.Description class="mt-2 flex flex-col gap-3">
        <p>{error.detail || error.message || 'An error occurred while communicating with the server.'}</p>
        <Button onclick={() => fetchReceipts($page.url.searchParams)} variant="outline" size="sm" class="w-fit gap-2">
          <RefreshCw class="h-4 w-4" />
          <span>Retry Loading</span>
        </Button>
      </Alert.Description>
    </Alert.Root>

  {:else if loading && !receiptsData}
    <div class="space-y-4">
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-10 w-full" />
    </div>

  {:else if !receiptsData || receiptsData.items.length === 0}
    <Card class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center p-12 text-center">
        <CreditCard class="h-12 w-12 text-muted-foreground/50 mb-4" />
        <h3 class="text-lg font-semibold text-foreground">No receipts found</h3>
        <p class="text-sm text-muted-foreground mt-1 max-w-sm">
          {#if hasActiveFilters}
            No payment receipts match your active search or head filter.
          {:else}
            You have no payment receipts logged in the system. Create a new receipt to record a payment.
          {/if}
        </p>
        {#if hasActiveFilters}
          <Button onclick={clearAllFilters} variant="outline" class="mt-4 gap-1.5" size="sm">
            <X class="h-4 w-4" />
            <span>Clear Filters</span>
          </Button>
        {:else}
          <Button onclick={() => goto('/receipts/new')} class="mt-4 gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground" size="sm">
            <Plus class="h-4 w-4" />
            <span>New Receipt</span>
          </Button>
        {/if}
      </CardContent>
    </Card>

  {:else}
    <Card class="overflow-hidden border border-border bg-card shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-sm">
          <thead>
            <tr class="bg-muted/40 border-b border-border font-medium text-muted-foreground">
              <th class="px-6 py-4">Receipt ID</th>
              <th class="px-6 py-4">Date</th>
              <th class="px-6 py-4">Customer Head</th>
              <th class="px-6 py-4 text-right">Amount</th>
              <th class="px-6 py-4">Method</th>
              <th class="px-6 py-4">Status</th>
              <th class="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each receiptsData.items as r (r.id)}
              <tr class="hover:bg-muted/20">
                <td class="px-6 py-4">
                  <span class="font-mono text-xs font-semibold text-foreground block">{r.documentNumber || r.receiptId}</span>
                  <span class="text-[11px] text-muted-foreground block font-mono mt-0.5">{formatDateOnly(r.createdAt)}</span>
                </td>
                <td class="px-6 py-4 text-xs text-muted-foreground font-mono">
                  {formatDateOnly(r.createdAt)}
                </td>
                <td class="px-6 py-4 text-foreground font-medium">
                  {r.headName || 'General Account'}
                </td>
                <td class="px-6 py-4 text-right font-medium font-mono text-foreground">
                  <MoneyDisplay amount={r.amount} currency="BHD" />
                </td>
                <td class="px-6 py-4">
                  <span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-muted text-foreground border border-border capitalize">
                    {r.paymentMode}
                  </span>
                </td>
                <td class="px-6 py-4">
                  <StatusBadge status={r.status} />
                </td>
                <td class="px-6 py-4 text-right">
                  <div class="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" class="h-8 gap-1" onclick={() => goto(`/receipts/${r.id}`)}>
                      <Eye class="h-3.5 w-3.5" />
                      <span>Details</span>
                    </Button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>

    <!-- Pagination Footer -->
    <div class="flex flex-col sm:flex-row items-center justify-between gap-4 bg-muted/20 border border-border rounded-lg px-6 py-4 text-xs mt-6">
      <span class="text-muted-foreground">
        Page <strong>{pageNum}</strong> of <strong>{receiptsData.totalPages}</strong> ({receiptsData.totalCount} receipts)
      </span>
      <div class="flex items-center gap-4">
        <div class="flex items-center gap-2">
          <span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
          <select
            value={pageSizeNum}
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
            size="sm"
            class="h-8 gap-1"
          >
            <ChevronLeft class="h-4 w-4" />
            <span>Previous</span>
          </Button>
          <Button
            onclick={() => handlePageChange(pageNum + 1)}
            disabled={pageNum >= receiptsData.totalPages}
            variant="outline"
            size="sm"
            class="h-8 gap-1"
          >
            <span>Next</span>
            <ChevronRight class="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  {/if}
</div>
