<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import FollowUpModal from '$lib/features/leads/components/FollowUpModal.svelte';
  import {
    getLeads,
    createLead,
    updateLead,
    updateLeadStage,
    getReminderState,
    formatWhatsAppUrl,
    formatTelHref,
    PIPELINE_STAGES,
    LEAD_PRIORITIES,
    type LeadSummary
  } from '$lib/features/leads/api/leads-api';
  import { formatDateOnly } from '$lib/formatters/date';
  import { formatMoney } from '$lib/formatters/money';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    Search,
    ChevronLeft,
    ChevronRight,
    User,
    Mail,
    Phone,
    ShieldAlert,
    RefreshCw,
    Edit2,
    Plus,
    Calendar,
    CheckCircle2,
    Eye,
    Columns3,
    List,
    Flame,
    MessageSquare,
    Clock,
    X
  } from 'lucide-svelte';

  let loading = $state(true);
  let error = $state<any>(null);
  let leadsData = $state<{ items: LeadSummary[]; page: number; pageSize: number; totalCount: number; totalPages: number } | null>(null);
  let searchInput = $state('');
  let lastSyncedSearchTerm = '';
  let viewMode = $state<'table' | 'board'>('table');
  let banner = $state('');

  let abortController: AbortController | null = null;
  let searchDebounceTimer: any;
  let hasPendingSearchDebounce = false;

  $effect(() => {
    return () => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    };
  });

  // URL state derivation
  const pageNum = $derived(parseInt($page.url.searchParams.get('page') || '1', 10));
  const pageSizeNum = $derived(parseInt($page.url.searchParams.get('pageSize') || '20', 10));
  const statusFilter = $derived($page.url.searchParams.get('status') || '');
  const priorityFilter = $derived($page.url.searchParams.get('priority') || '');
  const sourceFilter = $derived($page.url.searchParams.get('leadSource') || '');
  const reminderFilter = $derived($page.url.searchParams.get('reminderFilter') || '');
  const sortByFilter = $derived($page.url.searchParams.get('sortBy') || 'createdAt');

  // Form Modal State
  let showCreateDialog = $state(false);
  let showEditDialog = $state(false);
  let selectedLeadToEdit = $state<LeadSummary | null>(null);

  let showFollowUpModal = $state(false);
  let selectedLeadForFollowUp = $state<LeadSummary | null>(null);

  let formName = $state('');
  let formCountryCode = $state('+973');
  let formMobileNo = $state('');
  let formEmail = $state('');
  let formServices = $state<string[]>([]);
  let formLeadSourceSelect = $state('Instagram');
  let formCustomLeadSource = $state('');
  let formDescription = $state('');
  let formReminderDate = $state('');
  let formStatus = $state('Pending');
  let formPriority = $state('Warm');
  let formEstimatedValue = $state('');
  let formLostReason = $state('');
  let formNextActionNote = $state('');

  let submitting = $state(false);
  let submitError = $state<string | null>(null);
  let validationErrors = $state<Record<string, string[]>>({});

  // Board drag state
  let draggingLeadId = $state<number | null>(null);
  let movingStageId = $state<number | null>(null);

  const AVAILABLE_SERVICES = [
    'Flights',
    'Visa Services',
    'Holiday Packages',
    'VFS Service',
    'Hotel Booking',
    'Transportation',
    'Other Services'
  ];

  const LEAD_SOURCES = [
    'Instagram',
    'Facebook',
    'WhatsApp',
    'Texas CRM',
    'Website',
    'Others'
  ];

  const hasActiveFilters = $derived(
    Boolean(searchInput.trim() || statusFilter || priorityFilter || sourceFilter || reminderFilter)
  );

  const dueCountInPage = $derived(
    (leadsData?.items ?? []).filter((l) => {
      const st = getReminderState(l.reminderDate, l.status);
      return st === 'overdue' || st === 'today';
    }).length
  );

  async function fetchLeads(urlSearchParams: URLSearchParams) {
    if (abortController) {
      abortController.abort();
    }
    abortController = new AbortController();

    loading = true;
    error = null;

    const p = viewMode === 'board' ? 1 : parseInt(urlSearchParams.get('page') || '1', 10);
    const ps = viewMode === 'board' ? 200 : parseInt(urlSearchParams.get('pageSize') || '20', 10);
    const searchTerm = urlSearchParams.get('searchTerm') || undefined;
    const status = viewMode === 'board' ? undefined : (urlSearchParams.get('status') || undefined);
    const priority = urlSearchParams.get('priority') || undefined;
    const leadSource = urlSearchParams.get('leadSource') || undefined;
    const rf = urlSearchParams.get('reminderFilter') || undefined;
    const sortBy = urlSearchParams.get('sortBy') || 'createdAt';

    const urlTerm = searchTerm || '';
    if (urlTerm !== lastSyncedSearchTerm) {
      lastSyncedSearchTerm = urlTerm;
      if (!hasPendingSearchDebounce) {
        searchInput = urlTerm;
      }
    }

    try {
      leadsData = await getLeads(
        {
          page: p,
          pageSize: ps,
          searchTerm,
          status,
          priority,
          leadSource,
          reminderFilter: rf,
          sortBy,
          sortOrder: sortBy === 'reminderDate' || sortBy === 'name' ? 'asc' : 'desc'
        },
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

  function updateUrlParams(updates: Record<string, string | null>, resetPage = true) {
    const currentParams = new URLSearchParams($page.url.searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (v && v.trim()) {
        currentParams.set(k, v.trim());
      } else {
        currentParams.delete(k);
      }
    }
    if (resetPage) currentParams.set('page', '1');
    goto(`?${currentParams.toString()}`, { replaceState: true, keepFocus: true, noScroll: true });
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
      updateUrlParams({ searchTerm: trimmed || null });
    }, 300);
  }

  function resetAllFilters() {
    searchInput = '';
    hasPendingSearchDebounce = false;
    lastSyncedSearchTerm = '';
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    goto('/leads', { replaceState: true, keepFocus: true, noScroll: true });
  }

  function openCreateDialog() {
    formName = '';
    formCountryCode = '+973';
    formMobileNo = '';
    formEmail = '';
    formServices = [];
    formLeadSourceSelect = 'Instagram';
    formCustomLeadSource = '';
    formDescription = '';
    formReminderDate = '';
    formStatus = 'Pending';
    formPriority = 'Warm';
    formEstimatedValue = '';
    formLostReason = '';
    formNextActionNote = '';
    submitError = null;
    validationErrors = {};
    showCreateDialog = true;
  }

  function openEditDialog(lead: any) {
    selectedLeadToEdit = lead;
    formName = lead.name || '';
    formCountryCode = lead.countryCode || '+973';
    formMobileNo = lead.mobileNo || '';
    formEmail = lead.email || '';
    formStatus = lead.status || 'Pending';
    formPriority = lead.priority || 'Warm';
    formEstimatedValue = lead.estimatedValue != null ? String(lead.estimatedValue) : '';
    formLostReason = lead.lostReason || '';
    formNextActionNote = lead.nextActionNote || '';
    formDescription = lead.description || '';
    formReminderDate = lead.reminderDate ? toLocalDatetimeValue(lead.reminderDate) : '';
    submitError = null;
    validationErrors = {};

    try {
      formServices = JSON.parse(lead.services || '[]');
    } catch {
      formServices = [];
    }

    const sourceStr = lead.leadSource || 'Instagram';
    if (LEAD_SOURCES.includes(sourceStr)) {
      formLeadSourceSelect = sourceStr;
      formCustomLeadSource = '';
    } else {
      formLeadSourceSelect = 'Others';
      formCustomLeadSource = sourceStr;
    }

    showEditDialog = true;
  }

  function toLocalDatetimeValue(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  function toggleService(service: string) {
    if (formServices.includes(service)) {
      formServices = formServices.filter((s) => s !== service);
    } else {
      formServices = [...formServices, service];
    }
  }

  async function handleCreateLead(e: SubmitEvent) {
    e.preventDefault();
    submitting = true;
    submitError = null;
    validationErrors = {};

    const source = formLeadSourceSelect === 'Others' ? formCustomLeadSource.trim() : formLeadSourceSelect;
    const estVal = formEstimatedValue.trim() ? Number(formEstimatedValue) : null;

    const payload = {
      name: formName,
      countryCode: formCountryCode,
      mobileNo: formMobileNo,
      email: formEmail.trim() || null,
      services: formServices,
      leadSource: source,
      description: formDescription || null,
      reminderDate: formReminderDate ? new Date(formReminderDate).toISOString() : null,
      priority: formPriority,
      estimatedValue: estVal,
      nextActionNote: formNextActionNote.trim() || null
    };

    try {
      await createLead(payload);
      showCreateDialog = false;
      banner = `Lead "${formName}" created.`;
      await fetchLeads($page.url.searchParams);
    } catch (err: any) {
      if (err.status === 422 && err.errors) {
        validationErrors = err.errors;
      } else {
        submitError = err.detail || err.message || 'Failed to create lead.';
      }
    } finally {
      submitting = false;
    }
  }

  async function handleEditLead(e: SubmitEvent) {
    e.preventDefault();
    if (!selectedLeadToEdit) return;
    submitting = true;
    submitError = null;
    validationErrors = {};

    const source = formLeadSourceSelect === 'Others' ? formCustomLeadSource.trim() : formLeadSourceSelect;
    const estVal = formEstimatedValue.trim() ? Number(formEstimatedValue) : null;

    const payload = {
      name: formName,
      status: formStatus,
      countryCode: formCountryCode,
      mobileNo: formMobileNo,
      email: formEmail.trim() || null,
      services: formServices,
      leadSource: source,
      description: formDescription || null,
      reminderDate: formReminderDate ? new Date(formReminderDate).toISOString() : null,
      priority: formPriority,
      estimatedValue: estVal,
      lostReason: formLostReason.trim() || null,
      nextActionNote: formNextActionNote.trim() || null
    };

    try {
      await updateLead(selectedLeadToEdit.id, payload);
      showEditDialog = false;
      banner = `Lead "${formName}" updated.`;
      await fetchLeads($page.url.searchParams);
    } catch (err: any) {
      if (err.status === 422 && err.errors) {
        validationErrors = err.errors;
      } else {
        submitError = err.detail || err.message || 'Failed to update lead.';
      }
    } finally {
      submitting = false;
    }
  }

  async function handleQuickStageMove(leadId: number, targetStatus: string) {
    movingStageId = leadId;
    try {
      await updateLeadStage(leadId, { status: targetStatus });
      banner = `Lead moved to "${targetStatus}".`;
      await fetchLeads($page.url.searchParams);
    } catch (err: any) {
      error = err;
    } finally {
      movingStageId = null;
      draggingLeadId = null;
    }
  }

  $effect(() => {
    const _mode = viewMode;
    fetchLeads($page.url.searchParams);
    return () => {
      if (abortController) {
        abortController.abort();
      }
    };
  });

  function formatServicesDisplay(servicesJson: string | null | undefined) {
    try {
      const arr = JSON.parse(servicesJson || '[]');
      return Array.isArray(arr) ? arr.join(', ') || 'None' : String(arr || 'None');
    } catch {
      return servicesJson || 'None';
    }
  }

  function getPriorityBadgeClass(priority?: string | null): string {
    switch ((priority || 'Warm').toLowerCase()) {
      case 'hot':
        return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40';
      case 'cold':
        return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40';
    }
  }

  function getLeadsForStage(stage: string): LeadSummary[] {
    const items = leadsData?.items ?? [];
    return items.filter((l) => (l.status || 'Pending').toLowerCase() === stage.toLowerCase());
  }

  function getStageValueSum(stage: string): number {
    return getLeadsForStage(stage).reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0);
  }
</script>

<PageHeader title="Leads CRM" description="Follow up on inquiries, track pipeline stages, and convert prospects into customers.">
  <div class="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 h-8 whitespace-nowrap shrink-0">
    <button
      type="button"
      onclick={() => (viewMode = 'table')}
      class="inline-flex items-center gap-1.5 px-2.5 h-full rounded-md text-xs font-semibold cursor-pointer transition-colors {viewMode === 'table'
        ? 'bg-background text-foreground shadow-xs'
        : 'text-muted-foreground hover:text-foreground'}"
    >
      <List class="h-3.5 w-3.5 shrink-0" />
      <span>Table</span>
    </button>
    <button
      type="button"
      onclick={() => (viewMode = 'board')}
      class="inline-flex items-center gap-1.5 px-2.5 h-full rounded-md text-xs font-semibold cursor-pointer transition-colors {viewMode === 'board'
        ? 'bg-background text-foreground shadow-xs'
        : 'text-muted-foreground hover:text-foreground'}"
    >
      <Columns3 class="h-3.5 w-3.5 shrink-0" />
      <span>Pipeline Board</span>
    </button>
  </div>

  <Button onclick={() => fetchLeads($page.url.searchParams)} variant="outline" size="default" class="gap-1.5 whitespace-nowrap shrink-0" disabled={loading}>
    <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
    <span>Reload</span>
  </Button>

  <Button onclick={openCreateDialog} size="default" class="gap-1.5 whitespace-nowrap shrink-0">
    <Plus class="h-4 w-4" />
    <span>Create Lead</span>
  </Button>
