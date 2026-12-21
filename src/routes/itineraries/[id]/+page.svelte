<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import SendItineraryEmailModal from '$lib/features/itineraries/components/SendItineraryEmailModal.svelte';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import {
    downloadItineraryPdf,
    duplicateItinerary,
    formatWhatsAppItinerary,
    getItineraryById,
    resolveItineraryImageUrl,
    updateItineraryStatus,
    type ItineraryDetail
  } from '$lib/features/itineraries/api/itinerary-api';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    Briefcase,
    Calendar,
    CheckCircle2,
    ChevronLeft,
    Compass,
    Copy,
    Download,
    Eye,
    FileSpreadsheet,
    Hotel,
    Layers,
    Mail,
    MapPin,
    MessageSquare,
    Pencil,
    Phone,
    User,
    Users,
    Utensils
  } from 'lucide-svelte';

  const itineraryId = page.params.id ?? '';

  let loading = $state(true);
  let errorMsg = $state('');
  let bannerMsg = $state('');
  let itinerary = $state<ItineraryDetail | null>(null);
  let pdfBusy = $state(false);
  let statusBusy = $state(false);
  let cloningBusy = $state(false);
  let copiedWhatsApp = $state(false);
  let showEmailModal = $state(false);

  async function loadItinerary() {
    loading = true;
    errorMsg = '';
    try {
      itinerary = await getItineraryById(itineraryId);
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to load itinerary details.';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadItinerary();
  });

  async function handlePreviewPdf() {
    if (!itinerary) return;
    pdfBusy = true;
    try {
      const blob = await downloadItineraryPdf(itinerary.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to open PDF preview.';
    } finally {
      pdfBusy = false;
    }
  }

  async function handleDownloadPdf() {
    if (!itinerary) return;
    pdfBusy = true;
    try {
      const blob = await downloadItineraryPdf(itinerary.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${itinerary.documentNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to download PDF.';
    } finally {
      pdfBusy = false;
    }
  }

  async function handleCopyWhatsApp() {
    if (!itinerary) return;
    const text = formatWhatsAppItinerary(itinerary);
    await navigator.clipboard.writeText(text);
    copiedWhatsApp = true;
    bannerMsg = 'Formatted WhatsApp itinerary copied to clipboard.';
    setTimeout(() => (copiedWhatsApp = false), 2200);
  }

  async function handleStatusUpdate(next: string) {
    if (!itinerary || statusBusy || itinerary.status === next) return;
    statusBusy = true;
    errorMsg = '';
    try {
      itinerary = await updateItineraryStatus(itinerary.id, next);
      bannerMsg = `Status updated to ${itinerary.status}.`;
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to update status.';
    } finally {
      statusBusy = false;
    }
  }

  async function handleSaveAsTemplate() {
    if (!itinerary || cloningBusy) return;
    cloningBusy = true;
    errorMsg = '';
    try {
      const tpl = await duplicateItinerary(itinerary.id, {
        asTemplate: true,
        templateName: `${itinerary.durationDays}D/${itinerary.nights}N ${itinerary.destinations || itinerary.title}`.slice(0, 120)
      });
      bannerMsg = `Saved reusable package template ${tpl.documentNumber}.`;
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to save as template.';
    } finally {
      cloningBusy = false;
    }
  }

  function convertToQuotation() {
    if (!itinerary) return;
    goto(`/quotations/new?itineraryId=${itinerary.id}`);
  }

  function convertToHolidayBooking() {
    if (!itinerary) return;
    goto(`/bookings/holidays/new?itineraryId=${itinerary.id}`);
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

<div class="space-y-6">
  <!-- Header & Actions -->
  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div class="space-y-1">
      <Button
        variant="ghost"
        size="sm"
        class="gap-1 pl-0 text-muted-foreground hover:text-foreground text-xs"
        onclick={() => goto('/itineraries')}
      >
        <ChevronLeft class="h-4 w-4" />
        <span>Back to Itineraries</span>
      </Button>

      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-bold tracking-tight text-foreground">
          {#if loading}
            <Skeleton class="h-8 w-56" />
          {:else if itinerary}
            {itinerary.title}
          {:else}
            Itinerary Details
          {/if}
        </h1>
        {#if itinerary}
          <span class="font-mono text-xs px-2.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
            {itinerary.documentNumber}
          </span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border {statusBadgeClasses(itinerary.status)}">
            {itinerary.isTemplate ? 'Template' : itinerary.status}
          </span>
        {/if}
      </div>
    </div>

    {#if itinerary}
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onclick={handleCopyWhatsApp} class="gap-1.5 text-xs">
          {#if copiedWhatsApp}
            <CheckCircle2 class="h-3.5 w-3.5 text-emerald-600" />
            <span>Copied!</span>
          {:else}
            <MessageSquare class="h-3.5 w-3.5 text-emerald-600" />
            <span>Copy WhatsApp</span>
          {/if}
        </Button>

        <Button variant="outline" size="sm" onclick={() => (showEmailModal = true)} class="gap-1.5 text-xs">
          <Mail class="h-3.5 w-3.5 text-primary" />
          <span>Email PDF</span>
        </Button>

        <Button variant="outline" size="sm" onclick={handlePreviewPdf} disabled={pdfBusy} class="gap-1.5 text-xs">
          <Eye class="h-3.5 w-3.5 text-primary" />
          <span>Preview PDF</span>
        </Button>

        <Button variant="default" size="sm" onclick={handleDownloadPdf} disabled={pdfBusy} class="gap-1.5 text-xs">
          <Download class="h-3.5 w-3.5" />
          <span>Download PDF</span>
        </Button>

        <Button variant="outline" size="sm" onclick={() => goto(`/itineraries/${itinerary?.id}/edit`)} class="gap-1.5 text-xs">
          <Pencil class="h-3.5 w-3.5" />
          <span>Edit</span>
        </Button>
      </div>
    {/if}
  </div>

  {#if errorMsg}
    <Alert.Root variant="destructive">
      <AlertCircle class="h-4 w-4" />
      <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
    </Alert.Root>
  {/if}

  {#if bannerMsg}
    <Alert.Root class="border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
      <CheckCircle2 class="h-4 w-4" />
      <Alert.Description class="text-xs font-medium">{bannerMsg}</Alert.Description>
    </Alert.Root>
  {/if}

  {#if loading}
    <div class="space-y-4">
      <Skeleton class="h-32 w-full rounded-xl" />
      <Skeleton class="h-64 w-full rounded-xl" />
    </div>
  {:else if itinerary}
    {#if itinerary.bannerImageUrl}
      <div class="relative rounded-xl overflow-hidden border border-border shadow-xs">
        <img
          src={resolveItineraryImageUrl(itinerary.bannerImageUrl)}
          alt={itinerary.title}
          class="w-full h-56 sm:h-64 object-cover"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent p-5 flex flex-col justify-end text-white">
          <div class="text-xs font-mono uppercase tracking-wider text-white/85">{itinerary.documentNumber} · {itinerary.durationDays}D/{itinerary.nights}N</div>
          <div class="text-xl font-bold">{itinerary.title}</div>
          {#if itinerary.destinations}
            <div class="text-xs text-white/90 mt-0.5">{itinerary.destinations}</div>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Top Summary Cards -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
      <Card class="bg-card">
        <CardContent class="p-4 space-y-2">
          <div class="flex items-center gap-2 font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-2">
            <User class="h-3.5 w-3.5 text-primary" />
            <span>Recipient Information</span>
          </div>
          <div class="text-sm font-bold text-foreground">{itinerary.clientName}</div>
          {#if itinerary.clientContact}
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <Phone class="h-3.5 w-3.5" />
              <span>{itinerary.clientContact}</span>
            </div>
          {/if}
          {#if itinerary.clientEmail}
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <Mail class="h-3.5 w-3.5" />
              <span>{itinerary.clientEmail}</span>
            </div>
          {/if}
          <div class="text-[11px] text-muted-foreground capitalize">
            Type: {itinerary.clientType}{itinerary.leadId ? ` · Lead #${itinerary.leadId}` : ''}
          </div>
        </CardContent>
      </Card>

      <Card class="bg-card">
        <CardContent class="p-4 space-y-2">
          <div class="flex items-center gap-2 font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-2">
            <Compass class="h-3.5 w-3.5 text-primary" />
            <span>Trip Specifications</span>
          </div>
          {#if itinerary.destinations}
            <div class="flex items-center gap-1.5 font-medium text-foreground">
              <MapPin class="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{itinerary.destinations}</span>
            </div>
          {/if}
          <div class="flex justify-between">
            <span class="text-muted-foreground">Duration:</span>
            <span class="font-semibold text-foreground">{itinerary.durationDays} Days / {itinerary.nights} Nights</span>
          </div>
          {#if itinerary.startDate}
            <div class="flex justify-between">
              <span class="text-muted-foreground">Travel Window:</span>
              <span class="font-mono text-foreground">
                {formatDateOnly(itinerary.startDate)}{itinerary.endDate ? ` → ${formatDateOnly(itinerary.endDate)}` : ''}
              </span>
            </div>
          {/if}
          <div class="flex justify-between">
            <span class="text-muted-foreground">Travelers:</span>
            <span class="font-medium text-foreground">
              {itinerary.adultsCount} Adults{itinerary.childrenCount > 0 ? `, ${itinerary.childrenCount} Children` : ''}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card class="bg-card">
        <CardContent class="p-4 space-y-2">
          <div class="flex items-center gap-2 font-bold text-muted-foreground uppercase tracking-wider border-b border-border pb-2">
            <Briefcase class="h-3.5 w-3.5 text-primary" />
            <span>Pricing & Workflow</span>
          </div>
          {#if itinerary.totalEstimatedPrice != null}
            <div class="flex justify-between items-center">
              <span class="text-muted-foreground">Total Estimate:</span>
              <span class="text-base font-bold font-mono text-emerald-700 dark:text-emerald-300">
                {itinerary.currency} <MoneyDisplay amount={itinerary.totalEstimatedPrice} />
              </span>
            </div>
          {/if}
          {#if itinerary.pricePerPerson != null}
            <div class="flex justify-between">
              <span class="text-muted-foreground">Per Person:</span>
              <span class="font-mono font-semibold text-foreground">
                {itinerary.currency} <MoneyDisplay amount={itinerary.pricePerPerson} />
              </span>
            </div>
          {/if}
          <div class="flex justify-between">
            <span class="text-muted-foreground">Prepared By:</span>
            <span class="font-medium text-foreground">{itinerary.salesmanName}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted-foreground">Last Updated:</span>
            <span class="text-muted-foreground">{formatDateTime(itinerary.updatedAt || itinerary.createdAt)}</span>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Main Layout: Timeline + Workflow Conversions -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- Timeline -->
      <div class="lg:col-span-8 space-y-4">
        <h2 class="text-base font-bold text-foreground flex items-center gap-2">
          <Calendar class="h-4 w-4 text-primary" />
          <span>Day-by-Day Schedule</span>
        </h2>

        {#each itinerary.days as day (day.id)}
          <Card class="bg-card overflow-hidden">
            <div class="px-4 py-3 bg-muted/30 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="px-2.5 py-0.5 rounded bg-primary text-primary-foreground text-xs font-bold">
                  DAY {day.dayNumber}
                </span>
                <span class="text-sm font-bold text-foreground">{day.title}</span>
              </div>
              <div class="flex items-center gap-3 text-xs text-muted-foreground">
                {#if day.city}
                  <span class="inline-flex items-center gap-1 font-medium text-foreground">
                    <MapPin class="h-3.5 w-3.5 text-primary" />
                    {day.city}
                  </span>
                {/if}
                {#if day.date}
                  <span class="font-mono">{formatDateOnly(day.date)}</span>
                {/if}
              </div>
            </div>

            <CardContent class="p-4 space-y-3 text-xs">
              {#if day.imageUrl}
                <div class="rounded-lg overflow-hidden border border-border">
                  <img
                    src={resolveItineraryImageUrl(day.imageUrl)}
                    alt={`Day ${day.dayNumber}: ${day.title}`}
                    class="w-full max-h-56 object-cover"
                  />
                </div>
              {/if}

              {#if day.accommodationName || day.mealPlan || day.transportSummary}
                <div class="flex flex-wrap gap-3 p-2.5 rounded-lg bg-muted/25 border border-border/60 text-[11px]">
                  {#if day.accommodationName}
                    <span class="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <Hotel class="h-3.5 w-3.5 text-primary" />
                      {day.accommodationName}{day.roomType ? ` (${day.roomType})` : ''}
                    </span>
                  {/if}
                  {#if day.mealPlan}
                    <span class="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <Utensils class="h-3.5 w-3.5 text-emerald-600" />
                      Meals: {day.mealPlan}
                    </span>
                  {/if}
                  {#if day.transportSummary}
                    <span class="text-muted-foreground">Transfer: <strong class="text-foreground">{day.transportSummary}</strong></span>
                  {/if}
                </div>
              {/if}

              {#if day.summary}
                <p class="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">{day.summary}</p>
              {/if}

              {#if day.activities && day.activities.length > 0}
                <div class="space-y-2 pt-1">
                  {#each day.activities as act (act.id)}
                    <div class="flex items-start gap-3 p-2.5 rounded-lg border border-border/70 bg-background">
                      <div class="w-16 shrink-0 font-mono text-[11px] font-semibold text-primary pt-0.5">
                        {act.timeSlot || 'Flexible'}
                      </div>
                      <div class="flex-1 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="px-1.5 py-0.5 rounded bg-muted text-[10px] font-bold uppercase text-muted-foreground">
                            {act.category}
                          </span>
                          <span class="font-semibold text-foreground">{act.title}</span>
                          {#if !act.isIncluded}
                            <span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                              Optional Add-on
                            </span>
                          {/if}
                        </div>
                        {#if act.location || act.refDetails}
                          <div class="text-[11px] text-muted-foreground">
                            {act.location || ''}{act.location && act.refDetails ? ' · ' : ''}{act.refDetails ? `Ref: ${act.refDetails}` : ''}
                          </div>
                        {/if}
                        {#if act.description}
                          <p class="text-[11px] text-muted-foreground whitespace-pre-wrap">{act.description}</p>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}
            </CardContent>
          </Card>
        {/each}

        <!-- Inclusions / Exclusions / Terms -->
        {#if itinerary.inclusionsText || itinerary.exclusionsText || itinerary.termsText}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {#if itinerary.inclusionsText}
              <Card class="bg-card">
                <CardHeader class="pb-2 border-b border-border">
                  <CardTitle class="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Inclusions
                  </CardTitle>
                </CardHeader>
                <CardContent class="p-4">
                  <ul class="space-y-1.5">
                    {#each itinerary.inclusionsText.split('\n').map((s) => s.trim()).filter(Boolean) as line}
                      <li class="flex items-start gap-2">
                        <span class="text-emerald-600 font-bold">✓</span>
                        <span>{line.replace(/^[-•✓*]\s*/, '')}</span>
                      </li>
                    {/each}
                  </ul>
                </CardContent>
              </Card>
            {/if}

            {#if itinerary.exclusionsText}
              <Card class="bg-card">
                <CardHeader class="pb-2 border-b border-border">
                  <CardTitle class="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
                    Exclusions
                  </CardTitle>
                </CardHeader>
                <CardContent class="p-4">
                  <ul class="space-y-1.5">
                    {#each itinerary.exclusionsText.split('\n').map((s) => s.trim()).filter(Boolean) as line}
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 font-bold">✕</span>
                        <span>{line.replace(/^[-•✕*]\s*/, '')}</span>
                      </li>
                    {/each}
                  </ul>
                </CardContent>
              </Card>
            {/if}
          </div>

          {#if itinerary.termsText}
            <Card class="bg-card text-xs">
              <CardHeader class="pb-2 border-b border-border">
                <CardTitle class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Terms & Validity
                </CardTitle>
              </CardHeader>
              <CardContent class="p-4 whitespace-pre-wrap text-muted-foreground">{itinerary.termsText}</CardContent>
            </Card>
          {/if}
        {/if}
      </div>

      <!-- Sidebar: Workflow & Conversions -->
      <div class="lg:col-span-4 space-y-4 text-xs">
        {#if !itinerary.isTemplate}
          <Card class="bg-card">
            <CardHeader class="pb-2 border-b border-border">
              <CardTitle class="text-sm font-bold">Proposal Status</CardTitle>
            </CardHeader>
            <CardContent class="p-4 grid grid-cols-2 gap-2">
              {#each ['Draft', 'Shared', 'Accepted', 'Archived'] as st}
                <button
                  type="button"
                  disabled={statusBusy}
                  onclick={() => handleStatusUpdate(st)}
                  class="px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer transition-colors {itinerary.status === st
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background border-border text-foreground hover:bg-muted'}"
                >
                  {st}
                </button>
              {/each}
            </CardContent>
          </Card>
        {/if}

        <Card class="bg-card">
          <CardHeader class="pb-2 border-b border-border">
            <CardTitle class="text-sm font-bold">Conversions & Actions</CardTitle>
          </CardHeader>
          <CardContent class="p-4 space-y-2.5">
            <Button variant="default" size="sm" onclick={convertToQuotation} class="w-full justify-start gap-2 text-xs">
              <FileSpreadsheet class="h-4 w-4" />
              <span>Convert to Official Quotation</span>
            </Button>

            <Button variant="outline" size="sm" onclick={convertToHolidayBooking} class="w-full justify-start gap-2 text-xs">
              <Compass class="h-4 w-4 text-primary" />
              <span>Convert to Holiday Booking</span>
            </Button>

            {#if !itinerary.isTemplate}
              <Button
                variant="outline"
                size="sm"
                disabled={cloningBusy}
                onclick={handleSaveAsTemplate}
                class="w-full justify-start gap-2 text-xs"
              >
                <Layers class="h-4 w-4 text-primary" />
                <span>{cloningBusy ? 'Saving Template...' : 'Save as Package Template'}</span>
              </Button>
            {:else}
              <Button
                variant="outline"
                size="sm"
                onclick={() => goto(`/itineraries/new?templateId=${itinerary?.id}`)}
                class="w-full justify-start gap-2 text-xs"
              >
                <Copy class="h-4 w-4 text-primary" />
                <span>Create Client Proposal from Template</span>
              </Button>
            {/if}
          </CardContent>
        </Card>

        {#if itinerary.internalNotes}
          <Card class="bg-card">
            <CardHeader class="pb-2 border-b border-border">
              <CardTitle class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Internal Sales Notes
              </CardTitle>
            </CardHeader>
            <CardContent class="p-4 whitespace-pre-wrap text-muted-foreground">
              {itinerary.internalNotes}
            </CardContent>
          </Card>
        {/if}
      </div>
    </div>
  {/if}
</div>

<SendItineraryEmailModal
  itinerary={itinerary}
  open={showEmailModal}
  onClose={() => (showEmailModal = false)}
  onSent={(updated) => {
    itinerary = updated;
    bannerMsg = `Itinerary PDF emailed successfully (Status: ${updated.status}).`;
  }}
/>
