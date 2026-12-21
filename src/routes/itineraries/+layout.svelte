<script lang="ts">
  import type { Snippet } from 'svelte';
  import { dev } from '$app/environment';
  import ItinerariesComingSoon from '$lib/features/itineraries/components/ItinerariesComingSoon.svelte';

  interface Props {
    children: Snippet;
  }

  let { children }: Props = $props();
</script>

{#if !dev}
  <ItinerariesComingSoon />
{:else}
  {@render children()}
{/if}
