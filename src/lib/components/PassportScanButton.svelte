<script lang="ts">
  import { ScanLine, Loader2, CheckCircle2, AlertTriangle, AlertCircle, Eye, X, ExternalLink, RotateCw } from 'lucide-svelte';
  import { Button } from '$lib/components/ui/button';
  import {
    extractPassportData,
    formatFriendlyOcrError,
    isTransientOcrError,
    type PassportOcrResult
  } from '$lib/features/ocr/api/passport-ocr-api';

  interface Props {
    label?: string;
    compact?: boolean;
    file?: File | null;
    onExtract: (result: PassportOcrResult, file: File) => void;
  }

  let {
    label = 'Scan Passport (Auto-Fill)',
    compact = false,
    file = null,
    onExtract
  }: Props = $props();

  let fileInput = $state<HTMLInputElement | null>(null);
  let scanning = $state(false);
  let statusNotice = $state('');
  let errorMsg = $state('');
  let canRetry = $state(false);
  let lastResult = $state<PassportOcrResult | null>(null);
  let scannedFile = $state<File | null>(null);
  let showPreview = $state(false);
  let objectUrl = $state<string | null>(null);

  const activeFile = $derived(scannedFile ?? file ?? null);
  const isPdf = $derived(
    Boolean(activeFile && (activeFile.type === 'application/pdf' || activeFile.name.toLowerCase().endsWith('.pdf')))
  );

  $effect(() => {
    const f = activeFile;
    if (!f || typeof URL === 'undefined') {
      objectUrl = null;
      return;
    }
    const url = URL.createObjectURL(f);
    objectUrl = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  });

  async function runScan(chosen: File) {
    scannedFile = chosen;
    scanning = true;
    statusNotice = '';
    errorMsg = '';
    canRetry = false;

    const maxClientAttempts = 2;
    for (let attempt = 1; attempt <= maxClientAttempts; attempt++) {
      try {
        const res = await extractPassportData(chosen);
        lastResult = res;
        statusNotice = '';
        onExtract(res, chosen);
        scanning = false;
        return;
      } catch (err: any) {
        if (attempt < maxClientAttempts && isTransientOcrError(err)) {
          statusNotice = 'Scanner busy — retrying...';
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        lastResult = null;
        statusNotice = '';
        errorMsg = formatFriendlyOcrError(err);
        canRetry = isTransientOcrError(err);
      }
    }

    scanning = false;
  }

  async function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    await runScan(chosen);
  }
</script>

<input
  bind:this={fileInput}
  type="file"
  accept=".jpg,.jpeg,.png,.webp,.pdf"
  class="hidden"
  onchange={handleFileChange}
/>