</PageHeader>

<div class="space-y-5">
  {#if banner}
    <div class="rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40 px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
      <span>{banner}</span>
      <button type="button" onclick={() => (banner = '')} class="text-xs font-bold cursor-pointer">✕</button>
    </div>
  {/if}

  <!-- Quick CRM Filter Chips -->
  <div class="flex flex-wrap items-center gap-2">
    <button
      type="button"
      onclick={resetAllFilters}
      class="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors {!hasActiveFilters
        ? 'bg-primary text-primary-foreground border-primary'
        : 'bg-card text-muted-foreground border-border hover:text-foreground'}"
    >
      All Leads
    </button>

    <button
      type="button"
      onclick={() => updateUrlParams({ reminderFilter: reminderFilter === 'due_or_overdue' ? null : 'due_or_overdue' })}
      class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors {reminderFilter === 'due_or_overdue'
        ? 'bg-red-600 text-white border-red-600'
        : 'bg-card text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/30'}"
    >
      <Clock class="h-3.5 w-3.5" />
      <span>Due / Overdue</span>
      {#if dueCountInPage > 0}
        <span class="px-1.5 py-0.2 rounded-full text-[10px] font-bold {reminderFilter === 'due_or_overdue' ? 'bg-white/20 text-white' : 'bg-red-600 text-white'}">
          {dueCountInPage}
        </span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => updateUrlParams({ priority: priorityFilter === 'Hot' ? null : 'Hot' })}
      class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors {priorityFilter === 'Hot'
        ? 'bg-primary text-primary-foreground border-primary'
        : 'bg-card text-muted-foreground border-border hover:text-foreground'}"
    >
      <Flame class="h-3.5 w-3.5 text-red-500" />
      <span>Hot Leads</span>
    </button>

    {#if viewMode === 'table'}
      {#each PIPELINE_STAGES as st}
        <button
          type="button"
          onclick={() => updateUrlParams({ status: statusFilter === st.value ? null : st.value })}
          class="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors {statusFilter === st.value
            ? 'bg-primary text-primary-foreground border-primary'
            : 'bg-card text-muted-foreground border-border hover:text-foreground'}"
        >
          {st.label}
        </button>
      {/each}
    {/if}
  </div>

  <!-- Search & Dropdown Filters -->
  <Card class="bg-card">
    <CardContent class="p-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div class="lg:col-span-4 space-y-1">
          <label for="leadSearchInput" class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Search</label>
          <div class="relative">
            <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="leadSearchInput"
              type="text"
              value={searchInput}
              oninput={handleSearchInput}
              placeholder="Search name, mobile, email, description..."
              class="w-full h-9 text-xs bg-background border border-border rounded pl-8 pr-8 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
            {#if searchInput}
              <button
                type="button"
                onclick={() => { searchInput = ''; hasPendingSearchDebounce = false; lastSyncedSearchTerm = ''; if (searchDebounceTimer) clearTimeout(searchDebounceTimer); updateUrlParams({ searchTerm: null }); }}
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            {/if}
          </div>
        </div>

        <div class="lg:col-span-2 space-y-1">
          <label for="leadStageFilter" class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Stage</label>
          <select
            id="leadStageFilter"
            value={statusFilter}
            onchange={(e) => updateUrlParams({ status: e.currentTarget.value || null })}
            class="w-full h-9 text-xs bg-background border border-border rounded px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
          >
            <option value="">All Stages</option>
            {#each PIPELINE_STAGES as s}
              <option value={s.value}>{s.label}</option>
            {/each}
          </select>
        </div>

        <div class="lg:col-span-2 space-y-1">
          <label for="leadPriorityFilter" class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Priority</label>
          <select
            id="leadPriorityFilter"
            value={priorityFilter}
            onchange={(e) => updateUrlParams({ priority: e.currentTarget.value || null })}
            class="w-full h-9 text-xs bg-background border border-border rounded px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
          >
            <option value="">All Priorities</option>
            {#each LEAD_PRIORITIES as p}
              <option value={p}>{p}</option>
            {/each}
          </select>
        </div>

        <div class="lg:col-span-2 space-y-1">
          <label for="leadSourceFilter" class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Source</label>
          <select
            id="leadSourceFilter"
            value={sourceFilter}
            onchange={(e) => updateUrlParams({ leadSource: e.currentTarget.value || null })}
            class="w-full h-9 text-xs bg-background border border-border rounded px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
          >
            <option value="">All Sources</option>
            {#each LEAD_SOURCES as src}
              <option value={src}>{src}</option>
            {/each}
          </select>
        </div>

        <div class="lg:col-span-2 flex items-end gap-2">
          <div class="flex-1 space-y-1">
            <label for="leadSortByFilter" class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Sort By</label>
            <select
              id="leadSortByFilter"
              value={sortByFilter}
              onchange={(e) => updateUrlParams({ sortBy: e.currentTarget.value })}
              class="w-full h-9 text-xs bg-background border border-border rounded px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
            >
              <option value="createdAt">Newest First</option>
              <option value="reminderDate">Reminder Date</option>
              <option value="lastFollowedUpAt">Last Follow-Up</option>
              <option value="estimatedValue">Est. Value</option>
              <option value="name">Name</option>
            </select>
          </div>

          {#if hasActiveFilters}
            <Button onclick={resetAllFilters} variant="outline" size="sm" class="h-9">Reset</Button>
          {/if}
        </div>
      </div>
    </CardContent>
  </Card>

  {#if error}
    <Alert.Root variant="destructive">
      <ShieldAlert class="h-5 w-5" />
      <Alert.Title>Failed to load sales leads</Alert.Title>
      <Alert.Description class="mt-2 flex flex-col gap-3">
        <p>{error.detail || error.message || 'An error occurred while communicating with the server.'}</p>
        <Button onclick={() => fetchLeads($page.url.searchParams)} variant="outline" size="sm" class="w-fit gap-2">
          <RefreshCw class="h-4 w-4" />
          <span>Retry Loading</span>
        </Button>
      </Alert.Description>
    </Alert.Root>

  {:else if loading && !leadsData}
    <Card class="overflow-hidden border border-border">
      <div class="space-y-4 p-6">
        <Skeleton class="h-10 w-full" />
        <Skeleton class="h-12 w-full" />
        <Skeleton class="h-12 w-full" />
        <Skeleton class="h-12 w-full" />
      </div>
    </Card>

  {:else if !leadsData || leadsData.items.length === 0}
    <Card class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center p-12 text-center gap-3">
        <User class="h-12 w-12 text-muted-foreground/40" />
        <div>
          <h3 class="text-base font-semibold text-foreground">No leads found</h3>
          <p class="text-xs text-muted-foreground mt-1 max-w-sm">
            {hasActiveFilters
              ? 'No leads match your active CRM filters. Try resetting filters.'
              : 'You have no leads registered yet. Create a lead to start tracking follow-ups.'}
          </p>
        </div>
        {#if hasActiveFilters}
          <Button onclick={resetAllFilters} variant="outline" size="sm">Reset Filters</Button>
        {:else}
          <Button onclick={openCreateDialog} size="sm" class="gap-1.5">
            <Plus class="h-4 w-4" />
            <span>Create Lead</span>
          </Button>
        {/if}
      </CardContent>
    </Card>

  {:else if viewMode === 'board'}
    <!-- PIPELINE KANBAN BOARD VIEW -->
    <div class="flex gap-4 overflow-x-auto pb-4 items-start">
      {#each PIPELINE_STAGES as stage}
        {@const stageLeads = getLeadsForStage(stage.value)}
        {@const stageSum = getStageValueSum(stage.value)}
        <div
          role="region"
          aria-label="{stage.label} stage column"
          ondragover={(e) => e.preventDefault()}
          ondrop={() => {
            if (draggingLeadId !== null) handleQuickStageMove(draggingLeadId, stage.value);
          }}
          class="w-[300px] shrink-0 rounded-xl border border-border border-t-4 {stage.colorClass} bg-muted/20 flex flex-col max-h-[75vh]"
        >
          <div class="px-3.5 py-3 border-b border-border bg-card/80 rounded-t-lg flex items-center justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-xs font-bold text-foreground">{stage.label}</h3>
                <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-muted text-foreground border border-border">
                  {stageLeads.length}
                </span>
              </div>
              {#if stageSum > 0}
                <p class="text-[11px] font-mono text-muted-foreground mt-0.5">{formatMoney(stageSum)}</p>
              {/if}
            </div>
          </div>

          <div class="p-2.5 space-y-2.5 overflow-y-auto flex-1">
            {#if stageLeads.length === 0}
              <div class="p-6 text-center text-[11px] text-muted-foreground border border-dashed border-border rounded-lg">
                Drop leads here
              </div>
            {:else}
              {#each stageLeads as lead (lead.id)}
                {@const remState = getReminderState(lead.reminderDate, lead.status)}
                <div
                  draggable="true"
                  ondragstart={() => (draggingLeadId = lead.id)}
                  ondragend={() => (draggingLeadId = null)}
                  role="article"
                  class="rounded-lg border border-border bg-card p-3 shadow-xs hover:border-primary/40 transition-colors space-y-2.5 {movingStageId === lead.id ? 'opacity-60' : ''}"
                >
                  <div class="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onclick={() => goto(`/leads/${lead.id}`)}
                      class="text-left font-semibold text-xs text-foreground hover:text-primary cursor-pointer leading-snug"
                    >
                      {lead.name}
                    </button>
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 {getPriorityBadgeClass(lead.priority)}">
                      {lead.priority || 'Warm'}
                    </span>
                  </div>

                  <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span class="font-mono">{lead.countryCode} {lead.mobileNo}</span>
                    {#if lead.estimatedValue}
                      <span class="font-mono font-semibold text-foreground">{formatMoney(lead.estimatedValue)}</span>
                    {/if}
                  </div>

                  <p class="text-[11px] text-muted-foreground line-clamp-1" title={formatServicesDisplay(lead.services)}>
                    {formatServicesDisplay(lead.services)}
                  </p>

                  {#if remState !== 'none' && lead.reminderDate}
                    <div class="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full w-fit {remState === 'overdue'
                      ? 'bg-red-600 text-white'
                      : remState === 'today'
                        ? 'bg-red-100 text-red-900 border border-red-300 dark:bg-red-500/20 dark:text-red-200'
                        : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'}">
                      <Calendar class="h-3 w-3" />
                      <span>{remState === 'overdue' ? 'Overdue' : remState === 'today' ? 'Today' : formatDateOnly(lead.reminderDate)}</span>
                    </div>
                  {/if}

                  <div class="pt-2 border-t border-border/70 flex items-center justify-between gap-1.5">
                    <div class="flex items-center gap-1">
                      <a
                        href={formatWhatsAppUrl(lead.countryCode, lead.mobileNo)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="WhatsApp"
                        class="p-1 rounded border border-border hover:bg-emerald-50 text-emerald-600 dark:hover:bg-emerald-950/30"
                      >
                        <MessageSquare class="h-3 w-3" />
                      </a>
                      <a
                        href={formatTelHref(lead.countryCode, lead.mobileNo)}
                        title="Call"
                        class="p-1 rounded border border-border hover:bg-muted text-foreground"
                      >
                        <Phone class="h-3 w-3" />
                      </a>
                      <span class="text-[10px] text-muted-foreground ml-1">{lead.followUpCount ?? 0} fu</span>
                    </div>

                    <div class="flex items-center gap-1">
                      <Button
                        size="xs"
                        onclick={() => { selectedLeadForFollowUp = lead; showFollowUpModal = true; }}
                        class="gap-1"
                      >
                        <CheckCircle2 class="h-3 w-3" />
                        <span>Followed Up</span>
                      </Button>
                    </div>
                  </div>
                </div>
              {/each}
            {/if}
          </div>
        </div>
      {/each}
    </div>

  {:else}
    <!-- TABLE VIEW -->
    <Card class="overflow-hidden border border-border bg-card shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-sm">
          <thead>
            <tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <th class="px-5 py-3.5 whitespace-nowrap">Prospect</th>
              <th class="px-5 py-3.5 whitespace-nowrap">Contact</th>
              <th class="px-5 py-3.5 whitespace-nowrap">Services & Value</th>
              <th class="px-5 py-3.5 whitespace-nowrap">Pipeline Stage</th>
              <th class="px-5 py-3.5 whitespace-nowrap">Reminder</th>
              <th class="px-5 py-3.5 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border [&>tr>td]:align-top">
            {#each leadsData.items as lead (lead.id)}
              {@const remState = getReminderState(lead.reminderDate, lead.status)}
              <tr
                onclick={() => goto(`/leads/${lead.id}`)}
                class="cursor-pointer transition-colors {remState === 'today' || remState === 'overdue'
                  ? 'animate-blink-red border-l-4 border-l-red-600'
                  : 'hover:bg-muted/20'}"
              >
                <td class="px-5 py-4">
                  <div class="space-y-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold text-foreground">{lead.name}</span>
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold border {getPriorityBadgeClass(lead.priority)}">
                        {lead.priority || 'Warm'}
                      </span>
                    </div>
                    <div class="text-[11px] text-muted-foreground font-mono">
                      Created {formatDateOnly(lead.createdAt)} · {lead.leadSource || 'Direct'}
                    </div>
                    {#if lead.nextActionNote}
                      <p class="text-xs text-muted-foreground line-clamp-1 max-w-[230px]" title={lead.nextActionNote}>
                        Next: {lead.nextActionNote}
                      </p>
                    {/if}
                  </div>
                </td>

                <td class="px-5 py-4 text-xs" onclick={(e) => e.stopPropagation()}>
                  <div class="font-mono font-semibold text-foreground whitespace-nowrap">
                    {lead.countryCode} {lead.mobileNo}
                  </div>
                  {#if lead.email}
                    <div class="text-[11px] text-muted-foreground truncate max-w-[170px] mt-0.5">{lead.email}</div>
                  {/if}
                  <div class="flex items-center gap-1.5 mt-1.5">
                    <a
                      href={formatTelHref(lead.countryCode, lead.mobileNo)}
                      class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border bg-background hover:bg-muted text-[10px] font-medium text-foreground"
                    >
                      <Phone class="h-2.5 w-2.5 text-primary" />
                      <span>Call</span>
                    </a>
                    <a
                      href={formatWhatsAppUrl(lead.countryCode, lead.mobileNo)}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[10px] font-medium"
                    >
                      <MessageSquare class="h-2.5 w-2.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </td>

                <td class="px-5 py-4 text-xs">
                  <div class="font-medium text-foreground max-w-[210px] line-clamp-2" title={formatServicesDisplay(lead.services)}>
                    {formatServicesDisplay(lead.services)}
                  </div>
                  {#if lead.estimatedValue != null && lead.estimatedValue > 0}
                    <div class="font-mono font-semibold text-primary mt-1">{formatMoney(lead.estimatedValue)}</div>
                  {/if}
                </td>

                <td class="px-5 py-4 whitespace-nowrap">
                  <StatusBadge status={lead.status} />
                  <div class="text-[11px] text-muted-foreground mt-1">
                    {lead.followUpCount ?? 0} follow-up{(lead.followUpCount ?? 0) === 1 ? '' : 's'}
                    {#if lead.lastFollowedUpAt}
                      · {formatDateOnly(lead.lastFollowedUpAt)}
                    {/if}
                  </div>
                </td>

                <td class="px-5 py-4 whitespace-nowrap">
                  {#if remState === 'overdue' && lead.reminderDate}
                    <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold bg-red-600 text-white shadow-xs">
                      <Calendar class="h-3.5 w-3.5 shrink-0" />
                      <span>Overdue ({formatDateOnly(lead.reminderDate)})</span>
                    </span>
                  {:else if remState === 'today' && lead.reminderDate}
                    <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold bg-red-600 text-white animate-pulse shadow-xs">
                      <Calendar class="h-3.5 w-3.5 shrink-0" />
                      <span>Today ({formatDateOnly(lead.reminderDate)})</span>
                    </span>
                  {:else if lead.reminderDate && remState === 'upcoming'}
                    <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60">
                      <Calendar class="h-3.5 w-3.5 shrink-0" />
                      <span>{formatDateOnly(lead.reminderDate)}</span>
                    </span>
                  {:else}
                    <span class="text-xs text-muted-foreground/60">—</span>
                  {/if}
                </td>

                <td class="px-5 py-4 text-right whitespace-nowrap" onclick={(e) => e.stopPropagation()}>
                  <div class="inline-flex items-center justify-end gap-1.5">
                    <Button
                      size="sm"
                      onclick={() => { selectedLeadForFollowUp = lead; showFollowUpModal = true; }}
                      class="gap-1"
                    >
                      <CheckCircle2 class="h-3.5 w-3.5" />
                      <span>Followed Up</span>
                    </Button>
                    <Button size="sm" variant="outline" class="gap-1" onclick={() => openEditDialog(lead)}>
                      <Edit2 class="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onclick={() => goto(`/leads/${lead.id}`)}
                      aria-label="Open Lead CRM"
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
    </Card>

    <!-- Pagination Footer -->
    <div class="flex flex-col sm:flex-row items-center justify-between gap-4 bg-muted/20 border border-border rounded-lg px-6 py-4 text-xs mt-4">
      <span class="text-muted-foreground">
        Page <strong>{pageNum}</strong> of <strong>{leadsData.totalPages}</strong> ({leadsData.totalCount} leads)
      </span>
      <div class="flex items-center gap-4">
        <div class="flex items-center gap-2">
          <span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
          <select
            value={pageSizeNum}
            onchange={(e) => updateUrlParams({ pageSize: e.currentTarget.value, page: '1' }, false)}
            class="bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
        <div class="flex items-center gap-1">
          <Button
            onclick={() => updateUrlParams({ page: String(pageNum - 1) }, false)}
            disabled={pageNum <= 1}
            variant="outline"
            size="sm"
            class="gap-1"
          >
            <ChevronLeft class="h-4 w-4" />
            <span>Previous</span>
          </Button>
          <Button
            onclick={() => updateUrlParams({ page: String(pageNum + 1) }, false)}
            disabled={pageNum >= leadsData.totalPages}
            variant="outline"
            size="sm"
            class="gap-1"
          >
            <span>Next</span>
            <ChevronRight class="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  {/if}
</div>

<!-- FOLLOW UP MODAL -->
<FollowUpModal
  lead={selectedLeadForFollowUp}
  open={showFollowUpModal}
  onClose={() => { showFollowUpModal = false; selectedLeadForFollowUp = null; }}
  onSuccess={(updated) => {
    banner = `"${updated.name}" marked as ${updated.status}.`;
    fetchLeads($page.url.searchParams);
  }}
/>

<!-- CREATE DIALOG MODAL -->
{#if showCreateDialog}
  <div class="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-xl shadow-lg w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
      <div class="px-6 py-4 border-b border-border flex items-center justify-between">
        <h3 class="font-semibold text-base text-foreground">Create Sales Lead</h3>
        <button type="button" onclick={() => showCreateDialog = false} class="text-muted-foreground hover:text-foreground text-sm font-semibold cursor-pointer">✕</button>
      </div>
      <form onsubmit={handleCreateLead} class="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
        {#if submitError}
          <div class="p-3 bg-destructive/10 border border-destructive/20 rounded text-destructive text-xs">
            {submitError}
          </div>
        {/if}

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2 space-y-1.5">
            <label for="cLeadName" class="text-xs font-semibold text-muted-foreground block">Prospect Name *</label>
            <Input id="cLeadName" bind:value={formName} placeholder="Lead Name" required />
            {#if validationErrors.name}
              <p class="text-xs text-destructive">{validationErrors.name[0]}</p>
            {/if}
          </div>

          <div class="space-y-1.5">
            <label for="cLeadPriority" class="text-xs font-semibold text-muted-foreground block">Priority</label>
            <select id="cLeadPriority" bind:value={formPriority} class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none">
              {#each LEAD_PRIORITIES as p}
                <option value={p}>{p}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div class="space-y-1.5">
            <label for="cLeadCode" class="text-xs font-semibold text-muted-foreground block">Code *</label>
            <Input id="cLeadCode" bind:value={formCountryCode} placeholder="+973" required />
          </div>
          <div class="col-span-2 space-y-1.5">
            <label for="cLeadMobile" class="text-xs font-semibold text-muted-foreground block">Mobile No *</label>
            <Input id="cLeadMobile" bind:value={formMobileNo} placeholder="Mobile Phone" required />
            {#if validationErrors.mobileNo}
              <p class="text-xs text-destructive">{validationErrors.mobileNo[0]}</p>
            {/if}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="cLeadEmail" class="text-xs font-semibold text-muted-foreground block">Email</label>
            <Input id="cLeadEmail" type="email" bind:value={formEmail} placeholder="client@example.com" />
          </div>

          <div class="space-y-1.5">
            <label for="cLeadEstVal" class="text-xs font-semibold text-muted-foreground block">Est. Value (BHD)</label>
            <Input id="cLeadEstVal" type="number" step="0.001" min="0" bind:value={formEstimatedValue} placeholder="0.000" />
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="text-xs font-semibold text-muted-foreground block">Services Interested *</span>
          <div class="grid grid-cols-2 gap-2 border border-border rounded p-3 bg-muted/10">
            {#each AVAILABLE_SERVICES as s}
              <label class="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input type="checkbox" checked={formServices.includes(s)} onchange={() => toggleService(s)} class="accent-primary" />
                <span>{s}</span>
              </label>
            {/each}
          </div>
          {#if validationErrors.services}
            <p class="text-xs text-destructive">{validationErrors.services[0]}</p>
          {/if}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="cLeadSource" class="text-xs font-semibold text-muted-foreground block">Lead Source *</label>
            <select id="cLeadSource" bind:value={formLeadSourceSelect} class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none">
              {#each LEAD_SOURCES as src}
                <option value={src}>{src}</option>
              {/each}
            </select>
          </div>
          {#if formLeadSourceSelect === 'Others'}
            <div class="space-y-1.5">
              <label for="cLeadCustomSource" class="text-xs font-semibold text-muted-foreground block">Specify Source *</label>
              <Input id="cLeadCustomSource" bind:value={formCustomLeadSource} placeholder="Source Name" required />
            </div>
          {:else}
            <div class="space-y-1.5">
              <label for="cLeadReminder" class="text-xs font-semibold text-muted-foreground block">Reminder Date & Time</label>
              <Input id="cLeadReminder" type="datetime-local" bind:value={formReminderDate} />
            </div>
          {/if}
        </div>

        {#if formLeadSourceSelect === 'Others'}
          <div class="space-y-1.5">
            <label for="cLeadReminderOther" class="text-xs font-semibold text-muted-foreground block">Reminder Date & Time</label>
            <Input id="cLeadReminderOther" type="datetime-local" bind:value={formReminderDate} />
          </div>
        {/if}

        <div class="space-y-1.5">
          <label for="cLeadDesc" class="text-xs font-semibold text-muted-foreground block">Description / Notes</label>
          <Input id="cLeadDesc" bind:value={formDescription} placeholder="Lead inquiry details" />
        </div>

        <div class="flex justify-end gap-2.5 pt-4 border-t border-border mt-6">
          <Button variant="outline" size="default" type="button" onclick={() => showCreateDialog = false}>Cancel</Button>
          <Button type="submit" size="default" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create Lead'}
          </Button>
        </div>
      </form>
    </div>
  </div>
{/if}

<!-- EDIT DIALOG MODAL -->
{#if showEditDialog}
  <div class="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
    <div class="bg-card border border-border rounded-xl shadow-lg w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
      <div class="px-6 py-4 border-b border-border flex items-center justify-between">
        <h3 class="font-semibold text-base text-foreground">Edit Sales Lead</h3>
        <button type="button" onclick={() => showEditDialog = false} class="text-muted-foreground hover:text-foreground text-sm font-semibold cursor-pointer">✕</button>
      </div>
      <form onsubmit={handleEditLead} class="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
        {#if submitError}
          <div class="p-3 bg-destructive/10 border border-destructive/20 rounded text-destructive text-xs">
            {submitError}
          </div>
        {/if}

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2 space-y-1.5">
            <label for="eLeadName" class="text-xs font-semibold text-muted-foreground block">Prospect Name *</label>
            <Input id="eLeadName" bind:value={formName} placeholder="Lead Name" required />
            {#if validationErrors.name}
              <p class="text-xs text-destructive">{validationErrors.name[0]}</p>
            {/if}
          </div>

          <div class="space-y-1.5">
            <label for="eLeadPriority" class="text-xs font-semibold text-muted-foreground block">Priority</label>
            <select id="eLeadPriority" bind:value={formPriority} class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none">
              {#each LEAD_PRIORITIES as p}
                <option value={p}>{p}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="eLeadStatus" class="text-xs font-semibold text-muted-foreground block">Pipeline Stage *</label>
            <select id="eLeadStatus" bind:value={formStatus} class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none font-semibold">
              {#each PIPELINE_STAGES as s}
                <option value={s.value}>{s.label}</option>
              {/each}
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="eLeadEstVal" class="text-xs font-semibold text-muted-foreground block">Est. Value (BHD)</label>
            <Input id="eLeadEstVal" type="number" step="0.001" min="0" bind:value={formEstimatedValue} placeholder="0.000" />
          </div>
        </div>

        {#if formStatus === 'Lost'}
          <div class="space-y-1.5">
            <label for="eLeadLostReason" class="text-xs font-semibold text-muted-foreground block">Lost Reason</label>
            <Input id="eLeadLostReason" bind:value={formLostReason} placeholder="Price, competitor, cancelled trip..." />
          </div>
        {/if}

        <div class="grid grid-cols-3 gap-2">
          <div class="space-y-1.5">
            <label for="eLeadCode" class="text-xs font-semibold text-muted-foreground block">Code *</label>
            <Input id="eLeadCode" bind:value={formCountryCode} placeholder="+973" required />
          </div>
          <div class="col-span-2 space-y-1.5">
            <label for="eLeadMobile" class="text-xs font-semibold text-muted-foreground block">Mobile No *</label>
            <Input id="eLeadMobile" bind:value={formMobileNo} placeholder="Mobile Phone" required />
          </div>
        </div>

        <div class="space-y-1.5">
          <label for="eLeadEmail" class="text-xs font-semibold text-muted-foreground block">Email</label>
          <Input id="eLeadEmail" type="email" bind:value={formEmail} placeholder="client@example.com" />
        </div>

        <div class="space-y-1.5">
          <span class="text-xs font-semibold text-muted-foreground block">Services Interested *</span>
          <div class="grid grid-cols-2 gap-2 border border-border rounded p-3 bg-muted/10">
            {#each AVAILABLE_SERVICES as s}
              <label class="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input type="checkbox" checked={formServices.includes(s)} onchange={() => toggleService(s)} class="accent-primary" />
                <span>{s}</span>
              </label>
            {/each}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="eLeadSource" class="text-xs font-semibold text-muted-foreground block">Lead Source *</label>
            <select id="eLeadSource" bind:value={formLeadSourceSelect} class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none">
              {#each LEAD_SOURCES as src}
                <option value={src}>{src}</option>
              {/each}
            </select>
          </div>
          {#if formLeadSourceSelect === 'Others'}
            <div class="space-y-1.5">
              <label for="eLeadCustomSource" class="text-xs font-semibold text-muted-foreground block">Specify Source *</label>
              <Input id="eLeadCustomSource" bind:value={formCustomLeadSource} placeholder="Source Name" required />
            </div>
          {:else}
            <div class="space-y-1.5">
              <label for="eLeadReminder" class="text-xs font-semibold text-muted-foreground block">Reminder Date & Time</label>
              <Input id="eLeadReminder" type="datetime-local" bind:value={formReminderDate} />
            </div>
          {/if}
        </div>

        {#if formLeadSourceSelect === 'Others'}
          <div class="space-y-1.5">
            <label for="eLeadReminderOther" class="text-xs font-semibold text-muted-foreground block">Reminder Date & Time</label>
            <Input id="eLeadReminderOther" type="datetime-local" bind:value={formReminderDate} />
          </div>
        {/if}

        <div class="space-y-1.5">
          <label for="eLeadDesc" class="text-xs font-semibold text-muted-foreground block">Description / Notes</label>
          <Input id="eLeadDesc" bind:value={formDescription} placeholder="Lead description details" />
        </div>

        <div class="flex justify-end gap-2.5 pt-4 border-t border-border mt-6">
          <Button variant="outline" size="default" type="button" onclick={() => showEditDialog = false}>Cancel</Button>
          <Button type="submit" size="default" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  @keyframes blinkRedRow {
    0%, 100% {
      background-color: rgba(239, 68, 68, 0.22);
    }
    50% {
      background-color: rgba(239, 68, 68, 0.05);
    }
  }

  :global(.animate-blink-red) {
    animation: blinkRedRow 1.4s infinite ease-in-out;
  }
</style>
