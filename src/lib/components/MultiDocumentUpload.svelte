<script lang="ts" module>
  export interface QueuedDocumentItem {
    id: string;
    file: File;
    documentType: string;
    customType: string;
    previewUrl: string | null;
    isImage: boolean;
  }

  export function resolveDocumentType(item: QueuedDocumentItem): string {
    if (item.documentType === 'Other') {
      return item.customType.trim() || 'Other Document';
    }
    return item.documentType || 'Supporting Document';
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    DOCUMENT_TYPE_PRESETS,
    formatFileSize,
    validateDocumentFile
  } from '$lib/features/other-services/api/other-services-api';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Upload, FileText, Trash2, AlertCircle, Eye } from 'lucide-svelte';

  interface Props {
    items?: QueuedDocumentItem[];
    disabled?: boolean;
    maxFiles?: number;
    helperText?: string;
  }

  let {
    items = $bindable<QueuedDocumentItem[]>([]),
    disabled = false,
    maxFiles = 20,
    helperText = 'PDF, JPG, JPEG, PNG, WEBP — max 10 MB each'
  }: Props = $props();

  let fileInputEl = $state<HTMLInputElement | null>(null);
  let dragOver = $state(false);
  let fileError = $state('');

  function createItemId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function guessDocumentType(filename: string): string {
    const lower = filename.toLowerCase();
    if (lower.includes('dummy') || lower.includes('ticket') || lower.includes('itinerary') || lower.includes('flight')) {
      return 'Dummy Ticket';
    }
    if (lower.includes('noc') || lower.includes('objection') || lower.includes('salary') || lower.includes('employment')) {
      return 'NOC';
    }
    if (lower.includes('insur')) {
      return 'Travel Insurance';
    }
    if (lower.includes('passport')) {
      return 'Passport Copy';
    }
    return 'Dummy Ticket';
  }

  function appendFiles(fileList: FileList | File[] | null | undefined) {
    if (!fileList || disabled) return;
    fileError = '';

    const incoming = Array.from(fileList);
    const errors: string[] = [];
    const added: QueuedDocumentItem[] = [];

    for (const file of incoming) {
      if (items.length + added.length >= maxFiles) {
        errors.push(`Maximum ${maxFiles} files allowed at once.`);
        break;
      }

      const validationMsg = validateDocumentFile(file);
      if (validationMsg) {
        errors.push(validationMsg);
        continue;
      }

      const duplicate = items.some(
        (existing) =>
          existing.file.name === file.name &&
          existing.file.size === file.size &&
          existing.file.lastModified === file.lastModified
      );
      if (duplicate) {
        continue;
      }

      const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
      const previewUrl = typeof URL !== 'undefined' ? URL.createObjectURL(file) : null;

      added.push({
        id: createItemId(),
        file,
        documentType: guessDocumentType(file.name),
        customType: '',
        previewUrl,
        isImage
      });
    }

    if (added.length > 0) {
      items = [...items, ...added];
    }
    if (errors.length > 0) {
      fileError = errors.join(' ');
    }
  }

  function handleFileInputChange(e: Event & { currentTarget: HTMLInputElement }) {
    appendFiles(e.currentTarget.files);
    e.currentTarget.value = '';
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    appendFiles(e.dataTransfer?.files);
  }

  function removeItem(id: string) {
    const target = items.find((i) => i.id === id);
    if (target?.previewUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(target.previewUrl);
    }
    items = items.filter((i) => i.id !== id);
  }

  onDestroy(() => {
    for (const item of items) {
      if (item.previewUrl && typeof URL !== 'undefined') {
        URL.revokeObjectURL(item.previewUrl);
      }
    }
  });
</script>

<div class="space-y-2">
  <input
    bind:this={fileInputEl}
    type="file"
    multiple
    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
    class="hidden"
    {disabled}
    onchange={handleFileInputChange}
  />

  <div
    role="button"
    tabindex={disabled ? -1 : 0}
    onclick={() => !disabled && fileInputEl?.click()}
    onkeydown={(e) => {
      if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        fileInputEl?.click();
      }
    }}
    ondragover={(e) => {
      e.preventDefault();
      if (!disabled) dragOver = true;
    }}
    ondragleave={() => {
      dragOver = false;
    }}
    ondrop={handleDrop}
    class="border border-dashed rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer {dragOver
      ? 'border-primary bg-primary/5'
      : 'border-border bg-muted/20 hover:bg-muted/30'} {disabled ? 'opacity-60 cursor-not-allowed' : ''}"
  >
    <div class="flex items-center gap-2 min-w-0">
      <div class="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Upload class="h-3.5 w-3.5" />
      </div>
      <div class="min-w-0">
        <p class="text-xs font-semibold text-foreground truncate">Drop files here or click to browse</p>
        <p class="text-[11px] text-muted-foreground truncate">{helperText}</p>
      </div>
    </div>
    <span class="text-[11px] font-medium text-primary px-2 py-1 rounded border border-primary/30 bg-background shrink-0">
      Add Files
    </span>
  </div>

  {#if fileError}
    <div class="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
      <span>{fileError}</span>
    </div>
  {/if}

  {#if items.length > 0}
    <div class="space-y-2">
      {#each items as item (item.id)}
        <div class="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-border bg-background p-2">
          <div class="flex items-center gap-2 flex-1 min-w-0">
            {#if item.isImage && item.previewUrl}
              <img
                src={item.previewUrl}
                alt={item.file.name}
                class="h-8 w-8 rounded border border-border object-cover shrink-0"
              />
            {:else}
              <div class="h-8 w-8 rounded border border-border bg-muted/40 flex items-center justify-center text-muted-foreground shrink-0">
                <FileText class="h-3.5 w-3.5" />
              </div>
            {/if}

            <div class="min-w-0 flex-1">
              <p class="text-xs font-medium text-foreground truncate" title={item.file.name}>{item.file.name}</p>
              <p class="text-[11px] text-muted-foreground font-mono">{formatFileSize(item.file.size)}</p>
            </div>
          </div>

          <div class="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <select
              aria-label={`Document type for ${item.file.name}`}
              class="h-8 text-xs bg-background border border-border rounded px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
              bind:value={item.documentType}
              {disabled}
            >
              {#each DOCUMENT_TYPE_PRESETS as preset}
                <option value={preset}>{preset}</option>
              {/each}
            </select>

            {#if item.documentType === 'Other'}
              <Input
                placeholder="Specify type"
                class="h-8 text-xs sm:w-36"
                bind:value={item.customType}
                {disabled}
              />
            {/if}

            {#if item.previewUrl}
              <Button
                variant="outline"
                size="sm"
                href={item.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="h-8 px-2 text-xs gap-1 shrink-0"
                title={`View ${item.file.name} in new tab`}
              >
                <Eye class="h-3.5 w-3.5" />
                <span>View</span>
              </Button>
            {/if}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 px-2 text-destructive hover:bg-destructive/10 shrink-0"
              aria-label={`Remove ${item.file.name}`}
              onclick={() => removeItem(item.id)}
              {disabled}
            >
              <Trash2 class="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