{#if compact}
  <div class="inline-flex flex-col items-end gap-1">
    <div class="inline-flex items-center gap-1.5">
      {#if activeFile && objectUrl}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onclick={() => (showPreview = true)}
          class="h-7 px-2 text-[11px] gap-1 border-border text-foreground hover:bg-muted"
          title="View uploaded passport to crosscheck"
        >
          <Eye class="h-3 w-3" />
          <span>View</span>
        </Button>
      {/if}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={scanning}
        onclick={() => fileInput?.click()}
        class="h-7 px-2 text-[11px] gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
        title="Upload JPG, PNG, WEBP, or PDF passport copy to auto-fill"
      >
        {#if scanning}
          <Loader2 class="h-3 w-3 animate-spin" />
          <span>{statusNotice || 'Scanning...'}</span>
        {:else}
          <ScanLine class="h-3 w-3" />
          <span>{label}</span>
        {/if}
      </Button>
    </div>
    {#if errorMsg}
      <div class="inline-flex items-center gap-1.5 justify-end flex-wrap">
        <span class="text-[10px] text-destructive max-w-[220px] text-right">{errorMsg}</span>
        {#if canRetry && activeFile && !scanning}
          <button
            type="button"
            onclick={() => activeFile && runScan(activeFile)}
            class="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline cursor-pointer"
          >
            <RotateCw class="h-2.5 w-2.5" />
            <span>Retry</span>
          </button>
        {/if}
      </div>
    {:else if lastResult}
      <span class="text-[10px] inline-flex items-center gap-1 {lastResult.mrzVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}">
        {#if lastResult.mrzVerified}
          <CheckCircle2 class="h-3 w-3" />
          <span>MRZ Verified</span>
        {:else}
          <AlertTriangle class="h-3 w-3" />
          <span>Check fields</span>
        {/if}
      </span>
    {/if}
  </div>
{:else}
  <div class="space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-primary/35 bg-primary/5 px-3 py-2">
      <div class="flex items-center gap-2 text-xs text-foreground">
        <ScanLine class="h-4 w-4 text-primary shrink-0" />
        <div>
          <span class="font-semibold">Instant Passport Auto-Fill</span>
          <span class="hidden sm:inline text-[11px] text-muted-foreground ml-1.5">JPG, PNG, WEBP, or PDF</span>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        {#if lastResult}
          <span
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold {lastResult.mrzVerified
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}"
          >
            {#if lastResult.mrzVerified}
              <CheckCircle2 class="h-3 w-3" />
              <span>MRZ Verified ({lastResult.confidence})</span>
            {:else}
              <AlertTriangle class="h-3 w-3" />
              <span>Review Extracted Fields</span>
            {/if}
          </span>
        {/if}

        {#if activeFile && objectUrl}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onclick={() => (showPreview = true)}
            class="h-7 px-2.5 text-xs gap-1.5 bg-background border-border text-foreground hover:bg-muted"
            title="View passport document to crosscheck details"
          >
            <Eye class="h-3.5 w-3.5" />
            <span>View</span>
          </Button>
        {/if}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={scanning}
          onclick={() => fileInput?.click()}
          class="h-7 px-2.5 text-xs gap-1.5 bg-background border-primary/30 text-primary hover:bg-primary/10"
        >
          {#if scanning}
            <Loader2 class="h-3.5 w-3.5 animate-spin" />
            <span>{statusNotice || 'Reading Passport...'}</span>
          {:else}
            <ScanLine class="h-3.5 w-3.5" />
            <span>{label}</span>
          {/if}
        </Button>
      </div>
    </div>

    {#if errorMsg}
      <div class="flex items-center justify-between gap-2 text-[11px] text-destructive bg-destructive/10 border border-destructive/20 rounded px-2.5 py-1.5">
        <div class="flex items-start gap-1.5 min-w-0">
          <AlertCircle class="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
        {#if canRetry && activeFile && !scanning}
          <Button
            type="button"
            variant="outline"
            size="xs"
            onclick={() => activeFile && runScan(activeFile)}
            class="h-6 px-2 text-[11px] gap-1 shrink-0 bg-background border-destructive/30 text-foreground hover:bg-muted"
          >
            <RotateCw class="h-3 w-3" />
            <span>Retry Scan</span>
          </Button>
        {/if}
      </div>
    {/if}

    {#if lastResult && lastResult.warnings.length > 0}
      <div class="flex items-start gap-1.5 text-[11px] rounded px-2.5 py-1.5 border {lastResult.isExpired ? 'bg-destructive/10 text-destructive border-destructive/25' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'}">
        <AlertTriangle class="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <div class="space-y-0.5">
          {#each lastResult.warnings as w}
            <div>{w}</div>
          {/each}
        </div>
      </div>
    {/if}
  </div>
{/if}

<!-- Crosscheck Document Preview Modal -->
{#if showPreview && activeFile && objectUrl}
  <div
    class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label="Passport Document Preview"
    onclick={(e) => { if (e.target === e.currentTarget) showPreview = false; }}
    onkeydown={(e) => { if (e.key === 'Escape') showPreview = false; }}
  >
    <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
      <div class="px-5 py-3 border-b border-border flex items-center justify-between bg-muted/20">
        <div class="flex items-center gap-2 min-w-0">
          <Eye class="h-4 w-4 text-primary shrink-0" />
          <h3 class="font-bold text-sm text-foreground truncate">Crosscheck Passport: {activeFile.name}</h3>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <a
            href={objectUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border hover:bg-muted text-xs font-medium text-foreground"
          >
            <ExternalLink class="h-3.5 w-3.5" />
            <span>Open Full</span>
          </a>
          <button
            type="button"
            onclick={() => (showPreview = false)}
            class="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            aria-label="Close preview"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-0 grid grid-cols-1 {lastResult ? 'lg:grid-cols-12' : ''} overflow-hidden">
        <div class="{lastResult ? 'lg:col-span-8' : ''} bg-muted/30 flex items-center justify-center overflow-auto p-4 min-h-[380px] max-h-[75vh]">
          {#if isPdf}
            <iframe
              title="Passport PDF preview"
              src={objectUrl}
              class="w-full h-[68vh] border-0 rounded bg-white"
            ></iframe>
          {:else}
            <img
              src={objectUrl}
              alt="Uploaded passport preview"
              class="max-w-full max-h-[70vh] object-contain rounded border border-border bg-white shadow-sm"
            />
          {/if}
        </div>

        {#if lastResult}
          <div class="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-border p-4 overflow-y-auto space-y-3 text-xs bg-card">
            <div class="flex items-center justify-between">
              <span class="font-bold text-foreground">Extracted Fields</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold {lastResult.mrzVerified ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}">
                {lastResult.mrzVerified ? 'MRZ Verified' : 'Check Manually'}
              </span>
            </div>

            <div class="space-y-2 divide-y divide-border/60">
              <div class="pt-1 flex justify-between gap-2">
                <span class="text-muted-foreground">Prefix</span>
                <span class="font-semibold text-foreground">{lastResult.prefix || '-'}</span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">First Name</span>
                <span class="font-semibold text-foreground text-right">{lastResult.firstName || '-'}</span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">Last Name</span>
                <span class="font-semibold text-foreground text-right">{lastResult.lastName || '-'}</span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">Passport No</span>
                <span class="font-mono font-bold text-foreground">{lastResult.passportNumber || '-'}</span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">Date of Birth</span>
                <span class="font-semibold text-foreground">{lastResult.dateOfBirth || '-'}</span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">Expiry Date</span>
                <span class="font-semibold {lastResult.isExpired ? 'text-destructive' : lastResult.expiresWithinSixMonths ? 'text-amber-600' : 'text-foreground'}">
                  {lastResult.expiryDate || '-'}
                </span>
              </div>
              <div class="pt-2 flex justify-between gap-2">
                <span class="text-muted-foreground">Nationality</span>
                <span class="font-semibold text-foreground">{lastResult.nationality || lastResult.nationalityCode || '-'}</span>
              </div>
            </div>

            {#if lastResult.warnings.length > 0}
              <div class="p-2.5 rounded border text-[11px] {lastResult.isExpired ? 'bg-destructive/10 text-destructive border-destructive/25' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'}">
                {#each lastResult.warnings as w}
                  <div>{w}</div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
