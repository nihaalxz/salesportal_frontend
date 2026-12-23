<script lang="ts">
  import { formatDateTime } from '$lib/formatters/date';
  import { getFileUrl } from '$lib/api/client';
  import {
    getVisaCustomerReply,
    type VisaConsolidatedStatusSummary,
    type VisaCustomerReplyResponse
  } from '$lib/features/visas/api/visas-api';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import LiveVisaCheckModal from './LiveVisaCheckModal.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    FileWarning,
    Globe,
    History,
    Loader2,
    MessageSquare,
    RefreshCw,
    ShieldCheck,
    UserCheck
  } from 'lucide-svelte';

  interface Props {
    applicationId: number | string;
    summary: VisaConsolidatedStatusSummary | null;
    loading: boolean;
    errorMessage?: string;
    onRefresh: () => void;
  }

  let { applicationId, summary, loading, errorMessage = '', onRefresh }: Props = $props();

  let selectedTemplate = $state('');
  let replyData = $state<VisaCustomerReplyResponse | null>(null);
  let loadingReply = $state(false);
  let replyError = $state('');
  let copiedReply = $state(false);
  let showTimeline = $state(false);
  let showLiveModal = $state(false);

  $effect(() => {
    if (summary && !replyData && !loadingReply) {
      void loadReply();
    }
  });

  async function loadReply(template?: string) {
    loadingReply = true;
    replyError = '';
    try {
      const res = await getVisaCustomerReply(applicationId, template || undefined);
      replyData = res;
      selectedTemplate = res.templateKey;
    } catch (err: any) {
      replyError = err?.detail || err?.message || 'Unable to generate customer reply.';
    } finally {
      loadingReply = false;
    }
  }

  async function handleCopyReply() {
    if (!replyData?.replyText) return;
    try {
      await navigator.clipboard.writeText(replyData.replyText);
      copiedReply = true;
      setTimeout(() => {
        copiedReply = false;
      }, 2500);
    } catch {
      replyError = 'Clipboard copy failed. Please copy the text manually.';
    }
  }

  function freshnessBadgeMeta(freshness: string): { label: string; className: string } {
    switch (freshness) {
      case 'Verified':
        return {
          label: 'Verified',
          className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
        };
      case 'Stale':
        return {
          label: 'Stale (>24h)',
          className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        };
      case 'AwaitingOperatorConfirmation':
        return {
          label: 'Awaiting Operator Confirmation',
          className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
        };
      case 'TemporarilyUnavailable':
        return {
          label: 'Operations Temporarily Unavailable',
          className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
        };
      default:
        return {
          label: 'Unknown',
          className: 'bg-muted text-muted-foreground border-border'
        };
    }
  }

  function formatTs(ts?: string | null, fallback = 'Not recorded'): string {
    if (!ts) return fallback;
    try {
      return formatDateTime(ts);
    } catch {
      return ts;
    }
  }
</script>

