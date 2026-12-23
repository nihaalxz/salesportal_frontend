<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { authState } from '$lib/auth/session';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import KpiCard from '$lib/features/dashboard/components/KpiCard.svelte';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import {
    getSystemTrackedVisas,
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
    Bot,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Copy,
    Eye,
    Printer,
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

  // Mobile KPI carousel state
  let carouselEl = $state<HTMLDivElement | null>(null);
  let activeSlide = $state(0);
  const TOTAL_KPI_SLIDES = 4;

  // "Shared to Customer" personal checklist (localStorage, zero DB mutations)
  let sharedMap = $state<Record<string, boolean>>({});
  let copiedId = $state<number | null>(null);
  let copyTimeout: ReturnType<typeof setTimeout> | null = null;

  const storageKey = $derived(
    `tx_sales_system_tracked_shared_v1_${$authState.user?.id ?? 'default'}`
  );

  $effect(() => {
    if (!browser) return;
    try {
      const raw = localStorage.getItem(storageKey);
      sharedMap = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      sharedMap = {};
    }
  });

  function isSharedToCustomer(applicationId: number): boolean {
    return Boolean(sharedMap[String(applicationId)]);
  }

  function toggleSharedToCustomer(applicationId: number) {
    const key = String(applicationId);
    const next = { ...sharedMap, [key]: !sharedMap[key] };
    if (!next[key]) {
      delete next[key];
    }
    sharedMap = next;
    if (browser) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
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

  const totalTracked = $derived(data?.summary.totalTracked ?? 0);
  const approvedCount = $derived(data?.summary.approvedCount ?? 0);
  const printedCount = $derived(data?.summary.printedCount ?? 0);
  const rejectedCount = $derived(data?.summary.rejectedCount ?? 0);
  const sharedPageCount = $derived(
    (data?.items ?? []).filter((item) => Boolean(sharedMap[String(item.applicationId)])).length
  );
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
    deltaText={sharedPageCount > 0 ? `${sharedPageCount} marked shared on page` : 'Auto-verified results'}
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
    title="System Approved"
    subtitle="Incl. Final Printed"
    infoText="Bahrain visas verified as Approved on the eVisa portal (payment required or already printed)."
    tone="emerald"
    variant="bars"
    series={[10, 18, 24, 20, 30, 36, Math.max(10, approvedCount)]}
    deltaText={totalTracked > 0 ? `${Math.round((approvedCount / totalTracked) * 100)}% of tracked` : 'Ready for customer update'}
    deltaDirection={approvedCount > 0 ? 'up' : 'neutral'}
  >
    {#snippet icon()}
      <CheckCircle2 class="h-5 w-5" />
    {/snippet}
    {#snippet value()}
      {approvedCount}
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
    <!-- Mobile Card List View -->
    <div class="md:hidden space-y-3">
      {#each data.items as item (item.applicationId)}
        {@const shared = isSharedToCustomer(item.applicationId)}
        {@const isCopied = copiedId === item.applicationId}
        <Card class="border {shared ? 'border-emerald-500/40 bg-emerald-500/[0.03]' : 'border-border bg-card'}">
          <CardContent class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <button
                type="button"
                onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                class="text-left cursor-pointer"
              >
                <span class="font-mono text-xs font-bold text-primary block">{item.documentNumber}</span>
                <span class="text-sm font-semibold text-foreground block mt-0.5">{item.applicantWithPassports || item.applicantNames}</span>
              </button>
              <StatusBadge status={item.aiGovernmentStatus} />
            </div>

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
                class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none px-2.5 py-1.5 rounded-md border transition-colors {shared
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'}"
              >
                <input
                  type="checkbox"
                  checked={shared}
                  onchange={() => toggleSharedToCustomer(item.applicationId)}
                  class="h-3.5 w-3.5 rounded border-border accent-emerald-600 cursor-pointer"
                />
                <span>{shared ? 'Shared to Customer' : 'Shared to Customer'}</span>
              </label>

              <div class="flex items-center gap-1.5">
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
              <th scope="col" class="px-5 py-4">Shared to Customer</th>
              <th scope="col" class="px-5 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each data.items as item (item.applicationId)}
              {@const shared = isSharedToCustomer(item.applicationId)}
              {@const isCopied = copiedId === item.applicationId}
              <tr
                onclick={() => goto(`/bookings/visas/${item.applicationId}`)}
                class="hover:bg-muted/30 cursor-pointer transition-colors {shared ? 'bg-emerald-500/[0.03]' : ''}"
              >
                <td class="px-5 py-4">
                  <span class="font-mono text-xs font-semibold text-foreground block">{item.documentNumber}</span>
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

                <td class="px-5 py-4" onclick={(e) => e.stopPropagation()}>
                  <label
                    class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none px-2.5 py-1.5 rounded-md border transition-colors {shared
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'}"
                  >
                    <input
                      type="checkbox"
                      checked={shared}
                      onchange={() => toggleSharedToCustomer(item.applicationId)}
                      class="h-3.5 w-3.5 rounded border-border accent-emerald-600 cursor-pointer"
                    />
                    <span>{shared ? 'Shared' : 'Mark Shared'}</span>
                  </label>
                </td>

                <td class="px-5 py-4 text-right whitespace-nowrap" onclick={(e) => e.stopPropagation()}>
                  <div class="inline-flex items-center justify-end gap-1.5">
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
