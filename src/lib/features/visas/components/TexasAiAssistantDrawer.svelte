<script lang="ts">
  import { getFileUrl } from '$lib/api/client';
  import { formatDateTime } from '$lib/formatters/date';
  import StatusBadge from '$lib/components/StatusBadge.svelte';
  import LiveVisaCheckModal from './LiveVisaCheckModal.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import {
    streamVisaAssistant,
    type VisaAssistantCardDto,
    type VisaAssistantChatResponse,
    type VisaAssistantClarificationOptionDto
  } from '../api/visa-assistant-api';
  import {
    visaAssistantMemory,
    appendAssistantMessage,
    clearAssistantMemory
  } from '../stores/visa-assistant-memory';
  import {
    AlertCircle,
    Bot,
    Check,
    Copy,
    Download,
    ExternalLink,
    FileWarning,
    Globe,
    Loader2,
    Maximize2,
    MessageSquare,
    Minimize2,
    Send,
    ShieldCheck,
    Sparkles,
    Square,
    Trash2,
    X
  } from 'lucide-svelte';

  interface Props {
    contextApplicationId?: number | null;
    contextDocumentNumber?: string | null;
  }

  let { contextApplicationId = null, contextDocumentNumber = null }: Props = $props();

  let open = $state(false);
  let expanded = $state(false);
  let inputMessage = $state('');
  let isStreaming = $state(false);
  let streamStatus = $state('');
  let streamingDraftText = $state('');
  let errorText = $state('');
  let abortController: AbortController | null = null;
  let copiedId = $state<string | null>(null);
  let liveModalCard = $state<VisaAssistantCardDto | null>(null);

  const suggestedQuestions = $derived(
    contextApplicationId
      ? [
          'What is the status of this visa?',
          'Has this application been submitted?',
          'When did the operator last check this application?',
          'Prepare a WhatsApp reply for this customer.'
        ]
      : [
          'Show my visas pending for more than 5 days',
          'Which visas were approved today?',
          'Which customers have missing documents?',
          'Ethra visa pending und?'
        ]
  );

  function freshnessClass(freshness: string): string {
    switch (freshness) {
      case 'Verified':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'Stale':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      case 'AwaitingOperatorConfirmation':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
      case 'TemporarilyUnavailable':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      default:
        return 'bg-muted text-muted-foreground border-border';
    }
  }

  function fmtTs(ts?: string | null): string {
    if (!ts) return 'Not recorded';
    try {
      return formatDateTime(ts);
    } catch {
      return ts;
    }
  }

  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedId = id;
      setTimeout(() => {
        if (copiedId === id) copiedId = null;
      }, 2000);
    } catch {
      errorText = 'Clipboard copy failed.';
    }
  }

  function stopGeneration() {
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    isStreaming = false;
    streamStatus = '';
  }

  function handleClear() {
    stopGeneration();
    clearAssistantMemory();
    streamingDraftText = '';
    errorText = '';
  }

  async function sendMessage(overridePrompt?: string, overrideAppId?: number | null) {
    const prompt = (overridePrompt ?? inputMessage).trim();
    if (!prompt || isStreaming) return;

    if (!overridePrompt) inputMessage = '';
    errorText = '';
    isStreaming = true;
    streamStatus = 'Connecting to read-only assistant...';
    streamingDraftText = '';

    const historySnapshot = $visaAssistantMemory.messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.text
    }));

    const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    appendAssistantMessage({
      id: userMsgId,
      role: 'user',
      text: prompt,
      createdAtIso: new Date().toISOString()
    });

    abortController = new AbortController();
    const targetAppId = overrideAppId !== undefined ? overrideAppId : contextApplicationId;

    try {
      let receivedComplete: VisaAssistantChatResponse | null = null;
      const finalResp = await streamVisaAssistant(
        {
          message: prompt,
          contextApplicationId: targetAppId ?? null,
          conversationHistory: historySnapshot
        },
        {
          onStatus: (msg) => {
            streamStatus = msg;
          },
          onChunk: (chunk) => {
            streamingDraftText += chunk;
          },
          onComplete: (res) => {
            receivedComplete = res;
          }
        },
        abortController.signal
      );

      const resolved = receivedComplete ?? finalResp;
      appendAssistantMessage({
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: resolved.answerText,
        createdAtIso: new Date().toISOString(),
        response: resolved
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        errorText = err?.detail || err?.message || 'Unable to query Texas AI Assistant right now.';
      } else if (streamingDraftText.trim().length > 0) {
        appendAssistantMessage({
          id: `a-${Date.now()}-stopped`,
          role: 'assistant',
          text: `${streamingDraftText} (stopped)`,
          createdAtIso: new Date().toISOString()
        });
      }
    } finally {
      isStreaming = false;
      streamStatus = '';
      streamingDraftText = '';
      abortController = null;
    }
  }

  function handleClarificationSelect(opt: VisaAssistantClarificationOptionDto) {
    void sendMessage(`Check visa status for ${opt.documentNumber} (${opt.applicantName})`, opt.applicationId);
  }
