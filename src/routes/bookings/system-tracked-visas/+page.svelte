<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import {
    getSystemTrackedVisas,
    type SystemTrackedVisaListResponse
  } from '$lib/features/visas/api/visas-api';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    Bot,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    RefreshCw,
    Search,
    XCircle
  } from 'lucide-svelte';

  let currentPage = $derived(Number(page.url.searchParams.get('page') || '1'));
  let pageSize = $derived(Number(page.url.searchParams.get('pageSize') || '20'));
  let statusFilter = $derived(page.url.searchParams.get('status') || '');
  let searchTerm = $derived(page.url.searchParams.get('searchTerm') || '');

  let searchInput = $state(page.url.searchParams.get('searchTerm') || '');
  let loading = $state(true);
  let error = $state<any>(null);
  let data = $state<SystemTrackedVisaListResponse | null>(null);
  let abortController: AbortController | null = null;

  function updateFilters(updates: Record<string, string | number | undefined>) {
    const params = new URLSearchParams(page.url.searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined && val !== '') params.set(key, String(val));
      else params.delete(key);
    }
    if (!('page' in updates)) params.set('page', '1');
    goto(`?${params.toString()}`, { keepFocus: true, noScroll: true });
  }

  async function loadData() {
    if (abortController) abortController.abort();
    abortController = new AbortController();

    loading = true;
    error = null;
    try {
      const res = await getSystemTrackedVisas(
        {
          aiStatus: statusFilter || undefined,
          searchTerm: searchTerm || undefined,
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
    void statusFilter;
    void searchTerm;
    void loadData();
    return () => {
      if (abortController) abortController.abort();
    };
  });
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

<!-- KPI Summary Strip -->
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
  <Card class="bg-card border-border">
    <CardContent class="p-4 flex items-center justify-between">
      <div>
        <span class="text-xs text-muted-foreground font-medium block">System Tracked (Bahrain)</span>
        <span class="text-2xl font-bold text-foreground mt-1 block">{data?.summary.totalTracked ?? 0}</span>
      </div>
      <div class="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
        <Bot class="h-5 w-5" />
      </div>
    </CardContent>
  </Card>

  <Card class="bg-card border-emerald-500/30">
    <CardContent class="p-4 flex items-center justify-between">
      <div>
        <span class="text-xs text-emerald-700 dark:text-emerald-300 font-medium block">System Approved (incl. Printed)</span>
        <span class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">{data?.summary.approvedCount ?? 0}</span>
      </div>
      <div class="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
        <CheckCircle2 class="h-5 w-5" />
      </div>
    </CardContent>
  </Card>

  <Card class="bg-card border-teal-500/30">
    <CardContent class="p-4 flex items-center justify-between">
      <div>
        <span class="text-xs text-teal-700 dark:text-teal-300 font-medium block">Final Printed</span>
        <span class="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1 block">{data?.summary.printedCount ?? 0}</span>
      </div>
      <div class="h-10 w-10 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
        <CheckCircle2 class="h-5 w-5" />
      </div>
    </CardContent>
  </Card>

  <Card class="bg-card border-rose-500/30">
    <CardContent class="p-4 flex items-center justify-between">
      <div>
        <span class="text-xs text-rose-700 dark:text-rose-300 font-medium block">System Rejected</span>
        <span class="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 block">{data?.summary.rejectedCount ?? 0}</span>
      </div>
      <div class="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
        <XCircle class="h-5 w-5" />
      </div>
    </CardContent>
  </Card>
</div>

<!-- Filters -->
<Card class="bg-card border-border mb-6">
  <CardContent class="p-4">
    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
      <div class="md:col-span-6 space-y-1">
        <label for="systemTrackedSearch" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Search</label>
        <div class="relative">
          <Search class="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="systemTrackedSearch"
            type="text"
            placeholder="Search Document No., Head, Applicant, or Visa Package..."
            value={searchInput}
            oninput={(e) => handleSearchInput(e.currentTarget.value)}
            class="w-full text-xs bg-background border border-border rounded pl-9 pr-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
        </div>
      </div>

      <div class="md:col-span-3 space-y-1">
        <label for="systemStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">System Checked Result</label>
        <select
          id="systemStatusSelect"
          value={statusFilter}
          onchange={(e) => updateFilters({ status: e.currentTarget.value })}
          class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
        >
          <option value="">Approved, Printed &amp; Rejected</option>
          <option value="Approved">Approved Only</option>
          <option value="Printed">Printed Only</option>
          <option value="Rejected">Rejected Only</option>
        </select>
      </div>

      <div class="md:col-span-3 flex justify-end gap-2">
        {#if statusFilter || searchTerm}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onclick={() => {
              searchInput = '';
              updateFilters({ status: undefined, searchTerm: undefined });
            }}
            class="text-xs cursor-pointer"
          >
            Clear Filters
          </Button>
        {/if}
      </div>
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
        <p class="text-sm font-semibold text-muted-foreground">No system-checked Approved, Printed, or Rejected Bahrain visas found</p>
        <p class="text-xs text-muted-foreground/70 mt-1">
          Bahrain visas checked automatically by the system will appear here once Approved, Printed, or Rejected.
        </p>
      </div>
    </div>
  {:else}
    <div class="border border-border rounded-lg overflow-hidden bg-card">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left border-collapse">
          <thead>
            <tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th scope="col" class="px-6 py-4">Document Number</th>
              <th scope="col" class="px-6 py-4">Head</th>
              <th scope="col" class="px-6 py-4">Applicant Name</th>
              <th scope="col" class="px-6 py-4">Visa Package</th>
              <th scope="col" class="px-6 py-4">Checked by System</th>
              <th scope="col" class="px-6 py-4 text-right">View</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each data.items as item (item.applicationId)}
              <tr
                onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                class="hover:bg-muted/30 cursor-pointer transition-colors"
              >
                <td class="px-6 py-4">
                  <span class="font-mono text-xs font-semibold text-foreground block">{item.documentNumber}</span>
                  {#if item.createdAtUtc}
                    <span class="text-[11px] text-muted-foreground font-mono block mt-0.5">{formatDateOnly(item.createdAtUtc)}</span>
                  {/if}
                </td>

                <td class="px-6 py-4 text-foreground font-medium">
                  <div>{item.headName}</div>
                  <span class="text-[10px] uppercase tracking-wider text-muted-foreground">{item.clientType}</span>
                </td>

                <td class="px-6 py-4 text-foreground">
                  <span class="font-medium">{item.applicantNames}</span>
                  {#if item.applicantCount > 1}
                    <Badge variant="outline" class="ml-1.5 text-[10px]">{item.applicantCount} applicants</Badge>
                  {/if}
                </td>

                <td class="px-6 py-4 text-foreground font-medium">
                  {item.visaPackageName || '-'}
                </td>

                <td class="px-6 py-4">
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

                <td class="px-6 py-4 text-right" onclick={(e) => e.stopPropagation()}>
                  <Button
                    onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                    variant="ghost"
                    size="icon"
                    class="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="View Visa Details"
                  >
                    <Eye class="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      {#if data.totalPages > 1}
        <div class="px-6 py-3 border-t border-border bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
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
    </div>
  {/if}
{/if}
