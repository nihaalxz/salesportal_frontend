<script lang="ts">
  import { formatDateTime } from '$lib/formatters/date';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import * as Alert from '$lib/components/ui/alert';
  import {
    streamLiveVisaStatus,
    type LiveVisaProgressStepDto,
    type LiveVisaStatusResponse
  } from '$lib/features/visas/api/visas-api';
  import {
    AlertTriangle,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    ExternalLink,
    Globe,
    Loader2,
    ShieldAlert,
    Square,
    X
  } from 'lucide-svelte';

  export interface LiveApplicantOption {
    applicantId: number;
    fullName: string;
    govtApplicationNo?: string | null;
    passportNo?: string | null;
  }

  interface Props {
    open: boolean;
    applicationId: number | string;
    documentNumber?: string | null;
    applicants?: LiveApplicantOption[];
    onClose: () => void;
  }

  let {
    open,
    applicationId,
    documentNumber = null,
    applicants = [],
    onClose
  }: Props = $props();

  let selectedApplicantId = $state<number | null>(null);
  let isChecking = $state(false);
  let liveSteps = $state<LiveVisaProgressStepDto[]>([]);
  let result = $state<LiveVisaStatusResponse | null>(null);
  let errorMsg = $state('');
  let copied = $state(false);
  let abortController: AbortController | null = null;

  $effect(() => {
    if (open) {
      if (applicants.length === 1 && selectedApplicantId === null) {
        selectedApplicantId = applicants[0].applicantId;
      } else if (applicants.length > 1 && selectedApplicantId === null) {
        selectedApplicantId = applicants[0].applicantId;
      }
      if (applicants.length <= 1 && !result && !isChecking && !errorMsg) {
        void runLiveCheck();
      }
    }
  });

  function stopCheck() {
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    isChecking = false;
  }

  function handleClose() {
    stopCheck();
    result = null;
    liveSteps = [];
    errorMsg = '';
    onClose();
  }

  async function runLiveCheck() {
    if (!applicationId || isChecking) return;

    isChecking = true;
    errorMsg = '';
    result = null;
    liveSteps = [];
    abortController = new AbortController();

    try {
      const finalResp = await streamLiveVisaStatus(
        applicationId,
        selectedApplicantId,
        (step) => {
          liveSteps = [...liveSteps, step];
        },
        abortController.signal
      );
      result = finalResp;
      if (finalResp.executedSteps && finalResp.executedSteps.length > 0) {
        liveSteps = finalResp.executedSteps;
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        errorMsg = err?.detail || err?.message || 'Live Bahrain eVisa check failed.';
      }
    } finally {
      isChecking = false;
      abortController = null;
    }
  }

  async function copyVerifiedSummary() {
    if (!result) return;
    const lines = [
      `Visa Reference: ${result.documentNumber}`,
      `Applicant: ${result.applicantName} (Passport: ${displayPassport(result)})`,
      `Govt Application No: ${maskLastThree(result.governmentApplicationNumber)}`,
      `Live Lookup Outcome: ${result.lookupOutcome}`,
      `Live Government Status: ${result.governmentStatus || 'Not confirmed'}`,
      `Existing ERP Status: ${result.existingErpProcessingStatus} / ${result.existingErpGovernmentStatus}`,
      `Checked At: ${result.checkedAtUtc}`,
      `Source: ${result.source}`
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      errorMsg = 'Clipboard copy failed.';
    }
  }

  function maskLastThree(value?: string | null): string {
    if (!value) return '—';
    const clean = value.trim();
    if (!clean) return '—';
    if (clean.length <= 3) return '*'.repeat(clean.length);
    return `${clean.slice(0, -3)}***`;
  }

  function displayPassport(res: LiveVisaStatusResponse): string {
    const matched = applicants.find((a) => a.applicantId === res.applicantId);
    const raw = matched?.passportNo?.trim();
    return raw || res.maskedPassportNumber || '—';
  }

  function isAwaitingOperatorUpload(res: LiveVisaStatusResponse): boolean {
    return res.lookupOutcome === 'MissingApplicantData' || !res.governmentApplicationNumber?.trim();
  }

  function liveStatusTheme(res: LiveVisaStatusResponse): { cardClass: string; titleClass: string } {
    const norm = (res.governmentStatus || '').trim().toLowerCase();
    if (norm === 'approved' || norm === 'printed') {
      return {
        cardClass: 'border-emerald-500/40 bg-emerald-500/10',
        titleClass: 'text-emerald-700 dark:text-emerald-300'
      };
    }
    if (norm === 'rejected' || norm === 'cancelled' || norm === 'expired') {
      return {
        cardClass: 'border-rose-500/40 bg-rose-500/10',
        titleClass: 'text-rose-700 dark:text-rose-300'
      };
    }
    if (
      isAwaitingOperatorUpload(res) ||
      norm === 'under review' ||
      norm === 'under processing' ||
      norm === 'awaiting payment' ||
      norm === 'additional documents required' ||
      norm === 'submitted / pending'
    ) {
      return {
        cardClass: 'border-amber-500/40 bg-amber-500/10',
        titleClass: 'text-amber-700 dark:text-amber-300'
      };
    }
    return {
      cardClass: 'border-border bg-muted/20',
      titleClass: 'text-primary'
    };
  }

  function fmtTs(ts?: string | null): string {
    if (!ts) return '—';
    try {
      return formatDateTime(ts);
    } catch {
      return ts;
    }
  }
