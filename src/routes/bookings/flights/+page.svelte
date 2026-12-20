<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import { getFlightBookings, type FlightBookingSummary } from '$lib/features/flights/api/flights-api';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent } from '$lib/components/ui/card';
  import * as Alert from '$lib/components/ui/alert';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import { 
    Plus, 
    RefreshCw, 
    ChevronLeft, 
    ChevronRight, 
    FileText, 
    AlertCircle,
    Eye,
    Search,
    X
  } from 'lucide-svelte';

  // Reactively bind query parameters from URL state
  let currentPage = $derived(Number(page.url.searchParams.get('page') || '1'));
  let pageSize = $derived(Number(page.url.searchParams.get('pageSize') || '10'));
  let paymentStatus = $derived(page.url.searchParams.get('paymentStatus') || '');
  let processingStatus = $derived(page.url.searchParams.get('processingStatus') || '');
  let searchTerm = $derived(page.url.searchParams.get('searchTerm') || page.url.searchParams.get('search') || '');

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
      updateFilters({ searchTerm: trimmed || null, search: trimmed || null });
    }, 300);
  }

  function clearSearch() {
    searchInput = '';
    hasPendingSearchDebounce = false;
    lastSyncedSearchTerm = '';
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    updateFilters({ searchTerm: null, search: null });
  }

  let loading = $state(true);
  let error = $state<any>(null);
  let data = $state<{ items: FlightBookingSummary[]; totalCount: number; totalPages: number } | null>(null);

  let abortController: AbortController | null = null;

  async function loadData() {
    if (abortController) {
      abortController.abort();
    }
    abortController = new AbortController();

    loading = true;
    error = null;

    try {
      const response = await getFlightBookings({
        page: currentPage,
        pageSize: pageSize,
        paymentStatus: paymentStatus || undefined,
        processingStatus: processingStatus || undefined,
        searchTerm: searchTerm || undefined
      }, abortController.signal);

      if (!abortController.signal.aborted) {
        data = {
          items: response.items || [],
          totalCount: response.totalCount || 0,
          totalPages: response.totalPages || 1
        };
      }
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

  // Reload when query params change
  $effect(() => {
    loadData();
    return () => {
      if (abortController) {
        abortController.abort();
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
    // Reset page to 1 on filter changes unless page was specified
    if (!('page' in newParams)) {
      url.searchParams.set('page', '1');
    }
    goto(url.toString(), { replaceState: true, keepFocus: true, noScroll: true });
  }

  function handleRowClick(id: number | undefined) {
    if (id === undefined) return;
    goto(`/bookings/flights/${id}`);
  }
</script>

<PageHeader title="Flight Bookings" description="Manage passenger flights, destinations, and ticketing status.">
  <div class="flex items-center gap-2">
    <Button onclick={() => goto('/bookings/flights/new')} variant="default" size="sm" class="gap-1.5" id="btn-create-flight">
      <Plus class="h-4 w-4" />
      <span>Create Booking</span>
    </Button>
    <Button onclick={loadData} variant="outline" size="sm" class="gap-1.5" disabled={loading}>
      <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
      <span>Reload</span>
    </Button>
  </div>
</PageHeader>

<!-- Filter Controls Panel -->
<Card class="mb-6 bg-card">
  <CardContent class="pt-6">
    <div class="flex flex-col sm:flex-row gap-4 items-center justify-between">
      <div class="flex flex-wrap items-center gap-3 w-full">
        <!-- Search Bar -->
        <div class="flex flex-col gap-1 w-full sm:w-72">
          <label for="searchInput" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Search</label>
          <div class="relative w-full">
            <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="searchInput"
              type="text"
              placeholder="Search ref, customer, route, passenger..."
              class="w-full text-xs bg-background border border-border rounded pl-8 pr-8 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
              value={searchInput}
              oninput={handleSearchInput}
            />
            {#if searchInput}
              <button
                type="button"
                onclick={clearSearch}
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs font-bold"
                aria-label="Clear search"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            {/if}
          </div>
        </div>

        <!-- Payment Status Filter -->
        <div class="flex flex-col gap-1 w-full sm:w-44">
          <label for="paymentStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Payment Status</label>
          <select
            id="paymentStatusSelect"
            class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
            value={paymentStatus}
            onchange={(e) => updateFilters({ paymentStatus: e.currentTarget.value })}
          >
            <option value="">All Payments</option>
            <option value="pending">Pending</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <!-- Processing Status Filter -->
        <div class="flex flex-col gap-1 w-full sm:w-44">
          <label for="processingStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Booking Status</label>
          <select
            id="processingStatusSelect"
            class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
            value={processingStatus}
            onchange={(e) => updateFilters({ processingStatus: e.currentTarget.value })}
          >
            <option value="">All Bookings</option>
            <option value="pending">Pending</option>
            <option value="success">Success</option>
            <option value="confirmed">Confirmed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>
    </div>
  </CardContent>
</Card>

{#if error}
  <div class="space-y-6">
    <Alert.Root variant="destructive">
      <AlertCircle class="h-5 w-5" />
      <Alert.Title>Failed to load flight bookings</Alert.Title>
      <Alert.Description class="mt-2 text-sm">
        {error.detail || error.message || 'An unexpected connection failure occurred.'}
      </Alert.Description>
    </Alert.Root>
    <Button onclick={loadData} variant="default" class="w-fit">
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
      <FileText class="h-10 w-10 text-muted-foreground/30" />
      <div>
        <p class="text-sm font-semibold text-muted-foreground">No bookings recorded</p>
        <p class="text-xs text-muted-foreground/70 mt-1">Create a new flight booking to get started.</p>
      </div>
      <Button onclick={() => goto('/bookings/flights/new')} variant="outline" size="sm" class="mt-2">
        Create First Booking
      </Button>
    </div>
  {:else}
    <div class="border border-border rounded-lg overflow-hidden bg-card">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left border-collapse">
          <thead>
            <tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th scope="col" class="px-6 py-4">Booking Ref</th>
              <th scope="col" class="px-6 py-4">Customer</th>
              <th scope="col" class="px-6 py-4">Route</th>
              <th scope="col" class="px-6 py-4">Passengers</th>
              <th scope="col" class="px-6 py-4">Amount</th>
              <th scope="col" class="px-6 py-4">Status</th>
              <th scope="col" class="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each data.items as booking (booking.id)}
              <tr 
                onclick={() => handleRowClick(booking.id)}
                class="hover:bg-muted/30 cursor-pointer transition-colors"
              >
                <!-- Booking Ref, Entry Date & Processing Info -->
                <td class="px-6 py-4">
                  <span class="font-mono text-xs font-semibold text-foreground block">{booking.documentNumber}</span>
                  <span class="text-[11px] text-muted-foreground block font-mono mt-0.5">{formatDateOnly(booking.createdAt)}</span>
                  {#if booking.assignedOperatorName}
                    <div class="mt-1 text-[10px] font-mono">
                      <span class="font-semibold text-primary/90 block">Processing: {booking.assignedOperatorName}</span>
                    </div>
                  {/if}
                </td>
                
                <!-- Customer Head -->
                <td class="px-6 py-4 text-foreground font-medium">
                  {booking.headName || '-'}
                </td>
                
                <!-- Route & Flight Details -->
                <td class="px-6 py-4">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    {#if booking.toLocation?.includes('Round Trip') || booking.toLocation?.includes('⇄')}
                      <span class="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">Round Trip</span>
                    {:else if booking.toLocation?.includes('Connecting')}
                      <span class="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">Connecting</span>
                    {/if}
                    <span class="text-foreground font-mono text-xs font-semibold">{booking.fromLocation} → {booking.toLocation}</span>
                  </div>
                  <div class="flex items-center gap-1.5 mt-1 flex-wrap text-[11px] text-muted-foreground">
                    {#if booking.airlineCompany}
                      <span class="inline-flex items-center text-foreground/80 font-medium">{booking.airlineCompany}</span>
                    {/if}
                    {#if booking.travelDate}
                      {#if booking.airlineCompany}<span class="text-muted-foreground/60">•</span>{/if}
                      <span class="font-mono">{formatDateOnly(booking.travelDate)}</span>
                    {/if}
                    {#if booking.ticketPnr}
                      <span class="text-muted-foreground/60">•</span>
                      <span class="font-mono text-[10px] bg-muted/50 px-1 py-0.2 rounded border border-border/40">PNR: {booking.ticketPnr}</span>
                    {/if}
                  </div>
                </td>

                <!-- Passengers count & names -->
                <td class="px-6 py-4 text-foreground">
                  {#if booking.passengerNames}
                    <span class="font-medium text-xs block text-foreground leading-snug">{booking.passengerNames}</span>
                    <span class="text-[11px] text-muted-foreground block mt-0.5 font-mono">
                      {booking.passengerCount} {booking.passengerCount === 1 ? 'passenger' : 'passengers'}
                    </span>
                  {:else}
                    <span class="font-medium text-xs block text-foreground">
                      {booking.passengerCount} {booking.passengerCount === 1 ? 'passenger' : 'passengers'}
                    </span>
                  {/if}
                </td>
                
                <!-- Amount -->
                <td class="px-6 py-4 font-mono">
                  <MoneyDisplay amount={booking.payableAmount} />
                </td>
                
                <!-- Processing Status -->
                <td class="px-6 py-4">
                  <StatusBadge status={booking.processingStatus} />
                </td>

                <!-- Actions -->
                <td class="px-6 py-4 text-right" onclick={(e) => e.stopPropagation()}>
                  <Button 
                    onclick={() => handleRowClick(booking.id)} 
                    variant="ghost" 
                    size="icon" 
                    class="h-8 w-8 text-muted-foreground hover:text-foreground"
                    aria-label="View Details"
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
          Showing <strong>{data.items.length}</strong> of <strong>{data.totalCount}</strong> bookings
        </span>
        
        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2">
            <span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
            <select
              value={pageSize}
              onchange={(e) => updateFilters({ pageSize: (e.target as HTMLSelectElement).value, page: 1 })}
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

          <div class="flex items-center gap-2">
            <Button 
              onclick={() => updateFilters({ page: currentPage - 1 })}
              disabled={currentPage <= 1}
              variant="outline" 
              size="icon" 
              class="h-8 w-8"
              aria-label="Previous Page"
            >
              <ChevronLeft class="h-4 w-4" />
            </Button>
            
            <span class="font-medium text-foreground px-2">
              Page {currentPage} of {data.totalPages}
            </span>
            
            <Button 
              onclick={() => updateFilters({ page: currentPage + 1 })}
              disabled={currentPage >= data.totalPages}
              variant="outline" 
              size="icon" 
              class="h-8 w-8"
              aria-label="Next Page"
            >
              <ChevronRight class="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  {/if}
{/if}
