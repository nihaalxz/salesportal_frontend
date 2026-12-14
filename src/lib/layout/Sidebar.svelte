<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { authState, clearSession, can } from '$lib/auth/session';
  import { navigationConfig, isRouteActive } from './navigation';
  import { ChevronDown, ChevronRight, ChevronLeft, LogOut } from 'lucide-svelte';
  import { Button } from '$lib/components/ui/button';
  import { cn } from '$lib/utils';
  import { getAvatarUrl } from '$lib/api/client';

  let bookingsOpen = $state(true);
  let collapsed = $state(false);

  onMount(() => {
    try {
      collapsed = localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      // Ignore storage access errors
    }
  });

  function toggleCollapse() {
    collapsed = !collapsed;
    try {
      localStorage.setItem('sidebar_collapsed', String(collapsed));
    } catch {
      // Ignore storage access errors
    }
  }

  // Filter root configuration items by user permissions
  const filteredNavItems = $derived(() => {
    const session = $authState;
    if (!session.isAuthenticated || !session.user) return [];
    
    return navigationConfig.filter(item => {
      if (item.permission && !can(item.permission, session.user)) {
        return false;
      }
      return true;
    });
  });

  const activeNavItems = $derived(filteredNavItems());

  function toggleBookings() {
    bookingsOpen = !bookingsOpen;
  }

  function handleLogout() {
    clearSession();
    goto('/login');
  }

  // Derive user initials for avatar
  const userInitials = $derived(() => {
    const name = $authState.user?.name ?? '';
    return name
      .split(' ')
      .map(w => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'TX';
  });
</script>

<aside
  class={cn(
    "relative flex flex-col h-full bg-card border-r border-border shrink-0 transition-all duration-300",
    collapsed ? "w-[74px]" : "w-64"
  )}
>
  <!-- Collapse / Expand Toggle -->
  <button
    type="button"
    onclick={toggleCollapse}
    title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
    class="hidden lg:flex items-center justify-center absolute -right-3.5 top-5 z-50 h-7 w-7 rounded-full border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted shadow-sm transition-colors cursor-pointer"
  >
    {#if collapsed}
      <ChevronRight class="h-3.5 w-3.5" />
    {:else}
      <ChevronLeft class="h-3.5 w-3.5" />
    {/if}
  </button>

  <!-- Brand / Logo Area -->
  <div class={cn("flex items-center h-16 border-b border-border overflow-hidden transition-all duration-300", collapsed ? "justify-center px-2" : "gap-2.5 px-4")}>
    {#if collapsed}
      <a
        href="/dashboard"
        class="w-8 h-8 bg-white flex items-center justify-center rounded-lg shadow-sm border border-border overflow-hidden p-0.5 hover:border-[#573c97] transition-colors shrink-0"
        title="Texas Travels Sales Portal"
      >
        <img 
          src="https://admin.texastravelsbh.com/assets/images/texas-logo.png" 
          alt="Texas Travels" 
          class="w-full h-full object-contain"
        />
      </a>
    {:else}
      <a href="/dashboard" class="flex items-center gap-2.5 outline-none group shrink-0">
        <div class="h-9 bg-white flex items-center justify-center rounded-lg shadow-sm border border-border overflow-hidden p-1 px-1.5 shrink-0">
          <img 
            src="https://admin.texastravelsbh.com/assets/images/texas-logo.png" 
            alt="Texas Travels" 
            class="h-7 w-auto object-contain"
          />
        </div>
        <div class="flex flex-col overflow-hidden">
          <span class="font-bold text-xs tracking-tight text-foreground whitespace-nowrap group-hover:text-[#573c97] dark:group-hover:text-[#b8a5ff] transition-colors">Texas Travels</span>
          <span class="text-[9px] uppercase tracking-wider font-semibold text-[#573c97] dark:text-[#b8a5ff] leading-none mt-0.5">Sales Portal</span>
        </div>
      </a>
    {/if}
  </div>

  <!-- Navigation Scroll Container -->
  <nav class="flex-1 overflow-y-auto px-2 py-4 space-y-1">
    <div class="space-y-1">
      {#each activeNavItems as item}
        {#if item.children}
          {@const parentActive = item.children.some(child => isRouteActive($page.url.pathname, child.route))}
          <!-- Collapsible Menu for Bookings -->
          <div class="space-y-1">
            <button
              type="button"
              onclick={toggleBookings}
              title={item.label}
              class={cn(
                "w-full flex items-center rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer group",
                collapsed ? "justify-center h-10 px-2" : "justify-between px-3 py-2 border-l-2",
                parentActive
                  ? collapsed
                    ? "bg-[#573c97]/10 text-[#573c97] dark:bg-[#8b6ce8]/15 dark:text-[#b8a5ff]"
                    : "bg-[#573c97]/5 text-[#573c97] border-[#573c97]/50 dark:bg-[#8b6ce8]/10 dark:text-[#b8a5ff] dark:border-[#8b6ce8]/50"
                  : collapsed
                    ? "text-muted-foreground hover:bg-[#573c97]/10 hover:text-[#573c97] dark:hover:bg-[#8b6ce8]/15 dark:hover:text-[#b8a5ff]"
                    : "text-muted-foreground border-transparent hover:bg-[#573c97]/10 hover:text-[#573c97] dark:hover:bg-[#8b6ce8]/15 dark:hover:text-[#b8a5ff]"
              )}
            >
              <div class={cn("flex items-center", collapsed ? "justify-center" : "gap-3")}>
                <item.icon class={cn("h-4.5 w-4.5 shrink-0", item.colorClass)} />
                {#if !collapsed}
                  <span>{item.label}</span>
                {/if}
              </div>
              {#if !collapsed}
                {#if bookingsOpen}
                  <ChevronDown class="h-3.5 w-3.5" />
                {:else}
                  <ChevronRight class="h-3.5 w-3.5" />
                {/if}
              {/if}
            </button>
            
            {#if bookingsOpen}
              <div class={cn("space-y-0.5 mt-0.5", collapsed ? "pt-1 border-t border-border/50" : "pl-7")}>
                {#each item.children as child}
                  <a
                    href={child.route}
                    title={collapsed ? `${child.label}${child.shortcut ? ` (${child.shortcut})` : ''}` : undefined}
                    class={cn(
                      "flex items-center rounded-lg text-xs font-medium transition-all duration-200 group",
                      collapsed ? "justify-center h-9 px-2" : "justify-between px-3 py-1.5 border-l",
                      isRouteActive($page.url.pathname, child.route)
                        ? collapsed
                          ? "bg-[#573c97]/10 text-[#573c97] dark:bg-[#8b6ce8]/15 dark:text-[#b8a5ff]"
                          : "bg-[#573c97]/10 text-[#573c97] border-[#573c97] pl-4 font-semibold dark:bg-[#8b6ce8]/15 dark:text-[#b8a5ff] dark:border-[#8b6ce8]"
                        : "text-muted-foreground border-transparent hover:bg-[#573c97]/10 hover:text-[#573c97] dark:hover:bg-[#8b6ce8]/15 dark:hover:text-[#b8a5ff]"
                    )}
                  >
                    <div class={cn("flex items-center min-w-0", collapsed ? "justify-center" : "gap-2.5")}>
                      <child.icon class={cn(collapsed ? "h-4 w-4 shrink-0" : "h-3.5 w-3.5 shrink-0", child.colorClass)} />
                      {#if !collapsed}
                        <span class="truncate">{child.label}</span>
                      {/if}
                    </div>
                    {#if !collapsed && child.shortcut}
                      <kbd class="ml-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/70 group-hover:border-[#573c97]/30 group-hover:text-[#573c97] dark:group-hover:border-[#8b6ce8]/40 dark:group-hover:text-[#b8a5ff] transition-colors shrink-0">
                        {child.shortcut}
                      </kbd>
                    {/if}
                  </a>
                {/each}
              </div>
            {/if}
          </div>
        {:else}
          <!-- Regular link -->
          <a
            href={item.route}
            title={collapsed ? `${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}` : undefined}
            class={cn(
              "flex items-center rounded-xl text-xs font-semibold transition-all duration-200 group",
              collapsed ? "justify-center h-10 px-2" : "justify-between px-3 py-2.5 border-l-2",
              isRouteActive($page.url.pathname, item.route, item.exactMatch)
                ? collapsed
                  ? "bg-[#573c97]/10 text-[#573c97] font-bold dark:bg-[#8b6ce8]/15 dark:text-[#b8a5ff]"
                  : "bg-[#573c97]/10 text-[#573c97] border-[#573c97] font-bold dark:bg-[#8b6ce8]/15 dark:text-[#b8a5ff] dark:border-[#8b6ce8]"
                : "text-muted-foreground border-transparent hover:bg-[#573c97]/10 hover:text-[#573c97] dark:hover:bg-[#8b6ce8]/15 dark:hover:text-[#b8a5ff]"
            )}
          >
            <div class={cn("flex items-center min-w-0", collapsed ? "justify-center" : "gap-3")}>
              <item.icon class={cn("h-4.5 w-4.5 shrink-0", item.colorClass)} />
              {#if !collapsed}
                <span class="truncate">{item.label}</span>
              {/if}
            </div>
            {#if !collapsed && item.shortcut}
              <kbd class="ml-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/70 group-hover:border-[#573c97]/30 group-hover:text-[#573c97] dark:group-hover:border-[#8b6ce8]/40 dark:group-hover:text-[#b8a5ff] transition-colors shrink-0">
                {item.shortcut}
              </kbd>
            {/if}
          </a>
        {/if}
      {/each}
    </div>
  </nav>

  <!-- User / Session Footer -->
  <div class={cn("border-t border-border bg-muted/20", collapsed ? "p-2.5" : "p-3")}>
    <div class={cn("flex items-center gap-2", collapsed ? "flex-col justify-center" : "justify-between")}>
      <div class={cn("flex items-center gap-2 overflow-hidden", collapsed && "justify-center")} title={collapsed ? `${$authState.user?.name ?? ''} (${$authState.user?.role ?? ''})` : undefined}>
        {#if $authState.user?.avatar}
          <img 
            src={getAvatarUrl($authState.user.avatar)} 
            alt="Avatar" 
            class="h-8 w-8 rounded-full object-cover shrink-0 border border-[#573c97]/20" 
          />
        {:else}
          <div class="h-8 w-8 rounded-full bg-[#573c97]/15 text-[#573c97] dark:bg-[#8b6ce8]/20 dark:text-[#b8a5ff] flex items-center justify-center font-bold text-xs shrink-0 border border-[#573c97]/15">
            {userInitials()}
          </div>
        {/if}
        {#if !collapsed}
          <div class="flex flex-col overflow-hidden">
            <span class="text-xs font-semibold text-foreground truncate">{$authState.user?.name ?? 'Loading...'}</span>
            <span class="text-[9px] text-muted-foreground truncate">{$authState.user?.role ?? ''}</span>
          </div>
        {/if}
      </div>
      <Button
        onclick={handleLogout}
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
        title="Sign out"
      >
        <LogOut class="h-4 w-4" />
      </Button>
    </div>
  </div>
</aside>
