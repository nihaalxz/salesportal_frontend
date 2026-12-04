<script lang="ts">
  import { ScanLine, Loader2, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-svelte';
  import { Button } from '$lib/components/ui/button';
  import { extractPassportData, type PassportOcrResult } from '$lib/features/ocr/api/passport-ocr-api';

  interface Props {
    label?: string;
    compact?: boolean;
    onExtract: (result: PassportOcrResult, file: File) => void;
  }

  let {
    label = 'Scan Passport (Auto-Fill)',
    compact = false,
    onExtract
  }: Props = $props();

  let fileInput = $state<HTMLInputElement | null>(null);
  let scanning = $state(false);
  let errorMsg = $state('');
  let lastResult = $state<PassportOcrResult | null>(null);

  async function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    scanning = true;
    errorMsg = '';
    try {
      const res = await extractPassportData(file);
      lastResult = res;
      onExtract(res, file);
    } catch (err: any) {
      lastResult = null;
      errorMsg = err?.detail || err?.message || 'Unable to read passport file.';
    } finally {
      scanning = false;
    }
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
        <span>Scanning...</span>
      {:else}
        <ScanLine class="h-3 w-3" />
        <span>{label}</span>
      {/if}
    </Button>
    {#if errorMsg}
      <span class="text-[10px] text-destructive max-w-[220px] text-right">{errorMsg}</span>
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

      <div class="flex items-center gap-2">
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
            <span>Reading Passport...</span>
          {:else}
            <ScanLine class="h-3.5 w-3.5" />
            <span>{label}</span>
          {/if}
        </Button>
      </div>
    </div>

    {#if errorMsg}
      <div class="flex items-start gap-1.5 text-[11px] text-destructive bg-destructive/10 border border-destructive/20 rounded px-2.5 py-1.5">
        <AlertCircle class="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <span>{errorMsg}</span>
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
