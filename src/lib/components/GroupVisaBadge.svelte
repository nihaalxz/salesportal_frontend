<script lang="ts">
  import { Users } from 'lucide-svelte';

  interface Props {
    isGroupVisa?: boolean | null;
    groupTotalCount?: number | null;
    groupSequence?: number | null;
    applicantCount?: number | null;
    class?: string;
  }

  let {
    isGroupVisa = false,
    groupTotalCount = null,
    groupSequence = null,
    applicantCount = null,
    class: className = ''
  }: Props = $props();

  const total = $derived(
    groupTotalCount && groupTotalCount > 1
      ? groupTotalCount
      : applicantCount && applicantCount > 1
        ? applicantCount
        : 0
  );

  const shouldShow = $derived(Boolean(isGroupVisa) || total > 1);

  const label = $derived.by(() => {
    if (groupSequence && groupTotalCount && groupTotalCount > 1) {
      return `Group ${groupSequence}/${groupTotalCount}`;
    }
    if (total > 1) {
      return `Group (${total})`;
    }
    return 'Group Visa';
  });
</script>

{#if shouldShow}
  <span
    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300 whitespace-nowrap {className}"
    title="Multiple / Group Visa entry submitted together"
  >
    <Users class="h-3 w-3 shrink-0" />
    <span>{label}</span>
  </span>
{/if}
