<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import ItineraryBuilderEditor from '$lib/features/itineraries/components/ItineraryBuilderEditor.svelte';
  import { getItineraryById, type ItineraryDetail } from '$lib/features/itineraries/api/itinerary-api';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import * as Alert from '$lib/components/ui/alert';
  import { Button } from '$lib/components/ui/button';
  import { AlertCircle, ChevronLeft } from 'lucide-svelte';

  const itineraryId = page.params.id ?? '';
  let loading = $state(true);
  let errorMsg = $state('');
  let itinerary = $state<ItineraryDetail | null>(null);

  onMount(async () => {
    loading = true;
    errorMsg = '';
    try {
      itinerary = await getItineraryById(itineraryId);
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to load itinerary for editing.';
    } finally {
      loading = false;
    }
  });
</script>

{#if loading}
  <div class="space-y-4">
    <Skeleton class="h-14 w-full rounded-xl" />
    <Skeleton class="h-72 w-full rounded-xl" />
  </div>
{:else if errorMsg}
  <div class="space-y-3">
    <Button variant="ghost" size="sm" onclick={() => goto('/itineraries')} class="gap-1 text-xs pl-0">
      <ChevronLeft class="h-4 w-4" />
      <span>Back to Itineraries</span>
    </Button>
    <Alert.Root variant="destructive">
      <AlertCircle class="h-4 w-4" />
      <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
    </Alert.Root>
  </div>
{:else if itinerary}
  <ItineraryBuilderEditor mode="edit" initialData={itinerary} />
{/if}
