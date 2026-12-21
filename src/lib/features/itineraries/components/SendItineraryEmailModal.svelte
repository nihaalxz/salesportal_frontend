<script lang="ts">
  import { goto } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import * as Alert from '$lib/components/ui/alert';
  import {
    getEmailAccountStatus,
    sendEmailMessage,
    type EmailAccountStatus
  } from '$lib/features/email/api/email-api';
  import {
    downloadItineraryPdf,
    updateItineraryStatus,
    type ItineraryDetail
  } from '$lib/features/itineraries/api/itinerary-api';
  import { AlertCircle, CheckCircle2, Loader2, Mail, Paperclip, Send, X } from 'lucide-svelte';

  interface Props {
    itinerary: ItineraryDetail | null;
    open: boolean;
    onClose: () => void;
    onSent?: (updated: ItineraryDetail) => void;
  }

  let { itinerary, open, onClose, onSent }: Props = $props();

  let statusLoading = $state(false);
  let emailStatus = $state<EmailAccountStatus | null>(null);
  let selectedAccountId = $state<number | null>(null);
  let to = $state('');
  let cc = $state('');
  let subject = $state('');
  let messageBody = $state('');
  let sending = $state(false);
  let errorMsg = $state('');

  $effect(() => {
    if (open && itinerary) {
      to = itinerary.clientEmail || '';
      cc = '';
      subject = `Travel Itinerary: ${itinerary.title} (${itinerary.documentNumber})`;
      const destPart = itinerary.destinations ? ` for ${itinerary.destinations}` : '';
      messageBody = [
        `Dear ${itinerary.clientName || 'Valued Client'},`,
        '',
        `Please find attached your personalized ${itinerary.durationDays}-day / ${itinerary.nights}-night travel itinerary${destPart} (${itinerary.title}).`,
        '',
        'Kindly review the day-by-day schedule, accommodation details, and inclusions in the attached PDF. Let us know if you would like any adjustments or are ready to proceed with booking.',
        '',
        'Warm regards,',
        itinerary.salesmanName || 'Texas Travel & Tourism Team'
      ].join('\n');
      errorMsg = '';
      loadAccountStatus();
    }
  });

  async function loadAccountStatus() {
    statusLoading = true;
    try {
      const res = await getEmailAccountStatus();
      emailStatus = res;
      selectedAccountId = res.activeAccountId ?? res.accounts?.[0]?.id ?? null;
    } catch (err: any) {
      errorMsg = err?.message || 'Unable to check connected email account.';
    } finally {
      statusLoading = false;
    }
  }

  async function handleSend(e: SubmitEvent) {
    e.preventDefault();
    if (!itinerary || sending) return;
    if (!to.trim()) {
      errorMsg = 'Recipient email address is required.';
      return;
    }

    sending = true;
    errorMsg = '';

    try {
      const pdfBlob = await downloadItineraryPdf(itinerary.id);
      const pdfFile = new File([pdfBlob], `${itinerary.documentNumber}.pdf`, {
        type: 'application/pdf'
      });

      const escapedHtml = messageBody
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');

      await sendEmailMessage({
        to: to.trim(),
        cc: cc.trim() || undefined,
        subject: subject.trim(),
        textBody: messageBody,
        htmlBody: `<div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #1e293b;">${escapedHtml}</div>`,
        attachments: [pdfFile],
        accountId: selectedAccountId
      });

      let updated = itinerary;
      if ((itinerary.status || '').toLowerCase() === 'draft') {
        updated = await updateItineraryStatus(itinerary.id, 'Shared');
      }
      onSent?.(updated);
      onClose();
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to send itinerary email.';
    } finally {
      sending = false;
    }
  }
</script>

