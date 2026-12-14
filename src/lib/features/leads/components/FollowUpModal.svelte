<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import {
    followUpLead,
    type LeadDetail,
    type LeadSummary
  } from '$lib/features/leads/api/leads-api';
  import { Calendar, CheckCircle2, Loader2, MessageSquare, Phone, Mail, X } from 'lucide-svelte';

  interface Props {
    lead: Pick<LeadSummary, 'id' | 'name' | 'countryCode' | 'mobileNo' | 'status'> | null;
    open: boolean;
    onClose: () => void;
    onSuccess?: (updated: LeadDetail) => void;
  }

  let { lead, open, onClose, onSuccess }: Props = $props();

  let channel = $state<'Call' | 'WhatsApp' | 'Email' | 'In-Person'>('Call');
  let outcome = $state('Connected');
  let nextStatus = $state('Followed Up');
  let note = $state('');
  let scheduleNext = $state(false);
  let nextReminderDate = $state('');
  let submitting = $state(false);
  let error = $state('');

  $effect(() => {
    if (open && lead) {
      channel = 'Call';
      outcome = 'Connected';
      nextStatus =
        lead.status === 'Qualified' || lead.status === 'Quotation Sent'
          ? lead.status
          : 'Followed Up';
      note = '';
      scheduleNext = false;
      nextReminderDate = '';
      error = '';
    }
  });

  function setPresetDays(days: number) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(10, 0, 0, 0);
    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    nextReminderDate = localIso;
    scheduleNext = true;
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!lead || submitting) return;

    if (scheduleNext && !nextReminderDate) {
      error = 'Select a next reminder date/time or choose Clear reminder.';
      return;
    }

    submitting = true;
    error = '';

    try {
      const updated = await followUpLead(lead.id, {
        channel,
        outcome,
        note: note.trim() || null,
        nextStatus,
        clearReminder: !scheduleNext,
        nextReminderDate: scheduleNext && nextReminderDate ? new Date(nextReminderDate).toISOString() : null
      });
      onSuccess?.(updated);
      onClose();
    } catch (err: any) {
      error = err?.detail || err?.message || 'Failed to save follow-up.';
    } finally {
      submitting = false;
    }
  }
</script>

{#if open && lead}
  <div
    class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
    onclick={(e) => e.target === e.currentTarget && onClose()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onkeydown={(e) => e.key === 'Escape' && onClose()}
  >
    <div class="bg-card border border-border rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
      <div class="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div>
          <h3 class="text-sm font-bold text-foreground flex items-center gap-2">
            <CheckCircle2 class="h-4 w-4 text-primary" />
            <span>Mark Lead Followed Up</span>
          </h3>
          <p class="text-xs text-muted-foreground mt-0.5">
            {lead.name} {lead.mobileNo ? `· ${lead.countryCode || ''} ${lead.mobileNo}` : ''}
          </p>
        </div>
        <button
          type="button"
          onclick={onClose}
          class="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          aria-label="Close"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <form onsubmit={handleSubmit} class="p-5 space-y-4">
        {#if error}
          <div class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        {/if}

        <div class="space-y-1.5">
          <span class="text-xs font-semibold text-muted-foreground block">Channel</span>
          <div class="grid grid-cols-4 gap-2">
            {#each ['Call', 'WhatsApp', 'Email', 'In-Person'] as const as ch}
              <button
                type="button"
                onclick={() => (channel = ch)}
                class="px-2 py-1.5 rounded-md border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors {channel === ch
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background border-border text-muted-foreground hover:text-foreground'}"
              >
                {#if ch === 'Call'}
                  <Phone class="h-3 w-3" />
                {:else if ch === 'WhatsApp'}
                  <MessageSquare class="h-3 w-3" />
                {:else if ch === 'Email'}
                  <Mail class="h-3 w-3" />
                {/if}
                <span>{ch}</span>
              </button>
            {/each}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="fuOutcomeSelect" class="text-xs font-semibold text-muted-foreground block">Outcome</label>
            <select
              id="fuOutcomeSelect"
              bind:value={outcome}
              class="w-full h-9 px-2.5 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            >
              <option value="Connected">Connected</option>
              <option value="No Answer">No Answer</option>
              <option value="Callback Requested">Callback Requested</option>
              <option value="Interested">Interested</option>
              <option value="Quotation Requested">Quotation Requested</option>
              <option value="Not Interested">Not Interested</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="fuStageSelect" class="text-xs font-semibold text-muted-foreground block">Pipeline Stage</label>
            <select
              id="fuStageSelect"
              bind:value={nextStatus}
              class="w-full h-9 px-2.5 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            >
              <option value="Followed Up">Followed Up</option>
              <option value="Qualified">Qualified</option>
              <option value="Quotation Sent">Quotation Sent</option>
              <option value="Completed">Completed</option>
              <option value="Lost">Lost</option>
            </select>
          </div>
        </div>

        <div class="space-y-1.5">
          <label for="fuNoteInput" class="text-xs font-semibold text-muted-foreground block">Follow-Up Notes</label>
          <textarea
            id="fuNoteInput"
            rows="3"
            bind:value={note}
            placeholder="Summarize conversation, customer requirements, or next steps..."
            class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 resize-y"
          ></textarea>
        </div>

        <div class="space-y-2 p-3 rounded-lg border border-border bg-muted/20">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Calendar class="h-3.5 w-3.5 text-primary" />
              <span>Next Follow-Up Reminder</span>
            </span>
            <label class="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={!scheduleNext}
                onchange={(e) => (scheduleNext = !e.currentTarget.checked)}
                class="accent-primary"
              />
              <span>Clear reminder</span>
            </label>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick={() => setPresetDays(1)} class="px-2 py-1 rounded border border-border bg-background hover:bg-muted text-[11px] font-medium cursor-pointer">
              Tomorrow
            </button>
            <button type="button" onclick={() => setPresetDays(3)} class="px-2 py-1 rounded border border-border bg-background hover:bg-muted text-[11px] font-medium cursor-pointer">
              In 3 Days
            </button>
            <button type="button" onclick={() => setPresetDays(7)} class="px-2 py-1 rounded border border-border bg-background hover:bg-muted text-[11px] font-medium cursor-pointer">
              Next Week
            </button>
          </div>

          {#if scheduleNext}
            <input
              type="datetime-local"
              bind:value={nextReminderDate}
              class="w-full h-9 px-3 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          {/if}
        </div>

        <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="default" onclick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" size="default" disabled={submitting} class="gap-1.5">
            {#if submitting}
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            {:else}
              <CheckCircle2 class="h-4 w-4" />
              <span>Save Follow-Up</span>
            {/if}
          </Button>
        </div>
      </form>
    </div>
  </div>
{/if}
