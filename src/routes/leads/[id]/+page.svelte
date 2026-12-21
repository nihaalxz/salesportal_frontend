<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import FollowUpModal from '$lib/features/leads/components/FollowUpModal.svelte';
  import {
    getLeadById,
    addLeadActivity,
    updateLeadStage,
    convertLeadToHead,
    archiveLead,
    getReminderState,
    formatWhatsAppUrl,
    formatTelHref,
    PIPELINE_STAGES,
    type LeadDetail
  } from '$lib/features/leads/api/leads-api';
  import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
  import { formatMoney } from '$lib/formatters/money';
  import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import * as Alert from '$lib/components/ui/alert';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    ChevronLeft,
    FileSpreadsheet,
    Mail,
    MessageSquare,
    Phone,
    RefreshCw,
    Route,
    Send,
    Trash2,
    UserCheck
  } from 'lucide-svelte';

  const leadId = $derived(Number(page.params.id));

  let loading = $state(true);
  let error = $state('');
  let lead = $state<LeadDetail | null>(null);
  let banner = $state('');
  let actionError = $state('');

  let showFollowUpModal = $state(false);

  // Activity composer
  let activityType = $state<'Note' | 'Call' | 'WhatsApp' | 'Email' | 'Quotation'>('Note');
  let activityOutcome = $state('');
  let activityNote = $state('');
  let activityNextReminder = $state('');
  let postingActivity = $state(false);

  // Stage transition
  let updatingStage = $state(false);
  let lostReasonInput = $state('');

  // Convert to Customer Head modal / panel
  let showConvertForm = $state(false);
  let convertFirstName = $state('');
  let convertLastName = $state('');
  let convertEmail = $state('');
  let convertNationality = $state('Bahraini');
  let convertAddress = $state('Bahrain');
  let converting = $state(false);

  async function loadLead() {
    if (!Number.isFinite(leadId) || leadId <= 0) {
      error = 'Invalid lead ID.';
      loading = false;
      return;
    }

    loading = true;
    error = '';
    try {
      const res = await getLeadById(leadId);
      lead = res;
      const parts = (res.name || '').trim().split(/\s+/, 2);
      convertFirstName = parts[0] || '';
      convertLastName = parts[1] || '';
      convertEmail = res.email || '';
      lostReasonInput = res.lostReason || '';
    } catch (err: any) {
      error = err?.detail || err?.message || 'Unable to load lead details.';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    loadLead();
  });

  async function handleLogActivity(e: SubmitEvent) {
    e.preventDefault();
    if (!lead || postingActivity) return;
    postingActivity = true;
    actionError = '';

    try {
      lead = await addLeadActivity(lead.id, {
        activityType,
        outcome: activityOutcome.trim() || null,
        note: activityNote.trim() || null,
        nextReminderDate: activityNextReminder ? new Date(activityNextReminder).toISOString() : null
      });
      activityNote = '';
      activityOutcome = '';
      activityNextReminder = '';
      banner = 'Activity logged.';
    } catch (err: any) {
      actionError = err?.detail || err?.message || 'Failed to log activity.';
    } finally {
      postingActivity = false;
    }
  }

  async function handleStageChange(nextStatus: string) {
    if (!lead || updatingStage) return;
    updatingStage = true;
    actionError = '';
    try {
      lead = await updateLeadStage(lead.id, {
        status: nextStatus,
        lostReason: nextStatus === 'Lost' ? (lostReasonInput.trim() || null) : null
      });
      banner = `Pipeline stage updated to "${nextStatus}".`;
    } catch (err: any) {
      actionError = err?.detail || err?.message || 'Failed to update stage.';
    } finally {
      updatingStage = false;
    }
  }

  async function handleSnoozeReminder(days: number | null) {
    if (!lead) return;
    actionError = '';
    let nextIso: string | null = null;
    if (days !== null) {
      const d = new Date();
      d.setDate(d.getDate() + days);
      d.setHours(10, 0, 0, 0);
      nextIso = d.toISOString();
    }

    try {
      lead = await addLeadActivity(lead.id, {
        activityType: 'Note',
        outcome: days === null ? 'Reminder Cleared' : 'Reminder Rescheduled',
        note: days === null ? 'Cleared next follow-up reminder.' : `Rescheduled follow-up reminder by +${days} day(s).`,
        nextReminderDate: nextIso
      });
      if (days === null) {
        // Also clear via follow-up API if clearing
        banner = 'Reminder note logged.';
      } else {
        banner = `Reminder scheduled for +${days} day(s).`;
      }
    } catch (err: any) {
      actionError = err?.detail || err?.message || 'Failed to update reminder.';
    }
  }

  async function handleConvertLead(e: SubmitEvent) {
    e.preventDefault();
    if (!lead || converting) return;
    converting = true;
    actionError = '';
    try {
      lead = await convertLeadToHead(lead.id, {
        firstName: convertFirstName.trim() || null,
        lastName: convertLastName.trim() || null,
        email: convertEmail.trim() || null,
        nationality: convertNationality.trim() || null,
        address: convertAddress.trim() || null
      });
      showConvertForm = false;
      banner = `Lead converted to Customer Head #${lead.convertedHeadId}.`;
    } catch (err: any) {
      if (err?.errors && typeof err.errors === 'object') {
        actionError = Object.values(err.errors).flat().join(' ');
      } else {
        actionError = err?.detail || err?.message || 'Failed to convert lead to customer head.';
      }
    } finally {
      converting = false;
    }
  }

  async function handleArchive() {
    if (!lead) return;
    if (!confirm(`Archive lead "${lead.name}"?`)) return;
    try {
      await archiveLead(lead.id);
      goto('/leads');
    } catch (err: any) {
      actionError = err?.detail || err?.message || 'Unable to archive lead.';
    }
  }

  function openQuotationWithLead() {
    if (!lead) return;
    const params = new URLSearchParams({
      leadId: String(lead.id),
      name: lead.name || '',
      contact: `${lead.countryCode || ''} ${lead.mobileNo || ''}`.trim()
    });
    if (lead.email) params.set('email', lead.email);
    if (lead.convertedHeadId) params.set('headId', String(lead.convertedHeadId));
    goto(`/quotations/new?${params.toString()}`);
  }

  function openItineraryWithLead() {
    if (!lead) return;
    const params = new URLSearchParams({
      leadId: String(lead.id),
      name: lead.name || '',
      contact: `${lead.countryCode || ''} ${lead.mobileNo || ''}`.trim()
    });
    if (lead.email) params.set('email', lead.email);
    if (lead.convertedHeadId) params.set('headId', String(lead.convertedHeadId));
    goto(`/itineraries/new?${params.toString()}`);
  }

  function parseServices(servicesJson?: string | null): string[] {
    try {
      const arr = JSON.parse(servicesJson || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return servicesJson ? [servicesJson] : [];
    }
  }
</script>

<PageHeader
  title={lead ? lead.name : 'Lead CRM Details'}
  description={lead ? `${lead.countryCode} ${lead.mobileNo} · Source: ${lead.leadSource || 'Direct'}` : 'View prospect profile, follow-up timeline, and conversion actions.'}
>
  <div class="flex flex-wrap items-center gap-2">
    {#if lead}
      <Button onclick={() => (showFollowUpModal = true)} size="sm" class="gap-1.5">
        <CheckCircle2 class="h-3.5 w-3.5" />
        <span>Followed Up</span>
      </Button>
    {/if}
    <Button onclick={loadLead} variant="outline" size="sm" class="gap-1.5" disabled={loading}>
      <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
      <span>Refresh</span>
    </Button>
    <Button onclick={() => goto('/leads')} variant="outline" size="sm" class="gap-1.5">
      <ChevronLeft class="h-4 w-4" />
      <span>Back to Leads</span>
    </Button>
  </div>
</PageHeader>

{#if error}
  <div class="space-y-6">
    <Alert.Root variant="destructive">
      <AlertCircle class="h-5 w-5" />
      <Alert.Title>Failed to load lead</Alert.Title>
      <Alert.Description class="mt-2 text-sm">{error}</Alert.Description>
    </Alert.Root>
    <Button onclick={() => goto('/leads')}>Return to Leads CRM</Button>
  </div>

{:else if loading}
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <div class="lg:col-span-2 space-y-6">
      <Card><CardContent class="pt-6"><Skeleton class="h-40 w-full" /></CardContent></Card>
      <Card><CardContent class="pt-6"><Skeleton class="h-56 w-full" /></CardContent></Card>
    </div>
    <div class="space-y-6">
      <Card><CardContent class="pt-6"><Skeleton class="h-48 w-full" /></CardContent></Card>
    </div>
  </div>

{:else if lead}
  {@const remState = getReminderState(lead.reminderDate, lead.status)}
  {@const servicesList = parseServices(lead.services)}

  <div class="space-y-5">
    {#if banner}
      <div class="rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40 px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
        <span>{banner}</span>
        <button type="button" onclick={() => (banner = '')} class="font-bold cursor-pointer">✕</button>
      </div>
    {/if}

    {#if actionError}
      <Alert.Root variant="destructive">
        <AlertCircle class="h-4 w-4" />
        <Alert.Description class="text-xs">{actionError}</Alert.Description>
      </Alert.Root>
    {/if}

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <!-- LEFT COLUMN: Profile & Activity Timeline -->
      <div class="lg:col-span-2 space-y-6">
        <Card class="bg-card">
          <CardHeader class="border-b border-border flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle class="text-base font-semibold">Prospect Profile & Inquiry</CardTitle>
              <CardDescription class="text-xs">Contact channels, interested travel services, and lead value.</CardDescription>
            </div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded text-xs font-semibold border bg-muted text-foreground">
                {lead.priority || 'Warm'}
              </span>
              <StatusBadge status={lead.status} />
            </div>
          </CardHeader>
          <CardContent class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span class="text-muted-foreground block mb-1">Phone Number</span>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono font-semibold text-sm text-foreground">{lead.countryCode} {lead.mobileNo}</span>
                  <a
                    href={formatTelHref(lead.countryCode, lead.mobileNo)}
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border hover:bg-muted text-[11px] font-semibold"
                  >
                    <Phone class="h-3 w-3 text-primary" />
                    <span>Call</span>
                  </a>
                  <a
                    href={formatWhatsAppUrl(lead.countryCode, lead.mobileNo)}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-semibold"
                  >
                    <MessageSquare class="h-3 w-3" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              <div>
                <span class="text-muted-foreground block mb-1">Email</span>
                {#if lead.email}
                  <a href={`mailto:${lead.email}`} class="inline-flex items-center gap-1 text-primary hover:underline font-medium">
                    <Mail class="h-3.5 w-3.5" />
                    <span>{lead.email}</span>
                  </a>
                {:else}
                  <span class="text-muted-foreground">Not recorded</span>
                {/if}
              </div>

              <div>
                <span class="text-muted-foreground block mb-1">Estimated Deal Value</span>
                <span class="font-mono font-bold text-foreground text-sm">
                  {lead.estimatedValue != null ? formatMoney(lead.estimatedValue) : '—'}
                </span>
              </div>

              <div>
                <span class="text-muted-foreground block mb-1">Follow-Up Stats</span>
                <span class="font-medium text-foreground">
                  {lead.followUpCount ?? 0} follow-up{(lead.followUpCount ?? 0) === 1 ? '' : 's'}
                  {#if lead.lastFollowedUpAt}
                    · Last on {formatDateTime(lead.lastFollowedUpAt)}
                  {/if}
                </span>
              </div>
            </div>

            <div>
              <span class="text-xs text-muted-foreground block mb-1.5">Interested Services</span>
              <div class="flex flex-wrap gap-1.5">
                {#each servicesList as srv}
                  <span class="px-2.5 py-0.5 rounded-md border border-border bg-muted/40 text-xs font-medium text-foreground">
                    {srv}
                  </span>
                {/each}
              </div>
            </div>

            {#if lead.description}
              <div class="pt-2 border-t border-border">
                <span class="text-xs text-muted-foreground block mb-1">Description / Inquiry Notes</span>
                <p class="text-xs text-foreground leading-relaxed whitespace-pre-wrap">{lead.description}</p>
              </div>
            {/if}
          </CardContent>
        </Card>

        <!-- Activity Composer + Timeline -->
        <Card class="bg-card">
          <CardHeader class="border-b border-border">
            <CardTitle class="text-base font-semibold">Follow-Up & Activity Timeline</CardTitle>
            <CardDescription class="text-xs">Log calls, WhatsApp messages, emails, notes, or schedule follow-ups.</CardDescription>
          </CardHeader>
          <CardContent class="space-y-6">
            <form onsubmit={handleLogActivity} class="space-y-3 p-4 rounded-lg border border-border bg-muted/20">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label for="actTypeSelect" class="text-[11px] font-semibold text-muted-foreground block mb-1">Activity Type</label>
                  <select
                    id="actTypeSelect"
                    bind:value={activityType}
                    class="w-full h-9 px-2.5 rounded border border-border bg-background text-xs text-foreground"
                  >
                    <option value="Note">Note</option>
                    <option value="Call">Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                    <option value="Quotation">Quotation</option>
                  </select>
                </div>

                <div>
                  <label for="actOutcomeInput" class="text-[11px] font-semibold text-muted-foreground block mb-1">Outcome (Optional)</label>
                  <Input id="actOutcomeInput" bind:value={activityOutcome} placeholder="Connected, Interested..." class="h-9 text-xs" />
                </div>

                <div>
                  <label for="actNextRemInput" class="text-[11px] font-semibold text-muted-foreground block mb-1">Next Reminder (Optional)</label>
                  <Input id="actNextRemInput" type="datetime-local" bind:value={activityNextReminder} class="h-9 text-xs" />
                </div>
              </div>

              <div>
                <textarea
                  rows="2"
                  bind:value={activityNote}
                  placeholder="Write follow-up summary or internal note..."
                  class="w-full px-3 py-2 rounded border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                ></textarea>
              </div>

              <div class="flex justify-end">
                <Button type="submit" size="sm" disabled={postingActivity} class="gap-1.5">
                  <Send class="h-3.5 w-3.5" />
                  <span>{postingActivity ? 'Logging...' : 'Log Activity'}</span>
                </Button>
              </div>
            </form>

            <!-- Timeline List -->
            <div class="space-y-3">
              {#if !lead.activities || lead.activities.length === 0}
                <p class="text-xs text-muted-foreground italic text-center py-6">No CRM activities logged yet.</p>
              {:else}
                {#each lead.activities as act (act.id)}
                  <div class="p-3.5 rounded-lg border border-border bg-background space-y-1.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                          {act.activityType}
                        </span>
                        {#if act.outcome}
                          <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-muted text-foreground border border-border">
                            {act.outcome}
                          </span>
                        {/if}
                      </div>
                      <span class="text-[11px] font-mono text-muted-foreground">
                        {formatDateTime(act.createdAt)} {act.createdByName ? `· ${act.createdByName}` : ''}
                      </span>
                    </div>
                    {#if act.note}
                      <p class="text-xs text-foreground whitespace-pre-wrap">{act.note}</p>
                    {/if}
                    {#if act.nextReminderDate}
                      <div class="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                        <Calendar class="h-3 w-3" />
                        <span>Next reminder: {formatDateTime(act.nextReminderDate)}</span>
                      </div>
                    {/if}
                  </div>
                {/each}
              {/if}
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- RIGHT COLUMN: Stage, Reminder, Conversion -->
      <div class="space-y-6">
        <Card class="bg-card">
          <CardHeader class="border-b border-border">
            <CardTitle class="text-base font-semibold">Pipeline Stage</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            <div class="grid grid-cols-2 gap-2">
              {#each PIPELINE_STAGES as st}
                <button
                  type="button"
                  disabled={updatingStage}
                  onclick={() => handleStageChange(st.value)}
                  class="px-2.5 py-2 rounded-md border text-xs font-semibold text-left cursor-pointer transition-colors {lead.status === st.value
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background border-border text-foreground hover:bg-muted'}"
                >
                  {st.label}
                </button>
              {/each}
            </div>

            {#if lead.status === 'Lost' || lostReasonInput}
              <div class="pt-2 border-t border-border space-y-1.5">
                <label for="lostReasonBox" class="text-xs font-semibold text-muted-foreground block">Lost Reason</label>
                <Input id="lostReasonBox" bind:value={lostReasonInput} placeholder="Reason prospect did not convert..." />
              </div>
            {/if}
          </CardContent>
        </Card>

        <Card class="bg-card">
          <CardHeader class="border-b border-border">
            <CardTitle class="text-base font-semibold">Follow-Up Reminder</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3 text-xs">
            {#if lead.reminderDate}
              <div class="p-3 rounded-lg border {remState === 'overdue' || remState === 'today' ? 'border-red-300 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'}">
                <div class="font-semibold flex items-center gap-1.5">
                  <Calendar class="h-3.5 w-3.5" />
                  <span>{formatDateTime(lead.reminderDate)}</span>
                </div>
                <p class="mt-1 text-[11px] opacity-85">
                  {remState === 'overdue' ? 'Overdue follow-up reminder' : remState === 'today' ? 'Due today' : 'Scheduled reminder'}
                </p>
              </div>
            {:else}
              <p class="text-muted-foreground">No active reminder scheduled.</p>
            {/if}

            <div class="flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" onclick={() => handleSnoozeReminder(1)}>+1 Day</Button>
              <Button size="xs" variant="outline" onclick={() => handleSnoozeReminder(3)}>+3 Days</Button>
              <Button size="xs" variant="outline" onclick={() => handleSnoozeReminder(7)}>+1 Week</Button>
            </div>
          </CardContent>
        </Card>

        <Card class="bg-card">
          <CardHeader class="border-b border-border">
            <CardTitle class="text-base font-semibold">Conversion & Actions</CardTitle>
          </CardHeader>
          <CardContent class="space-y-3">
            {#if lead.convertedHeadId}
              <div class="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 text-xs space-y-2">
                <div class="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <UserCheck class="h-4 w-4" />
                  <span>Converted to Customer Head #{lead.convertedHeadId}</span>
                </div>
                <Button size="sm" variant="outline" onclick={() => goto(`/heads/${lead?.convertedHeadId}/statement`)} class="w-full">
                  View Customer Statement
                </Button>
              </div>
            {:else if !showConvertForm}
              <Button size="default" onclick={() => (showConvertForm = true)} class="w-full gap-1.5">
                <UserCheck class="h-4 w-4" />
                <span>Convert to Customer Head</span>
              </Button>
            {:else}
              <form onsubmit={handleConvertLead} class="space-y-2.5 p-3 rounded-lg border border-border bg-muted/20 text-xs">
                <div class="font-semibold text-foreground">Create / Link Customer Head</div>
                <div class="grid grid-cols-2 gap-2">
                  <Input bind:value={convertFirstName} placeholder="First Name" required />
                  <Input bind:value={convertLastName} placeholder="Last Name" />
                </div>
                <Input type="email" bind:value={convertEmail} placeholder="Email (optional fallback used)" />
                <div class="grid grid-cols-2 gap-2">
                  <Input bind:value={convertNationality} placeholder="Nationality" />
                  <Input bind:value={convertAddress} placeholder="Address" />
                </div>
                <div class="flex gap-2 pt-1">
                  <Button type="button" size="sm" variant="outline" onclick={() => (showConvertForm = false)} class="flex-1">Cancel</Button>
                  <Button type="submit" size="sm" disabled={converting} class="flex-1">
                    {converting ? 'Converting...' : 'Confirm'}
                  </Button>
                </div>
              </form>
            {/if}

            <Button size="default" variant="outline" onclick={openItineraryWithLead} class="w-full gap-1.5">
              <Route class="h-4 w-4 text-primary" />
              <span>Build Itinerary</span>
            </Button>

            <Button size="default" variant="outline" onclick={openQuotationWithLead} class="w-full gap-1.5">
              <FileSpreadsheet class="h-4 w-4 text-primary" />
              <span>Create Quotation</span>
            </Button>

            <div class="pt-2 border-t border-border">
              <Button
                size="sm"
                variant="outline"
                onclick={handleArchive}
                class="w-full gap-1.5 border-red-300 text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/20"
              >
                <Trash2 class="h-3.5 w-3.5" />
                <span>Archive Lead</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>

  <FollowUpModal
    lead={lead}
    open={showFollowUpModal}
    onClose={() => (showFollowUpModal = false)}
    onSuccess={(updated) => {
      lead = updated;
      banner = `Lead marked as ${updated.status} and follow-up logged.`;
    }}
  />
{/if}