</script>

{#if open}
  <div class="fixed inset-0 z-[100] bg-background/75 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="w-full max-w-xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
      <!-- Modal Header -->
      <div class="px-5 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <Globe class="h-4 w-4 text-primary shrink-0" />
            <h3 class="text-sm font-semibold text-foreground truncate">
              Live Bahrain eVisa Portal Check
            </h3>
          </div>
          <p class="text-[11px] text-muted-foreground mt-0.5 truncate">
            {documentNumber ?? `Visa #${applicationId}`}
          </p>
        </div>

        <button
          type="button"
          onclick={handleClose}
          class="text-muted-foreground hover:text-foreground p-1 rounded cursor-pointer"
          aria-label="Close modal"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Modal Body -->
      <div class="p-5 space-y-4 overflow-y-auto overflow-x-hidden text-xs">
        <!-- Multi-applicant Selector -->
        {#if applicants.length > 1}
          <div class="space-y-1.5 p-3 rounded-lg border border-border bg-muted/20">
            <label for="live-applicant-select" class="block text-[11px] font-semibold text-foreground">
              Select Applicant ({applicants.length} on booking)
            </label>
            <div class="flex gap-2">
              <select
                id="live-applicant-select"
                bind:value={selectedApplicantId}
                disabled={isChecking}
                class="flex-1 h-8 rounded border border-input bg-background px-2.5 text-xs text-foreground"
              >
                {#each applicants as appItem}
                  <option value={appItem.applicantId}>
                    {appItem.fullName} {appItem.govtApplicationNo ? `(${maskLastThree(appItem.govtApplicationNo)})` : ''}
                  </option>
                {/each}
              </select>
              <Button
                type="button"
                size="sm"
                onclick={() => void runLiveCheck()}
                disabled={isChecking}
                class="h-8 text-xs cursor-pointer"
              >
                {#if isChecking}Running...{:else}Check Live{/if}
              </Button>
            </div>
          </div>
        {/if}

        <!-- Live Execution Progress Events (Real SSE Steps Only) -->
        {#if isChecking || liveSteps.length > 0}
          <div class="rounded-lg border border-border bg-muted/15 p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                Live Execution Progress
              </span>
              {#if isChecking}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onclick={stopCheck}
                  class="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                >
                  <Square class="h-2.5 w-2.5 fill-current" />
                  <span>Cancel</span>
                </Button>
              {/if}
            </div>

            <div class="space-y-1.5">
              {#each liveSteps as st}
                <div class="flex items-center justify-between text-[11px]">
                  <div class="flex items-center gap-2 text-foreground">
                    <CheckCircle2 class="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{st.step}</span>
                  </div>
                  <span class="text-[10px] text-muted-foreground">{fmtTs(st.timestampUtc)}</span>
                </div>
              {/each}

              {#if isChecking}
                <div class="flex items-center gap-2 text-[11px] text-primary">
                  <Loader2 class="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>Waiting for interactive verification / portal response...</span>
                </div>
              {/if}
            </div>
          </div>
        {/if}

        {#if errorMsg}
          <Alert.Root variant="destructive">
            <AlertTriangle class="h-4 w-4" />
            <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
          </Alert.Root>
        {/if}

        {#if result}
          {@const liveTheme = liveStatusTheme(result)}
          {@const awaitingOperator = isAwaitingOperatorUpload(result)}
          {#if result.hasStatusDiscrepancy}
            <Alert.Root class="bg-amber-500/10 border-amber-500/40">
              <AlertTriangle class="h-4 w-4 text-amber-600" />
              <Alert.Description class="text-xs text-foreground">
                <strong>Status Discrepancy Detected:</strong> Live government status (<span class="font-semibold">{result.governmentStatus}</span>) differs from saved ERP status (<span class="font-semibold">{result.existingErpProcessingStatus}</span>). Saved ERP records have intentionally not been altered.
              </Alert.Description>
            </Alert.Root>
          {/if}

          <div class="rounded-lg border border-border bg-background p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
              <div>
                <div class="font-semibold text-sm text-foreground">{result.applicantName}</div>
                <div class="text-[11px] text-muted-foreground">
                  Passport: <span class="font-mono font-semibold text-foreground">{displayPassport(result)}</span>
                  • Govt Ref: <span class="font-mono font-semibold text-foreground">{maskLastThree(result.governmentApplicationNumber)}</span>
                </div>
              </div>
              <Badge variant={result.success ? 'default' : 'outline'} class="text-[10px]">
                Outcome: {result.lookupOutcome}
              </Badge>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-2.5 rounded border border-border bg-muted/20 min-w-0">
                <span class="text-[10px] uppercase tracking-wider text-muted-foreground block">Existing Saved ERP Status</span>
                <div class="mt-1 flex flex-wrap items-center gap-2 min-w-0">
                  <StatusBadge status={result.existingErpProcessingStatus} />
                  <span class="text-[11px] text-muted-foreground">({result.existingErpGovernmentStatus})</span>
                </div>
              </div>

              <div class="p-2.5 rounded border {liveTheme.cardClass} min-w-0">
                <span class="text-[10px] uppercase tracking-wider font-semibold block {liveTheme.titleClass}">Live Bahrain eVisa Status</span>
                <div class="mt-1 flex flex-wrap items-center gap-2 min-w-0">
                  {#if result.governmentStatus}
                    <StatusBadge status={result.governmentStatus} />
                  {:else if awaitingOperator}
                    <Badge variant="warning" class="text-xs whitespace-normal text-left leading-snug max-w-full">Waiting for Operator</Badge>
                  {:else}
                    <Badge variant="secondary" class="text-xs whitespace-normal text-left leading-snug max-w-full">Unconfirmed / Interactive Check Needed</Badge>
                  {/if}
                </div>
              </div>
            </div>

            <p class="text-xs text-foreground leading-relaxed bg-muted/15 p-2.5 rounded border border-border/60">
              {awaitingOperator
                ? 'Waiting for Operator to upload visa application to govt portal'
                : result.userFriendlyMessage}
            </p>

            {#if result.aiInterpretationNote}
              <div class="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded p-2">
                {result.aiInterpretationNote}
              </div>
            {/if}

            {#if result.verificationRequired && result.assistedPortalUrl}
              <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded bg-sky-500/10 border border-sky-500/30">
                <div class="flex items-center gap-2 text-[11px] text-sky-900 dark:text-sky-200">
                  <ShieldAlert class="h-4 w-4 shrink-0 text-sky-600" />
                  <span>Open the official Bahrain eVisa enquiry page to complete human verification.</span>
                </div>
                <Button
                  size="sm"
                  variant="default"
                  href={result.assistedPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="h-7 text-[11px] gap-1"
                >
                  <span>Open eVisa Portal</span>
                  <ExternalLink class="h-3 w-3" />
                </Button>
              </div>
            {/if}

            <div class="flex items-center gap-2 text-[10px] text-muted-foreground pt-1 border-t border-border/50">
              <div class="flex items-center gap-1">
                <Clock class="h-3 w-3" />
                <span>Checked: <strong class="text-foreground">{fmtTs(result.checkedAtUtc)}</strong></span>
              </div>
            </div>
          </div>
        {/if}
      </div>

      <!-- Modal Footer -->
      <div class="px-5 py-3 border-t border-border bg-muted/15 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          {#if result}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onclick={copyVerifiedSummary}
              class="h-8 text-xs gap-1.5 cursor-pointer"
            >
              {#if copied}
                <Check class="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied Result</span>
              {:else}
                <Copy class="h-3.5 w-3.5" />
                <span>Copy Verified Result</span>
              {/if}
            </Button>
          {/if}
          {#if !isChecking && (result || errorMsg)}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onclick={() => void runLiveCheck()}
              class="h-8 text-xs cursor-pointer"
            >
              Re-check Live
            </Button>
          {/if}
        </div>

        <Button type="button" size="sm" variant="outline" onclick={handleClose} class="h-8 text-xs cursor-pointer">
          Close
        </Button>
      </div>
    </div>
  </div>
{/if}
