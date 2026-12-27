<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Search, ChevronDown, Check, X, User, Building2, Loader2 } from 'lucide-svelte';
  import { lookupHeads, lookupCombinedHeadOptions } from '$lib/features/heads/api/heads-api';

  interface Head {
    id: number;
    firstName: string;
    lastName: string;
    mobileNo?: string;
    companyName?: string;
    type?: string;
    wallet?: number;
    [key: string]: any;
  }

  interface Props {
    value?: number;
    heads?: Head[];
    clientType?: string; // 'customer' | 'agent' | 'combined'
    loading?: boolean;
    id?: string;
    placeholder?: string;
    required?: boolean;
    enableRemoteSearch?: boolean;
    class?: string;
    onchange?: (headId: number, head: Head | null) => void;
  }

  let {
    value = $bindable(0),
    heads = [],
    clientType = 'customer',
    loading = false,
    id = 'customerHeadSelect',
    placeholder = '',
    required = false,
    enableRemoteSearch = true,
    class: className = '',
    onchange
  }: Props = $props();

  const VISIBLE_LIMIT = 60;
  const REMOTE_SEARCH_LIMIT = 100;
  const REMOTE_DEBOUNCE_MS = 220;

  let isOpen = $state(false);
  let searchQuery = $state('');
  let showAll = $state(false);
  let remoteHeads = $state<Head[] | null>(null);
  let remoteLoading = $state(false);
  let selectedHeadCache = $state<Head | null>(null);
  let containerRef = $state<HTMLDivElement | null>(null);
  let searchInputRef = $state<HTMLInputElement | null>(null);

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let activeAbortController: AbortController | null = null;
  let remoteRequestSeq = 0;

  const effectivePlaceholder = $derived(
    placeholder || (clientType === 'agent' ? '-- Select Agent --' : '-- Select Customer --')
  );

  const isCombinedMode = $derived(
    clientType === 'combined' || heads.some((h) => Number(h.id) < 0 || h.type === 'agent')
  );

  const selectedHead = $derived.by(() => {
    const targetId = Number(value);
    if (!targetId) return null;
    return (
      heads.find((h) => Number(h.id) === targetId) ||
      remoteHeads?.find((h) => Number(h.id) === targetId) ||
      (selectedHeadCache && Number(selectedHeadCache.id) === targetId ? selectedHeadCache : null)
    );
  });

  const indexedHeads = $derived.by(() =>
    heads.map((h) => ({
      head: h,
      searchText: `${h.firstName || ''} ${h.lastName || ''} ${h.mobileNo || ''} ${h.companyName || ''}`.toLowerCase()
    }))
  );

  const localFilteredHeads = $derived.by(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return heads;
    const tokens = q.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return heads;

    const results: Head[] = [];
    for (let i = 0; i < indexedHeads.length; i++) {
      const entry = indexedHeads[i];
      let matched = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!entry.searchText.includes(tokens[t])) {
          matched = false;
          break;
        }
      }
      if (matched) results.push(entry.head);
    }
    return results;
  });

  const filteredHeads = $derived.by(() => {
    const q = searchQuery.trim();
    if (!q || remoteHeads === null) return localFilteredHeads;

    const merged: Head[] = [];
    const seenIds = new Set<number>();
    for (const h of remoteHeads) {
      const nid = Number(h.id);
      if (!seenIds.has(nid)) {
        seenIds.add(nid);
        merged.push(h);
      }
    }
    for (const h of localFilteredHeads) {
      const nid = Number(h.id);
      if (!seenIds.has(nid)) {
        seenIds.add(nid);
        merged.push(h);
      }
    }
    return merged;
  });

  const visibleHeads = $derived(
    showAll || filteredHeads.length <= VISIBLE_LIMIT
      ? filteredHeads
      : filteredHeads.slice(0, VISIBLE_LIMIT)
  );

  function cancelPendingRemoteSearch() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    remoteRequestSeq++;
    remoteLoading = false;
  }

  $effect(() => {
    const q = searchQuery.trim();
    const open = isOpen;
    const allowRemote = enableRemoteSearch;
    const combined = isCombinedMode;
    const targetType = clientType === 'agent' ? 'agent' : 'customer';

    if (!open || !allowRemote || q.length === 0) {
      cancelPendingRemoteSearch();
      remoteHeads = null;
      return;
    }

    cancelPendingRemoteSearch();
    const reqId = ++remoteRequestSeq;
    remoteLoading = true;

    debounceTimer = setTimeout(async () => {
      const controller = new AbortController();
      activeAbortController = controller;
      try {
        const results = combined
          ? await lookupCombinedHeadOptions(controller.signal, q, REMOTE_SEARCH_LIMIT)
          : await lookupHeads(q, REMOTE_SEARCH_LIMIT, targetType, controller.signal);

        if (reqId === remoteRequestSeq && !controller.signal.aborted) {
          remoteHeads = Array.isArray(results) ? (results as Head[]) : [];
        }
      } catch {
        // Silently keep local filtered matches on abort or transient network error
      } finally {
        if (reqId === remoteRequestSeq) {
          remoteLoading = false;
          if (activeAbortController === controller) {
            activeAbortController = null;
          }
        }
      }
    }, REMOTE_DEBOUNCE_MS);
  });

  function isAgentHead(head: Head | null): boolean {
    if (!head) return clientType === 'agent';
    return head.type === 'agent' || Number(head.id) < 0 || clientType === 'agent';
  }

  function toggleDropdown(e: MouseEvent) {
    e.stopPropagation();
    isOpen = !isOpen;
    if (isOpen) {
      searchQuery = '';
      showAll = false;
      remoteHeads = null;
      requestAnimationFrame(() => {
        searchInputRef?.focus();
      });
    } else {
      cancelPendingRemoteSearch();
    }
  }

  function selectHead(head: Head | null) {
    const newId = head ? head.id : 0;
    selectedHeadCache = head;
    value = newId;
    isOpen = false;
    searchQuery = '';
    remoteHeads = null;
    cancelPendingRemoteSearch();
    if (onchange) {
      onchange(newId, head);
    }
  }

  function handleClickOutside(event: MouseEvent) {
    if (containerRef && !containerRef.contains(event.target as Node)) {
      isOpen = false;
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isOpen) {
      isOpen = false;
    }
  }

  onMount(() => {
    window.addEventListener('click', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
  });

  onDestroy(() => {
    cancelPendingRemoteSearch();
    window.removeEventListener('click', handleClickOutside);
    window.removeEventListener('keydown', handleKeyDown);
  });
</script>

<div class="relative w-full {className}" bind:this={containerRef}>
  <!-- Trigger Button -->
  <button
    {id}
    type="button"
    onclick={toggleDropdown}
    class="w-full text-sm sm:text-xs bg-background border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-3 sm:px-3 sm:py-2 sm:h-9 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 font-semibold flex items-center justify-between cursor-pointer hover:border-primary/60 transition-all select-none shadow-sm"
    aria-expanded={isOpen}
    aria-haspopup="listbox"
  >
    <span class="flex items-center gap-2 truncate">
      {#if loading}
        <Loader2 class="h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin text-primary shrink-0" />
        <span class="text-muted-foreground font-normal">Loading list...</span>
      {:else if selectedHead}
        {#if isAgentHead(selectedHead)}
          <Building2 class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-primary" />
        {:else}
          <User class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-primary" />
        {/if}
        <span class="font-bold">{selectedHead.firstName} {selectedHead.lastName}</span>
        {#if selectedHead.mobileNo}
          <span class="text-muted-foreground font-normal text-xs sm:text-[11px]">({selectedHead.mobileNo})</span>
        {/if}
      {:else}
        <span class="text-muted-foreground font-normal">{effectivePlaceholder}</span>
      {/if}
    </span>
    <ChevronDown class="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 {isOpen ? 'rotate-180' : ''}" />
  </button>

  <!-- Dropdown Panel with Search Bar -->
  {#if isOpen}
    <div
      class="absolute top-full left-0 right-0 z-50 mt-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-card shadow-2xl overflow-hidden"
    >
      <!-- Search Input Header -->
      <div class="p-2.5 sm:p-2 border-b border-slate-300 dark:border-slate-600 bg-muted/40 relative flex items-center">
        <Search class="absolute left-5 sm:left-4 h-4 w-4 sm:h-3.5 sm:w-3.5 text-muted-foreground pointer-events-none" />
        <input
          bind:this={searchInputRef}
          type="text"
          bind:value={searchQuery}
          placeholder={clientType === 'agent' ? "Search agent name, mobile, or company..." : isCombinedMode ? "Search customer or agent name, mobile, TX code..." : "Search customer name, mobile, or TX code..."}
          class="w-full text-sm sm:text-xs bg-background border border-slate-300 dark:border-slate-600 rounded-md pl-9 sm:pl-8 pr-9 sm:pr-8 py-2.5 sm:py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 font-medium"
        />
        {#if remoteLoading}
          <Loader2 class="absolute right-4 h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin text-primary pointer-events-none" />
        {:else if searchQuery}
          <button
            type="button"
            onclick={() => searchQuery = ''}
            class="absolute right-4 text-muted-foreground hover:text-foreground p-1 sm:p-0.5 rounded-full hover:bg-muted cursor-pointer"
          >
            <X class="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        {/if}
      </div>

      <!-- Heads List -->
      <div class="max-h-72 sm:max-h-60 overflow-y-auto divide-y divide-slate-300 dark:divide-slate-600" role="listbox">
        <!-- Clear / Default Option -->
        <button
          type="button"
          onclick={() => selectHead(null)}
          class="w-full text-left px-4 py-3.5 sm:px-3 sm:py-2 min-h-[48px] sm:min-h-0 text-sm sm:text-xs flex items-center justify-between gap-2 hover:bg-muted/50 cursor-pointer transition-colors text-muted-foreground italic font-normal"
        >
          <span>{effectivePlaceholder}</span>
          {#if !selectedHead}
            <Check class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-primary" />
          {/if}
        </button>

        {#if filteredHeads.length === 0}
          <div class="px-4 py-5 sm:px-3 sm:py-4 text-center text-sm sm:text-xs text-muted-foreground">
            {#if remoteLoading}
              Searching all {clientType === 'agent' ? 'agents' : isCombinedMode ? 'heads' : 'customers'}...
            {:else}
              No {clientType === 'agent' ? 'agents' : isCombinedMode ? 'heads' : 'customers'} matching "{searchQuery}"
            {/if}
          </div>
        {:else}
          {#if filteredHeads.length > VISIBLE_LIMIT && !showAll}
            <div class="sticky top-0 z-10 flex items-center justify-between gap-2 bg-muted/95 px-3 py-1.5 text-[11px] text-muted-foreground border-b border-slate-200 dark:border-slate-700">
              <span>Showing first {VISIBLE_LIMIT} of {filteredHeads.length} matches — type to filter</span>
              <button
                type="button"
                onclick={(e) => { e.stopPropagation(); showAll = true; }}
                class="font-medium text-primary hover:underline shrink-0 cursor-pointer"
              >
                Show all
              </button>
            </div>
          {/if}
          {#each visibleHeads as head (head.id)}
            {@const isSelected = selectedHead?.id === head.id}
            <button
              type="button"
              onclick={() => selectHead(head)}
              class="w-full text-left px-4 py-3.5 sm:px-3 sm:py-2.5 min-h-[52px] sm:min-h-0 text-sm sm:text-xs flex items-center justify-between gap-2 hover:bg-primary/10 active:bg-primary/15 hover:text-primary cursor-pointer transition-colors {isSelected ? 'bg-primary/10 font-bold text-primary' : 'text-foreground'}"
              role="option"
              aria-selected={isSelected}
            >
              <span class="flex items-center gap-3 sm:gap-2.5 min-w-0 flex-1">
                {#if isAgentHead(head)}
                  <Building2 class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                {:else}
                  <User class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                {/if}
                <span class="truncate font-semibold">{head.firstName} {head.lastName}</span>
                {#if head.mobileNo}
                  <span class="text-muted-foreground font-normal text-xs sm:text-[11px] shrink-0">({head.mobileNo})</span>
                {/if}
              </span>
              {#if isSelected}
                <Check class="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 text-primary" />
              {/if}
            </button>
          {/each}
        {/if}
      </div>
    </div>
  {/if}
</div>
