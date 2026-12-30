<script lang="ts">
  import Badge from '$lib/components/ui/badge/badge.svelte';

  interface Props {
    status: string | null | undefined;
    class?: string;
  }

  let { status, class: className = '' }: Props = $props();

  const formattedStatus = $derived((status || '').toLowerCase().trim());

  function formatLabel(str: string): string {
    if (!str) return 'Unknown';
    return str
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Determine badge variant and label mapping
  const config = $derived(() => {
    switch (formattedStatus) {
      case 'paid':
      case 'approved':
      case 'printed':
      case 'completed':
      case 'converted':
      case 'success':
      case 'active':
        return { variant: 'success' as const, label: formatLabel(status || 'Completed') };
      case 'followed up':
      case 'followed_up':
      case 'qualified':
      case 'quotation sent':
      case 'quotation_sent':
        return { variant: 'default' as const, label: formatLabel(status || 'Followed Up') };
      case 'pending':
      case 'processing':
      case 'partial':
      case 'draft':
        return { variant: 'warning' as const, label: formatLabel(status || 'Pending') };
      case 'lost':
      case 'document_update_requested':
      case 'document update requested':
      case 'documents_required':
      case 'documents required':
        return { variant: 'warning' as const, label: 'Document Update Requested' };
      case 'documents_resubmitted':
      case 'documents resubmitted':
        return { variant: 'warning' as const, label: 'Documents Resubmitted' };
      case 'under_review':
      case 'under review':
        return { variant: 'warning' as const, label: 'Under Review' };
      case 'under_processing':
      case 'under processing':
      case 'awaiting_payment':
      case 'awaiting payment':
      case 'additional_documents_required':
      case 'additional documents required':
      case 'submitted / pending':
        return { variant: 'warning' as const, label: formatLabel(status || 'Processing') };
      case 'operator_work_complete':
      case 'operator work complete':
        return { variant: 'warning' as const, label: 'Operator Work Complete' };
      case 'govt_portal_processing':
      case 'govt portal processing':
        return { variant: 'warning' as const, label: 'Govt Portal Processing' };
      case 'needs_correction':
      case 'needs correction':
        return { variant: 'warning' as const, label: 'Needs Correction' };
      case 'reject_pending':
      case 'reject pending':
        return { variant: 'warning' as const, label: 'Reject Pending' };
      case 'cancelled':
      case 'deal_cancelled':
      case 'deal cancelled':
      case 'failed':
      case 'rejected':
      case 'expired':
      case 'overdue':
        return { variant: 'destructive' as const, label: formatLabel(status || 'Failed') };
      default:
        return { variant: 'secondary' as const, label: formatLabel(status || 'Unknown') };
    }
  });

  const activeConfig = $derived(config());
</script>

<Badge variant={activeConfig.variant} class={className}>
  {activeConfig.label}
</Badge>
