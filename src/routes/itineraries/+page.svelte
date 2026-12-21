<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import { formatDateOnly } from '$lib/formatters/date';
  import { lookupHeads as lookupHeadsApi } from '$lib/features/heads/api/heads-api';
  import {
    deleteItinerary,
    downloadItineraryPdf,
    duplicateItinerary,
    getItineraries,
    resolveItineraryImageUrl,
    type ItinerarySummary
  } from '$lib/features/itineraries/api/itinerary-api';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Copy,
    Eye,
    FilePlus,
    Layers,
    MapPin,
    Pencil,
    Plus,
    RefreshCw,
    Route,
    Search,
    Trash2,
    Users,
    X
  } from 'lucide-svelte';

  let activeTab = $state<'itineraries' | 'templates'>('itineraries');
  let searchInput = $state('');
  let committedSearch = $state('');
  let statusFilter = $state<string>('');
  let selectedHeadId = $state<number>(0);
  let currentPage = $state(1);
  const pageSize = 12;

  let headsList = $state<any[]>([]);
  let loadingHeads = $state(false);

  let loading = $state(true);
  let error = $state<string>('');
  let data = $state<{
    items: ItinerarySummary[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  } | null>(null);

  let busyId = $state<number | null>(null);
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let activeFetchController: AbortController | null = null;

  async function loadData(targetPage = currentPage) {
    if (activeFetchController) activeFetchController.abort();
    activeFetchController = new AbortController();

    loading = true;
    error = '';
    try {
      const res = await getItineraries(
        {
          page: targetPage,
          pageSize,
          searchTerm: committedSearch.trim() || undefined,
          status: activeTab === 'itineraries' && statusFilter ? statusFilter : undefined,
          isTemplate: activeTab === 'templates',
          headId: activeTab === 'itineraries' && selectedHeadId > 0 ? selectedHeadId : undefined
        },
        activeFetchController.signal
      );
      data = res;
      currentPage = res.page;
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      error = err?.message || 'Failed to load itineraries.';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadData(1);
    loadingHeads = true;
    lookupHeadsApi('', 1000, 'customer')
      .then((res) => (headsList = res))
      .catch((e) => console.error('Heads load failed:', e))
      .finally(() => (loadingHeads = false));
  });

  function handleSearchInput(val: string) {
    searchInput = val;
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      committedSearch = val;
      currentPage = 1;
      loadData(1);
    }, 320);
  }

  function handleTabChange(tab: 'itineraries' | 'templates') {
    if (activeTab === tab) return;
    activeTab = tab;
    currentPage = 1;
    loadData(1);
  }

  function handleStatusFilter(next: string) {
    statusFilter = statusFilter === next ? '' : next;
    currentPage = 1;
    loadData(1);
  }

  function clearFilters() {
    searchInput = '';
    committedSearch = '';
    statusFilter = '';
    selectedHeadId = 0;
    currentPage = 1;
    loadData(1);
  }

  async function handlePreviewPdf(item: ItinerarySummary) {
    busyId = item.id;
    try {
      const blob = await downloadItineraryPdf(item.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (e: any) {
      error = e?.message || 'Failed to generate PDF.';
    } finally {
      busyId = null;
    }
  }

  async function handleUseTemplateOrClone(item: ItinerarySummary) {
    if (item.isTemplate) {
      goto(`/itineraries/new?templateId=${item.id}`);
      return;
    }
    busyId = item.id;
    try {
      const cloned = await duplicateItinerary(item.id, {
        title: `${item.title} (Copy)`
      });
      goto(`/itineraries/${cloned.id}/edit`);
    } catch (e: any) {
      error = e?.message || 'Failed to duplicate itinerary.';
    } finally {
      busyId = null;
    }
  }

  async function handleDelete(item: ItinerarySummary) {
    if (!confirm(`Delete "${item.title}" (${item.documentNumber})?`)) return;
    busyId = item.id;
    try {
      await deleteItinerary(item.id);
      await loadData(currentPage);
    } catch (e: any) {
      error = e?.message || 'Failed to delete itinerary.';
    } finally {
      busyId = null;
    }
  }

  function statusBadgeClasses(s?: string): string {
    switch ((s || '').toLowerCase()) {
      case 'shared':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
      case 'accepted':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'archived':
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
      default:
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
  }
</script>

<PageHeader
  title="Itinerary Builder"
  description="Design day-by-day travel proposals, share instant branded PDFs & WhatsApp briefs, and reuse package templates."
>
  <div class="flex flex-wrap items-center gap-2">
    <Button variant="outline" size="sm" onclick={() => loadData(currentPage)} disabled={loading} class="gap-1.5 text-xs">
      <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
      <span>Refresh</span>
    </Button>
    <Button size="sm" onclick={() => goto('/itineraries/new')} class="gap-1.5 text-xs shadow-sm">
      <Plus class="h-3.5 w-3.5" />
      <span>New Itinerary</span>
    </Button>
  </div>
</PageHeader>

{#if error}
  <Alert.Root variant="destructive" class="mb-4">
    <AlertCircle class="h-4 w-4" />
    <Alert.Description class="text-xs">{error}</Alert.Description>
  </Alert.Root>
{/if}

<!-- Tabs + Filters -->
<Card class="bg-card mb-6">
  <CardContent class="p-4 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
      <div class="inline-flex rounded-lg bg-muted p-1 border border-border">
        <button
          type="button"
          onclick={() => handleTabChange('itineraries')}
          class="px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 {activeTab === 'itineraries'
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'}"
        >
          <Route class="h-3.5 w-3.5" />
          <span>Client Itineraries</span>
        </button>
        <button
          type="button"
          onclick={() => handleTabChange('templates')}
          class="px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 {activeTab === 'templates'
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'}"
        >
          <Layers class="h-3.5 w-3.5" />
          <span>Package Templates</span>
        </button>
      </div>

      {#if activeTab === 'itineraries'}
        <div class="flex flex-wrap items-center gap-1.5">
          {#each ['Draft', 'Shared', 'Accepted', 'Archived'] as st}
            <button
              type="button"
              onclick={() => handleStatusFilter(st)}
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors {statusFilter === st
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background text-muted-foreground border-border hover:text-foreground'}"
            >
              {st}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
      <div class="{activeTab === 'itineraries' ? 'md:col-span-6' : 'md:col-span-10'} relative">
        <Search class="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          aria-label="Search itineraries"
          value={searchInput}
          oninput={(e) => handleSearchInput((e.currentTarget as HTMLInputElement).value)}
          placeholder="Search by ref #, title, client name, or destination..."
          class="pl-8 text-xs h-9"
        />
      </div>

      {#if activeTab === 'itineraries'}
        <div class="md:col-span-4">
          <HeadSelect
            id="itineraryFilterHead"
            bind:value={selectedHeadId}
            heads={headsList}
            clientType="customer"
            loading={loadingHeads}
            placeholder="Filter by Customer Head..."
            onchange={() => {
              currentPage = 1;
              loadData(1);
            }}
          />
        </div>
      {/if}

      <div class="md:col-span-2 flex justify-end">
        {#if searchInput || statusFilter || selectedHeadId > 0}
          <Button variant="outline" size="sm" onclick={clearFilters} class="w-full gap-1.5 text-xs h-9">
            <X class="h-3.5 w-3.5" />
            <span>Clear</span>
          </Button>
        {/if}
      </div>
    </div>
  </CardContent>
</Card>

<!-- Listing -->
{#if loading && !data}
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {#each [1, 2, 3, 4, 5, 6] as _}
      <Skeleton class="h-52 w-full rounded-xl" />
    {/each}
  </div>
{:else if !data || data.items.length === 0}
  <Card class="bg-card">
    <CardContent class="p-10 text-center space-y-3">
      <Route class="h-10 w-10 text-muted-foreground/50 mx-auto" />
      <div class="text-sm font-semibold text-foreground">
        {activeTab === 'templates' ? 'No package templates found' : 'No itineraries found'}
      </div>
      <p class="text-xs text-muted-foreground max-w-md mx-auto">
        {activeTab === 'templates'
          ? 'Create a reusable package template (e.g., 5D/4N Georgia) to spin up client proposals in seconds.'
          : 'Build your first day-by-day travel itinerary to share branded PDFs or WhatsApp plans with clients.'}
      </p>
      <Button size="sm" onclick={() => goto('/itineraries/new')} class="gap-1.5 text-xs mt-2">
        <Plus class="h-3.5 w-3.5" />
        <span>Create {activeTab === 'templates' ? 'Template' : 'Itinerary'}</span>
      </Button>
    </CardContent>
  </Card>
{:else}
  <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
    {#each data.items as item (item.id)}
      <Card class="bg-card hover:border-primary/40 transition-colors flex flex-col justify-between overflow-hidden">
        {#if item.bannerImageUrl}
          <a href={`/itineraries/${item.id}`} class="block h-32 w-full overflow-hidden border-b border-border bg-muted/20">
            <img
              src={resolveItineraryImageUrl(item.bannerImageUrl)}
              alt={item.title}
              class="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
            />
          </a>
        {/if}
        <CardContent class="p-4 space-y-3 text-xs">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-0.5 min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-[11px] font-semibold text-primary">{item.documentNumber}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border {statusBadgeClasses(item.status)}">
                  {item.isTemplate ? 'Template' : item.status}
                </span>
              </div>
              <a
                href={`/itineraries/${item.id}`}
                class="text-sm font-bold text-foreground hover:text-primary line-clamp-1 block"
              >
                {item.isTemplate && item.templateName ? item.templateName : item.title}
              </a>
            </div>
            <span class="px-2 py-0.5 rounded bg-muted text-foreground font-mono text-[11px] font-semibold shrink-0">
              {item.durationDays}D / {item.nights}N
            </span>
          </div>

          <div class="space-y-1.5 text-[11px] text-muted-foreground">
            {#if !item.isTemplate}
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-foreground truncate">{item.clientName}</span>
                <span class="inline-flex items-center gap-1 shrink-0">
                  <Users class="h-3 w-3" />
                  {item.adultsCount}A{item.childrenCount > 0 ? ` · ${item.childrenCount}C` : ''}
                </span>
              </div>
            {/if}

            {#if item.destinations}
              <div class="flex items-center gap-1.5 truncate">
                <MapPin class="h-3.5 w-3.5 text-primary shrink-0" />
                <span class="truncate">{item.destinations}</span>
              </div>
            {/if}

            <div class="flex items-center justify-between gap-2 pt-0.5">
              <span class="inline-flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5 shrink-0" />
                {item.startDate ? formatDateOnly(item.startDate) : formatDateOnly(item.createdAt)}
              </span>
              {#if item.totalEstimatedPrice != null}
                <span class="font-bold font-mono text-emerald-700 dark:text-emerald-300">
                  {item.currency} <MoneyDisplay amount={item.totalEstimatedPrice} />
                </span>
              {/if}
            </div>
          </div>

          <div class="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-1">
              <Button size="xs" variant="outline" onclick={() => goto(`/itineraries/${item.id}`)}>
                View
              </Button>
              <Button size="xs" variant="outline" onclick={() => goto(`/itineraries/${item.id}/edit`)} class="gap-1">
                <Pencil class="h-3 w-3" />
                <span>Edit</span>
              </Button>
            </div>

            <div class="flex items-center gap-1">
              <Button
                size="xs"
                variant="outline"
                disabled={busyId === item.id}
                onclick={() => handlePreviewPdf(item)}
                title="Preview PDF"
              >
                <Eye class="h-3 w-3 text-primary" />
              </Button>
              <Button
                size="xs"
                variant={item.isTemplate ? 'default' : 'outline'}
                disabled={busyId === item.id}
                onclick={() => handleUseTemplateOrClone(item)}
                class="gap-1"
                title={item.isTemplate ? 'Use Template for Client' : 'Duplicate Itinerary'}
              >
                {#if item.isTemplate}
                  <FilePlus class="h-3 w-3" />
                  <span>Use</span>
                {:else}
                  <Copy class="h-3 w-3" />
                {/if}
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={busyId === item.id}
                onclick={() => handleDelete(item)}
                class="text-destructive hover:text-destructive px-1.5"
                title="Delete"
              >
                <Trash2 class="h-3 w-3" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    {/each}
  </div>

  {#if data.totalPages > 1}
    <div class="mt-6 flex items-center justify-between text-xs text-muted-foreground">
      <span>
        Showing page <strong>{data.page}</strong> of <strong>{data.totalPages}</strong> ({data.totalCount} total)
      </span>
      <div class="flex items-center gap-2">
        <Button
          size="xs"
          variant="outline"
          disabled={currentPage <= 1 || loading}
          onclick={() => loadData(currentPage - 1)}
          class="gap-1"
        >
          <ChevronLeft class="h-3.5 w-3.5" />
          <span>Previous</span>
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={currentPage >= data.totalPages || loading}
          onclick={() => loadData(currentPage + 1)}
          class="gap-1"
        >
          <span>Next</span>
          <ChevronRight class="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  {/if}
{/if}