{#if open && itinerary}
  <div
    class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
    onclick={(e) => e.target === e.currentTarget && onClose()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    onkeydown={(e) => e.key === 'Escape' && onClose()}
  >
    <div class="bg-card border border-border rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
      <div class="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/20">
        <div>
          <h3 class="text-sm font-bold text-foreground flex items-center gap-2">
            <Mail class="h-4 w-4 text-primary" />
            <span>Email Itinerary PDF</span>
          </h3>
          <p class="text-[11px] text-muted-foreground mt-0.5 font-mono">
            {itinerary.documentNumber} · {itinerary.title}
          </p>
        </div>
        <button
          type="button"
          onclick={onClose}
          class="text-muted-foreground hover:text-foreground p-1 rounded-md cursor-pointer"
          aria-label="Close modal"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <form onsubmit={handleSend} class="p-5 space-y-4 text-xs">
        {#if errorMsg}
          <Alert.Root variant="destructive" class="py-2.5">
            <AlertCircle class="h-4 w-4" />
            <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
          </Alert.Root>
        {/if}

        {#if statusLoading}
          <div class="flex items-center gap-2 text-muted-foreground py-2">
            <Loader2 class="h-4 w-4 animate-spin" />
            <span>Checking connected mailbox...</span>
          </div>
        {:else if emailStatus && !emailStatus.isConnected}
          <div class="p-3.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700 text-amber-900 dark:text-amber-200 space-y-2">
            <div class="font-semibold">No mailbox connected</div>
            <p class="text-[11px] opacity-90">
              Connect your company or Gmail mailbox first in the Email Center to send itinerary PDFs directly.
            </p>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onclick={() => {
                onClose();
                goto('/email');
              }}
            >
              Go to Email Settings
            </Button>
          </div>
        {:else}
          {#if emailStatus?.accounts && emailStatus.accounts.length > 1}
            <div class="space-y-1">
              <label for="itineraryEmailFrom" class="font-semibold text-foreground block">Send From</label>
              <select
                id="itineraryEmailFrom"
                bind:value={selectedAccountId}
                class="w-full h-9 px-3 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {#each emailStatus.accounts as acc}
                  <option value={acc.id}>{acc.displayName ? `${acc.displayName} (${acc.emailAddress})` : acc.emailAddress}</option>
                {/each}
              </select>
            </div>
          {:else if emailStatus?.emailAddress}
            <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 class="h-3.5 w-3.5 shrink-0" />
              <span>Sending from <strong>{emailStatus.emailAddress}</strong></span>
            </div>
          {/if}

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="itineraryEmailTo" class="font-semibold text-foreground block">Recipient Email *</label>
              <Input
                id="itineraryEmailTo"
                type="email"
                bind:value={to}
                placeholder="client@example.com"
                required
              />
            </div>
            <div class="space-y-1">
              <label for="itineraryEmailCc" class="font-semibold text-foreground block">CC (Optional)</label>
              <Input
                id="itineraryEmailCc"
                type="text"
                bind:value={cc}
                placeholder="cc1@example.com, cc2@example.com"
              />
            </div>
          </div>

          <div class="space-y-1">
            <label for="itineraryEmailSubject" class="font-semibold text-foreground block">Subject *</label>
            <Input id="itineraryEmailSubject" bind:value={subject} required />
          </div>

          <div class="space-y-1">
            <label for="itineraryEmailBody" class="font-semibold text-foreground block">Message</label>
            <textarea
              id="itineraryEmailBody"
              rows={6}
              bind:value={messageBody}
              class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            ></textarea>
          </div>

          <div class="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted/30 text-[11px] text-muted-foreground">
            <Paperclip class="h-3.5 w-3.5 text-primary shrink-0" />
            <span>Attachment: <strong class="text-foreground font-mono">{itinerary.documentNumber}.pdf</strong> (generated automatically on send)</span>
          </div>
        {/if}

        <div class="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onclick={onClose}>Cancel</Button>
          <Button
            type="submit"
            size="sm"
            disabled={sending || statusLoading || (emailStatus !== null && !emailStatus.isConnected)}
            class="gap-1.5"
          >
            {#if sending}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              <span>Sending PDF...</span>
            {:else}
              <Send class="h-3.5 w-3.5" />
              <span>Send Itinerary</span>
            {/if}
          </Button>
        </div>
      </form>
    </div>
  </div>
{/if}