</script>

<!-- Floating Ask AI Trigger Button -->
{#if !open}
  <button
    type="button"
    onclick={() => (open = true)}
    class="fixed bottom-20 lg:bottom-6 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-lg hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer transition-transform active:scale-95"
    aria-label="Open Texas AI Assistant"
  >
    <Sparkles class="h-4 w-4" />
    <span>Ask AI</span>
  </button>
{/if}

<!-- Collapsible Right-Side Drawer -->
{#if open}
  <div class="fixed inset-0 z-50 flex justify-end">
    <button
      type="button"
      class="flex-1 bg-background/40 backdrop-blur-[1px] cursor-default"
      onclick={() => (open = false)}
      aria-label="Close assistant backdrop"
    ></button>

    <aside
      class="h-full bg-card border-l border-border shadow-2xl flex flex-col transition-all duration-200 {expanded ? 'w-full sm:w-[680px]' : 'w-full sm:w-[460px]'}"
      aria-label="Texas AI Assistant Drawer"
    >
      <!-- Header -->
      <div class="px-4 py-3 border-b border-border flex items-center justify-between gap-2 bg-muted/20">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <div class="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Bot class="h-4 w-4" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h2 class="text-sm font-semibold text-foreground truncate">Texas AI Assistant</h2>
                <Badge variant="outline" class="text-[10px] px-1.5 py-0 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10">
                  <ShieldCheck class="h-3 w-3 mr-1" /> Read-Only
                </Badge>
              </div>
              {#if contextApplicationId}
                <p class="text-[11px] text-muted-foreground truncate">
                  Selected: <span class="font-mono font-medium text-foreground">{contextDocumentNumber ?? `#${contextApplicationId}`}</span>
                </p>
              {:else}
                <p class="text-[11px] text-muted-foreground truncate">
                  Sales visa enquiries • English / Malayalam / Arabic
                </p>
              {/if}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            class="h-7 w-7 text-muted-foreground"
            onclick={() => (expanded = !expanded)}
            title={expanded ? 'Collapse width' : 'Expand width'}
            aria-label="Toggle drawer width"
          >
            {#if expanded}<Minimize2 class="h-3.5 w-3.5" />{:else}<Maximize2 class="h-3.5 w-3.5" />{/if}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="h-7 w-7 text-muted-foreground"
            onclick={handleClear}
            title="Clear temporary conversation"
            aria-label="Clear conversation"
          >
            <Trash2 class="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="h-7 w-7 text-muted-foreground"
            onclick={() => (open = false)}
            aria-label="Close drawer"
          >
            <X class="h-4 w-4" />
          </Button>
        </div>
      </div>

      <!-- Ephemeral Memory Banner -->
      <div class="px-4 py-1.5 bg-muted/30 border-b border-border/60 text-[10px] text-muted-foreground flex items-center justify-between gap-2">
        <span>In-memory session only (cleared on logout/refresh). Live govt scraping disabled.</span>
      </div>

      <!-- Message Feed -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        {#if $visaAssistantMemory.messages.length === 0 && !isStreaming}
          <div class="rounded-lg border border-dashed border-border p-4 bg-muted/10 space-y-3">
            <div class="flex items-center gap-2 text-xs font-medium text-foreground">
              <Sparkles class="h-4 w-4 text-primary" />
              <span>Ask about your visa applications</span>
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed">
              Query verified Sales &amp; Operations visa statuses, overdue pending items (Bahrain time), missing documents, operator checks, or draft WhatsApp-ready replies.
            </p>
            <div class="flex flex-wrap gap-1.5 pt-1">
              {#each suggestedQuestions as q}
                <button
                  type="button"
                  onclick={() => void sendMessage(q)}
                  class="text-left text-[11px] px-2.5 py-1.5 rounded-md border border-border bg-card hover:bg-muted/60 text-foreground transition-colors cursor-pointer"
                >
                  {q}
                </button>
              {/each}
            </div>
          </div>
        {/if}

        {#each $visaAssistantMemory.messages as msg (msg.id)}
          {#if msg.role === 'user'}
            <div class="flex justify-end">
              <div class="max-w-[85%] rounded-lg bg-primary text-primary-foreground px-3 py-2 text-xs leading-relaxed">
                {msg.text}
              </div>
            </div>
          {:else}
            <div class="space-y-2.5">
              <div class="rounded-lg border border-border bg-muted/20 p-3 space-y-2 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <Bot class="h-3.5 w-3.5 text-primary" />
                    <span>{msg.response?.usedAi ? 'Gemma Read-Only Assistant' : 'Verified ERP Summary'}</span>
                    {#if msg.response?.freshnessSummary}
                      <span class="px-1.5 py-0.5 rounded bg-muted border border-border text-[10px]">
                        {msg.response.freshnessSummary}
                      </span>
                    {/if}
                  </div>
                  <button
                    type="button"
                    onclick={() => copyText(msg.text, `resp-${msg.id}`)}
                    class="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {#if copiedId === `resp-${msg.id}`}<Check class="h-3 w-3 text-emerald-500" /><span>Copied</span>{:else}<Copy class="h-3 w-3" /><span>Copy</span>{/if}
                  </button>
                </div>

                <p class="whitespace-pre-line text-foreground leading-relaxed">{msg.text}</p>

                {#if msg.response?.verificationNotices && msg.response.verificationNotices.length > 0}
                  <div class="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">
                    {msg.response.verificationNotices.join(' ')}
                  </div>
                {/if}
              </div>

              <!-- Ambiguity Clarification Chips -->
              {#if msg.response?.clarificationOptions && msg.response.clarificationOptions.length > 1}
                <div class="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 space-y-2">
                  <p class="text-[11px] font-medium text-sky-900 dark:text-sky-200">Select the matching visa application:</p>
                  <div class="flex flex-col gap-1.5">
                    {#each msg.response.clarificationOptions as opt}
                      <button
                        type="button"
                        onclick={() => handleClarificationSelect(opt)}
                        class="w-full text-left px-2.5 py-1.5 rounded bg-card border border-border hover:border-primary text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div class="truncate">
                          <span class="font-mono font-semibold text-foreground">{opt.documentNumber}</span>
                          <span class="text-muted-foreground ml-1.5">{opt.applicantName}</span>
                          {#if opt.destinationCountry}<span class="text-muted-foreground">({opt.destinationCountry})</span>{/if}
                        </div>
                        <StatusBadge status={opt.processingStatus} />
                      </button>
                    {/each}
                  </div>
                </div>
              {/if}

              <!-- Statistics Card -->
              {#if msg.response?.statistics}
                {@const st = msg.response.statistics}
                <div class="grid grid-cols-3 gap-1.5 text-[11px]">
                  <div class="p-2 rounded border border-border bg-card">
                    <p class="text-[10px] text-muted-foreground">Pending (&gt;5d)</p>
                    <p class="font-semibold text-foreground">{st.pendingVisas} ({st.pendingOverFiveDays})</p>
                  </div>
                  <div class="p-2 rounded border border-border bg-card">
                    <p class="text-[10px] text-muted-foreground">Approved (Today)</p>
                    <p class="font-semibold text-emerald-600 dark:text-emerald-400">{st.approvedTotal} ({st.approvedTodayBahrain})</p>
                  </div>
                  <div class="p-2 rounded border border-border bg-card">
                    <p class="text-[10px] text-muted-foreground">Missing Docs</p>
                    <p class="font-semibold text-amber-600 dark:text-amber-400">{st.awaitingDocuments}</p>
                  </div>
                </div>
              {/if}

              <!-- Verified Backend Application Cards -->
              {#if msg.response?.applicationCards && msg.response.applicationCards.length > 0 && !(msg.response.clarificationOptions && msg.response.clarificationOptions.length > 1)}
                <div class="space-y-2">
                  {#each msg.response.applicationCards.slice(0, 6) as card (card.applicationId)}
                    <div class="rounded-lg border border-border bg-card p-2.5 space-y-2 text-[11px]">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <a
                            href={`/bookings/visas/${card.applicationId}`}
                            class="font-mono font-semibold text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <span>{card.documentNumber}</span>
                            <ExternalLink class="h-3 w-3" />
                          </a>
                          <p class="font-medium text-foreground truncate">{card.applicantName}</p>
                          {#if card.destinationCountry || card.visaType}
                            <p class="text-[10px] text-muted-foreground truncate">
                              {card.destinationCountry ?? ''}{card.destinationCountry && card.visaType ? ' • ' : ''}{card.visaType ?? ''}
                            </p>
                          {/if}
                        </div>
                        <div class="flex flex-col items-end gap-1 shrink-0">
                          <StatusBadge status={card.processingStatus} />
                          <span class="text-[10px] px-1.5 py-0.5 rounded border {freshnessClass(card.statusFreshness)}">
                            {card.freshnessLabel}
                          </span>
                        </div>
                      </div>

                      <div class="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-muted-foreground pt-1 border-t border-border/50">
                        <div>Govt Status: <span class="text-foreground font-medium">{card.governmentStatus}</span></div>
                        <div>Govt Ref: <span class="text-foreground font-mono">{card.governmentApplicationNumber ?? '—'}</span></div>
                        <div>Operator: <span class="text-foreground">{card.assignedOperatorDisplayName ?? 'Unassigned'}</span></div>
                        <div>Verified: <span class="text-foreground">{fmtTs(card.lastVerifiedGovernmentStatusUtc)}</span></div>
                      </div>

                      {#if card.missingDocuments.length > 0}
                        <div class="text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                          <FileWarning class="h-3 w-3 shrink-0" />
                          <span class="truncate">{card.missingDocuments.length} missing/requested item(s)</span>
                        </div>
                      {/if}

                      <div class="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onclick={() => (liveModalCard = card)}
                          class="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                        >
                          <Globe class="h-3 w-3 text-primary" />
                          <span>Check Live Government Status</span>
                        </Button>
                        {#if card.availableVisaDocument}
                          <Button
                            size="sm"
                            variant="outline"
                            href={getFileUrl(card.availableVisaDocument)}
                            target="_blank"
                            class="h-6 text-[10px] gap-1 px-2"
                          >
                            <Download class="h-3 w-3" />
                            <span>Download Visa</span>
                          </Button>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}

              <!-- Live Government Check Summary Card (when triggered via chat) -->
              {#if msg.response?.liveCheckResult}
                {@const liveRes = msg.response.liveCheckResult}
                <div class="rounded-lg border {liveRes.hasStatusDiscrepancy ? 'border-amber-500/40 bg-amber-500/10' : 'border-primary/30 bg-primary/5'} p-2.5 space-y-1.5 text-[11px]">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-foreground inline-flex items-center gap-1">
                      <Globe class="h-3.5 w-3.5 text-primary" />
                      <span>Live Bahrain eVisa ({liveRes.lookupOutcome})</span>
                    </span>
                    <span class="text-[10px] text-muted-foreground">{fmtTs(liveRes.checkedAtUtc)}</span>
                  </div>
                  <div class="text-[10px] text-muted-foreground">
                    Passport: <span class="font-mono text-foreground">{liveRes.maskedPassportNumber}</span>
                    • Live Status: <strong class="text-foreground">{liveRes.governmentStatus ?? 'Interactive check needed'}</strong>
                  </div>
                  {#if liveRes.verificationRequired && liveRes.assistedPortalUrl}
                    <a
                      href={liveRes.assistedPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
                    >
                      <span>Open Official Bahrain eVisa Portal</span>
                      <ExternalLink class="h-3 w-3" />
                    </a>
                  {/if}
                </div>
              {/if}

              <!-- Copy WhatsApp Reply Draft -->
              {#if msg.response?.customerReplyDraft}
                {@const draft = msg.response.customerReplyDraft}
                <div class="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5 space-y-2 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                      <MessageSquare class="h-3.5 w-3.5" />
                      <span>WhatsApp Reply ({draft.templateLabel})</span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      class="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                      onclick={() => copyText(draft.replyText, `wa-${msg.id}`)}
                    >
                      {#if copiedId === `wa-${msg.id}`}
                        <Check class="h-3 w-3 text-emerald-600" />
                        <span>Copied Reply</span>
                      {:else}
                        <Copy class="h-3 w-3" />
                        <span>Copy WhatsApp Reply</span>
                      {/if}
                    </Button>
                  </div>
                  <p class="whitespace-pre-line text-[11px] text-foreground bg-card/80 rounded p-2 border border-border/60">
                    {draft.replyText}
                  </p>
                </div>
              {/if}
            </div>
          {/if}
        {/each}

        <!-- Active Stream Preview -->
        {#if isStreaming}
          <div class="rounded-lg border border-border bg-muted/20 p-3 space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <div class="flex items-center gap-1.5">
                <Loader2 class="h-3.5 w-3.5 animate-spin text-primary" />
                <span>{streamStatus || 'Thinking...'}</span>
              </div>
              <Button
                size="sm"
                variant="outline"
                class="h-6 text-[10px] gap-1 px-2 cursor-pointer"
                onclick={stopGeneration}
              >
                <Square class="h-2.5 w-2.5 fill-current" />
                <span>Stop</span>
              </Button>
            </div>
            {#if streamingDraftText}
              <p class="whitespace-pre-line text-foreground leading-relaxed">{streamingDraftText}<span class="inline-block w-1.5 h-3.5 bg-primary/70 ml-0.5 animate-pulse align-middle"></span></p>
            {/if}
          </div>
        {/if}

        {#if errorText}
          <div class="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-[11px] text-destructive flex items-center gap-2">
            <AlertCircle class="h-4 w-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        {/if}
      </div>

      <!-- Quick Suggested Strip when chat already has messages -->
      {#if $visaAssistantMemory.messages.length > 0 && !isStreaming}
        <div class="px-4 py-1.5 border-t border-border/50 flex gap-1.5 overflow-x-auto bg-muted/10">
          {#each suggestedQuestions as q}
            <button
              type="button"
              onclick={() => void sendMessage(q)}
              class="shrink-0 text-[10px] px-2 py-1 rounded border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {q}
            </button>
          {/each}
        </div>
      {/if}

      <!-- Input Composer -->
      <form
        onsubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        class="p-3 border-t border-border bg-card flex items-end gap-2"
      >
        <textarea
          bind:value={inputMessage}
          rows="2"
          placeholder="Ask about visa statuses, pending > 5d, missing docs, WhatsApp replies..."
          disabled={isStreaming}
          onkeydown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendMessage();
            }
          }}
          class="flex-1 resize-none rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        ></textarea>
        <Button
          type="submit"
          size="icon"
          disabled={isStreaming || !inputMessage.trim()}
          class="h-9 w-9 shrink-0 cursor-pointer"
          aria-label="Send message"
        >
          <Send class="h-4 w-4" />
        </Button>
      </form>
    </aside>
  </div>
{/if}

{#if liveModalCard}
  <LiveVisaCheckModal
    open={true}
    applicationId={liveModalCard.applicationId}
    documentNumber={liveModalCard.documentNumber}
    onClose={() => (liveModalCard = null)}
  />
{/if}
