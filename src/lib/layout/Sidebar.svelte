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
  <div class={cn("flex items-center h-16 border-b border-border transition-all duration-300", collapsed ? "justify-center px-2" : "gap-2 px-6")}>
    <img 
      src="https://admin.texastravelsbh.com/assets/images/texas-logo.png" 
      alt="Texas travels" 
      class="h-8 w-auto object-contain shrink-0"
    />
    {#if !collapsed}
      <div class="flex flex-col overflow-hidden">
        <span class="font-bold text-base tracking-tight text-foreground truncate">Texas travels</span>
        <span class="text-[10px] uppercase tracking-wider font-semibold text-primary truncate">Sales Portal</span>
      </div>
    {/if}
  </div>

  <!-- Navigation Scroll Container -->
  <nav class={cn("flex-1 overflow-y-auto py-6 space-y-6", collapsed ? "px-2.5" : "px-4")}>
    <div class="space-y-1">
      {#each activeNavItems as item}
        {#if item.children}
          <!-- Collapsible Menu for Bookings -->
          <div class="space-y-1">
            <button
              type="button"
              onclick={toggleBookings}
              title={item.label}
              class={cn(
                "w-full flex items-center py-2.5 rounded-md text-sm font-medium transition-colors hover:bg-muted text-muted-foreground cursor-pointer",
                collapsed ? "justify-center px-2" : "justify-between px-3"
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
                  <ChevronDown class="h-4 w-4" />
                {:else}
                  <ChevronRight class="h-4 w-4" />
                {/if}
              {/if}
            </button>
            
            {#if bookingsOpen}
              <div class={cn("space-y-1", collapsed ? "pt-1 border-t border-border/50" : "pl-7")}>
                {#each item.children as child}
                  <a
                    href={child.route}
                    title={collapsed ? `${child.label}${child.shortcut ? ` (${child.shortcut})` : ''}` : undefined}
                    class={cn(
                      "flex items-center rounded-md text-xs font-medium transition-colors group",
                      collapsed ? "justify-center px-2 py-2" : "justify-between px-3 py-2",
                      isRouteActive($page.url.pathname, child.route)
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <div class={cn("flex items-center min-w-0", collapsed ? "justify-center" : "gap-3")}>
                      <child.icon class={cn(collapsed ? "h-4 w-4 shrink-0" : "h-3.5 w-3.5 shrink-0", child.colorClass)} />
                      {#if !collapsed}
                        <span class="truncate">{child.label}</span>
                      {/if}
                    </div>
                    {#if !collapsed && child.shortcut}
                      <kbd class="ml-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/70 group-hover:border-border transition-colors shrink-0">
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
              "flex items-center py-2.5 rounded-md text-sm font-medium transition-colors group",
              collapsed ? "justify-center px-2" : "justify-between px-3",
              isRouteActive($page.url.pathname, item.route, item.exactMatch)
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            <div class={cn("flex items-center min-w-0", collapsed ? "justify-center" : "gap-3")}>
              <item.icon class={cn("h-4.5 w-4.5 shrink-0", item.colorClass)} />
              {#if !collapsed}
                <span class="truncate">{item.label}</span>
              {/if}
            </div>
            {#if !collapsed && item.shortcut}
              <kbd class="ml-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/70 group-hover:border-border transition-colors shrink-0">
                {item.shortcut}
              </kbd>
            {/if}
          </a>
        {/if}
      {/each}
    </div>
  </nav>

  <!-- User / Session Footer -->
  <div class={cn("border-t border-border bg-muted/30", collapsed ? "p-2.5" : "p-4")}>
    <div class={cn("flex items-center gap-2", collapsed ? "flex-col justify-center" : "justify-between")}>
      <div class={cn("flex items-center gap-2 overflow-hidden", collapsed && "justify-center")} title={collapsed ? `${$authState.user?.name ?? ''} (${$authState.user?.role ?? ''})` : undefined}>
        {#if $authState.user?.avatar}
          <img 
            src={getAvatarUrl($authState.user.avatar)} 
            alt="Avatar" 
            class="h-9 w-9 rounded-full object-cover shrink-0 border border-primary/10" 
          />
        {:else}
          <div class="h-9 w-9 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0">
            {userInitials()}
          </div>
        {/if}
        {#if !collapsed}
          <div class="flex flex-col overflow-hidden">
            <span class="text-xs font-semibold text-foreground truncate">{$authState.user?.name ?? 'Loading...'}</span>
            <span class="text-[10px] text-muted-foreground truncate">{$authState.user?.role ?? ''}</span>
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