<Card class="bg-card border-border">
  <CardHeader class="pb-3">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <CardTitle class="text-base flex items-center gap-2">
          <ShieldCheck class="h-4 w-4 text-primary" />
          <span>Visa Status Overview (Read-Only Self-Service)</span>
        </CardTitle>
        <CardDescription class="text-xs mt-0.5">
          Verified Sales &amp; Operations records. Refreshing reloads stored records and does not trigger a live government website check.
        </CardDescription>
      </div>
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        {#if summary?.availableApprovedVisaDocument}
          <Button
            size="sm"
            variant="default"
            href={getFileUrl(summary.availableApprovedVisaDocument)}
            target="_blank"
            class="h-8 text-xs gap-1.5"
          >
            <Download class="h-3.5 w-3.5" />
            <span>Download Visa</span>
          </Button>
        {/if}
        <Button
          size="sm"
          variant="secondary"
          onclick={() => (showLiveModal = true)}
          class="h-8 text-xs gap-1.5 cursor-pointer"
          title="Open on-demand live Bahrain eVisa enquiry check (does not alter saved ERP status)"
        >
          <Globe class="h-3.5 w-3.5 text-primary" />
          <span>Check Live Government Status</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onclick={() => {
            onRefresh();
            void loadReply(selectedTemplate);
          }}
          disabled={loading}
          class="h-8 text-xs gap-1.5 cursor-pointer"
          title="Reloads saved ERP status records without querying external government sites"
        >
          <RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
          <span>Refresh Info</span>
        </Button>
      </div>
    </div>
  </CardHeader>

  <CardContent class="space-y-4 text-xs">
    {#if errorMessage}
      <Alert.Root variant="destructive" class="py-2.5">
        <AlertCircle class="h-4 w-4" />
        <Alert.Description class="text-xs">{errorMessage}</Alert.Description>
      </Alert.Root>
    {:else if loading && !summary}
      <div class="space-y-3">
        <Skeleton class="h-16 w-full" />
        <Skeleton class="h-24 w-full" />
      </div>
    {:else if summary}
      {@const fMeta = freshnessBadgeMeta(summary.statusFreshness)}

      <!-- Status & Freshness Badges -->
      <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-border/60">
        <div class="flex items-center gap-1.5">
          <span class="text-muted-foreground">Govt Status:</span>
          <span class="px-2.5 py-0.5 rounded-full border font-semibold {fMeta.className}">
            {summary.governmentStatus}
          </span>
        </div>

        <span class="px-2.5 py-0.5 rounded-full border text-[11px] font-medium {fMeta.className}">
          Freshness: {fMeta.label}
        </span>

        <div class="flex items-center gap-1.5 ml-auto">
          <span class="text-muted-foreground">Processing:</span>
          <StatusBadge status={summary.processingStatus} />
        </div>
      </div>

      {#if summary.freshnessNotice}
        <div class="p-2.5 rounded-lg border bg-muted/40 border-border text-muted-foreground flex items-start gap-2">
          <Clock class="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <span>{summary.freshnessNotice}</span>
        </div>
      {/if}

      {#if summary.pendingFollowUpRequest}
        <Alert.Root class="py-2.5 bg-amber-500/10 border-amber-500/30">
          <FileWarning class="h-4 w-4 text-amber-600" />
          <Alert.Description class="text-xs text-foreground">
            <strong>Open Operations Request:</strong> {summary.pendingFollowUpRequest}
          </Alert.Description>
        </Alert.Root>
      {/if}

      {#if summary.missingDocuments.length > 0}
        <div class="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 space-y-1">
          <div class="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <FileWarning class="h-3.5 w-3.5" />
            <span>Missing / Required Items ({summary.missingDocuments.length})</span>
          </div>
          <ul class="list-disc list-inside text-[11px] text-foreground/90 space-y-0.5">
            {#each summary.missingDocuments as docItem}
              <li>{docItem}</li>
            {/each}
          </ul>
        </div>
      {/if}

      <!-- Consolidated Metadata Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 rounded-lg bg-muted/20 border border-border/60">
        <div>
          <span class="text-[11px] text-muted-foreground block">Govt Application No.</span>
          <span class="font-mono font-semibold text-foreground">{summary.governmentApplicationNumber || 'Not recorded'}</span>
        </div>
        <div>
          <span class="text-[11px] text-muted-foreground block">Assigned Operator</span>
          <span class="font-medium text-foreground inline-flex items-center gap-1">
            <UserCheck class="h-3.5 w-3.5 text-primary" />
            <span>{summary.assignedOperatorDisplayName || 'Unassigned / Queue'}</span>
          </span>
        </div>
        <div>
          <span class="text-[11px] text-muted-foreground block">Last Verified Govt Status</span>
          <span class="font-medium text-foreground">
            {formatTs(summary.lastVerifiedGovernmentStatusUtc, 'Not yet verified')}
            {#if summary.governmentStatusSource}
              <span class="text-[10px] text-muted-foreground">({summary.governmentStatusSource})</span>
            {/if}
          </span>
        </div>
        <div>
          <span class="text-[11px] text-muted-foreground block">Last Portal Check Logged</span>
          <span class="font-medium text-foreground">{formatTs(summary.lastGovernmentPortalCheckUtc, 'None recorded')}</span>
        </div>
        <div>
          <span class="text-[11px] text-muted-foreground block">Next Scheduled Check</span>
          <span class="font-medium text-foreground">{formatTs(summary.nextScheduledCheckUtc, 'Not scheduled')}</span>
        </div>
        <div>
          <span class="text-[11px] text-muted-foreground block">Submitted</span>
          <span class="font-medium text-foreground">{formatTs(summary.submissionDateUtc)}</span>
        </div>
      </div>

      <!-- Multiple Applicants Independent Statuses -->
      {#if summary.applicants.length > 0}
        <div class="space-y-2">
          <div class="font-semibold text-muted-foreground text-[11px] uppercase tracking-wider">
            Applicant Status Breakdown ({summary.applicants.length})
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {#each summary.applicants as appItem (appItem.applicantId)}
              {@const aMeta = freshnessBadgeMeta(appItem.statusFreshness)}
              <div class="p-2.5 rounded-lg border border-border bg-background space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-foreground truncate">{appItem.fullName}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold border {aMeta.className}">
                    {appItem.governmentStatus}
                  </span>
                </div>
                <div class="text-[11px] text-muted-foreground flex flex-wrap gap-x-2">
                  <span>Ref: <strong class="font-mono text-foreground">{appItem.govtApplicationNo || 'N/A'}</strong></span>
                  <span>Freshness: {aMeta.label}</span>
                </div>
                {#if appItem.missingDocuments.length > 0}
                  <div class="text-[10px] text-amber-700 dark:text-amber-300">
                    Missing: {appItem.missingDocuments.join(', ')}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Deterministic WhatsApp-Ready Customer Reply Generator -->
      <div class="p-3.5 rounded-lg border border-border bg-muted/15 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-semibold text-foreground flex items-center gap-1.5">
            <MessageSquare class="h-3.5 w-3.5 text-primary" />
            <span>Customer Reply Draft (WhatsApp-Ready, Verified Facts Only)</span>
          </div>

          <div class="flex items-center gap-2">
            <select
              aria-label="Customer reply template"
              bind:value={selectedTemplate}
              onchange={() => loadReply(selectedTemplate)}
              class="h-7 rounded border border-input bg-background px-2 text-xs text-foreground"
            >
              {#each replyData?.availableTemplates ?? [] as tpl}
                <option value={tpl.key}>{tpl.label}</option>
              {/each}
            </select>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onclick={handleCopyReply}
              disabled={loadingReply || !replyData?.replyText}
              class="h-7 text-xs gap-1.5 cursor-pointer"
            >
              {#if copiedReply}
                <Check class="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied</span>
              {:else}
                <Copy class="h-3.5 w-3.5" />
                <span>Copy Reply</span>
              {/if}
            </Button>
          </div>
        </div>

        {#if loadingReply}
          <div class="flex items-center gap-2 text-muted-foreground py-2">
            <Loader2 class="h-3.5 w-3.5 animate-spin" />
            <span>Preparing verified reply template...</span>
          </div>
        {:else if replyError}
          <div class="text-destructive text-[11px]">{replyError}</div>
        {:else if replyData}
          <pre class="p-2.5 rounded bg-background border border-border text-xs whitespace-pre-wrap font-sans leading-relaxed text-foreground">{replyData.replyText}</pre>
          <div class="text-[10px] text-muted-foreground">
            Manual copy only — no WhatsApp messages are sent automatically, and no passport numbers or estimated approval dates are included.
          </div>
        {/if}
      </div>

      <!-- Application Timeline Toggle -->
      {#if summary.timeline.length > 0}
        <div class="border-t border-border/60 pt-2.5">
          <button
            type="button"
            onclick={() => showTimeline = !showTimeline}
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            <History class="h-3.5 w-3.5" />
            <span>{showTimeline ? 'Hide' : 'Show'} Application Timeline ({summary.timeline.length})</span>
          </button>

          {#if showTimeline}
            <div class="mt-2.5 space-y-2 border-l-2 border-border pl-3">
              {#each summary.timeline as entry}
                <div class="text-[11px]">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold text-foreground">{entry.status}</span>
                    <Badge variant="outline" class="text-[9px] py-0">{entry.verificationStatus}</Badge>
                    <span class="text-muted-foreground">{formatTs(entry.timestampUtc)}</span>
                  </div>
                  {#if entry.details}
                    <div class="text-muted-foreground mt-0.5">{entry.details}</div>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  </CardContent>
</Card>

<LiveVisaCheckModal
  open={showLiveModal}
  applicationId={applicationId}
  documentNumber={summary?.applicationReference ?? null}
  applicants={(summary?.applicants ?? []).map((a) => ({
    applicantId: a.applicantId,
    fullName: a.fullName,
    govtApplicationNo: a.govtApplicationNo
  }))}
  onClose={() => (showLiveModal = false)}
/>
