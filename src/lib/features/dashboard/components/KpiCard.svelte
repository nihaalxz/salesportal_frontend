<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Info, ArrowUpRight, ArrowDownRight } from 'lucide-svelte';

  export type KpiTone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'purple' | 'sky';
  export type KpiChartVariant = 'area' | 'bars' | 'nodes';
  export type KpiTrendDirection = 'up' | 'down' | 'neutral';

  interface Props {
    id: string;
    title: string;
    subtitle?: string;
    infoText?: string;
    tone?: KpiTone;
    variant?: KpiChartVariant;
    series?: number[];
    deltaText?: string;
    deltaDirection?: KpiTrendDirection;
    alert?: boolean;
    compact?: boolean;
    icon: Snippet;
    value: Snippet;
    footerAction?: Snippet;
  }

  let {
    id,
    title,
    subtitle = '',
    infoText = '',
    tone = 'indigo',
    variant = 'area',
    series = [28, 44, 38, 48, 36, 62, 54],
    deltaText = '',
    deltaDirection = 'neutral',
    alert = false,
    compact = false,
    icon,
    value,
    footerAction
  }: Props = $props();

  const TONE_MAP: Record<
    KpiTone,
    {
      badgeBg: string;
      stroke: string;
      fillTop: string;
      barActive: string;
      barSoft: string;
      stem: string;
      arrowUp: string;
      arrowDown: string;
    }
  > = {
    indigo: {
      badgeBg: 'from-indigo-400/90 to-indigo-500/95 shadow-indigo-500/15',
      stroke: '#6c7df2',
      fillTop: 'rgba(108, 125, 242, 0.16)',
      barActive: '#6c7df2',
      barSoft: 'rgba(108, 125, 242, 0.18)',
      stem: 'rgba(108, 125, 242, 0.22)',
      arrowUp: 'text-indigo-500 dark:text-indigo-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    },
    emerald: {
      badgeBg: 'from-emerald-400/90 to-teal-500/95 shadow-emerald-500/15',
      stroke: '#34b878',
      fillTop: 'rgba(52, 184, 120, 0.16)',
      barActive: '#34b878',
      barSoft: 'rgba(52, 184, 120, 0.20)',
      stem: 'rgba(52, 184, 120, 0.22)',
      arrowUp: 'text-emerald-600 dark:text-emerald-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    },
    amber: {
      badgeBg: 'from-amber-400/90 to-orange-400/95 shadow-amber-500/15',
      stroke: '#e59235',
      fillTop: 'rgba(229, 146, 53, 0.16)',
      barActive: '#e59235',
      barSoft: 'rgba(229, 146, 53, 0.20)',
      stem: 'rgba(229, 146, 53, 0.22)',
      arrowUp: 'text-amber-600 dark:text-amber-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    },
    rose: {
      badgeBg: 'from-pink-400/90 to-rose-400/95 shadow-rose-500/15',
      stroke: '#e4699b',
      fillTop: 'rgba(228, 105, 155, 0.16)',
      barActive: '#e4699b',
      barSoft: 'rgba(228, 105, 155, 0.20)',
      stem: 'rgba(228, 105, 155, 0.24)',
      arrowUp: 'text-emerald-600 dark:text-emerald-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    },
    purple: {
      badgeBg: 'from-violet-400/90 to-purple-500/95 shadow-purple-500/15',
      stroke: '#8a6de6',
      fillTop: 'rgba(138, 109, 230, 0.16)',
      barActive: '#8a6de6',
      barSoft: 'rgba(138, 109, 230, 0.20)',
      stem: 'rgba(138, 109, 230, 0.22)',
      arrowUp: 'text-violet-500 dark:text-violet-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    },
    sky: {
      badgeBg: 'from-sky-400/90 to-blue-500/95 shadow-sky-500/15',
      stroke: '#4b93eb',
      fillTop: 'rgba(75, 147, 235, 0.16)',
      barActive: '#4b93eb',
      barSoft: 'rgba(75, 147, 235, 0.20)',
      stem: 'rgba(75, 147, 235, 0.22)',
      arrowUp: 'text-sky-600 dark:text-sky-400',
      arrowDown: 'text-rose-500 dark:text-rose-400'
    }
  };

  const theme = $derived(TONE_MAP[tone]);
  const gradId = $derived(`kpi-area-${id}`);

  const SVG_W = 120;
  const SVG_H = 52;
  const PAD_X = 6;
  const PAD_TOP = 8;
  const BASE_Y = 48;

  interface ChartPoint {
    x: number;
    y: number;
    val: number;
  }

  const normalizedSeries = $derived.by(() => {
    const fallback = [24, 38, 30, 48, 42, 60, 52];
    const raw = (series && series.length >= 5 ? series : series && series.length > 0 ? [...fallback.slice(0, 7 - series.length), ...series] : fallback).map((n) =>
      Number.isFinite(n) ? Math.max(0, n) : 0
    );
    const maxVal = Math.max(...raw);
    const minVal = Math.min(...raw);
    const span = maxVal - minVal;

    // Preserve visual rhythm even when all raw values are identical
    if (span === 0) {
      return raw.map((_, i) => (i % 2 === 0 ? 0.32 : 0.48));
    }

    return raw.map((v) => 0.18 + ((v - minVal) / span) * 0.78);
  });

  const points = $derived.by((): ChartPoint[] => {
    const count = normalizedSeries.length;
    const usableW = SVG_W - PAD_X * 2;
    const usableH = BASE_Y - PAD_TOP;
    return normalizedSeries.map((ratio, idx) => ({
      x: PAD_X + (count === 1 ? usableW / 2 : (idx / (count - 1)) * usableW),
      y: BASE_Y - ratio * usableH,
      val: ratio
    }));
  });

  /** Builds a smooth Catmull-Rom converted cubic bezier SVG path across points. */
  function buildSmoothPath(pts: ChartPoint[]): string {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(i + 2, pts.length - 1)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  const linePath = $derived(buildSmoothPath(points));
  const areaPath = $derived.by(() => {
    if (points.length === 0) return '';
    const first = points[0];
    const last = points[points.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${SVG_H} L ${first.x.toFixed(1)} ${SVG_H} Z`;
  });

  const barItems = $derived.by(() => {
    const vals = normalizedSeries.slice(-7);
    const barW = 8.5;
    const gap = 7;
    const totalW = vals.length * barW + (vals.length - 1) * gap;
    const startX = SVG_W - totalW - 2;
    const maxH = 38;

    return vals.map((ratio, idx) => {
      const h = Math.max(8, Math.round(ratio * maxH));
      return {
        x: startX + idx * (barW + gap),
        y: SVG_H - 2 - h,
        w: barW,
        h,
        active: idx % 2 === 1
      };
    });
  });

  const peakPointIndex = $derived.by(() => {
    let bestIdx = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].y < points[bestIdx].y) bestIdx = i;
    }
    return bestIdx;
  });
</script>

<div
  class="group relative flex flex-col justify-between rounded-2xl border bg-card text-card-foreground shadow-xs transition-all duration-200 hover:shadow-sm {compact
    ? 'gap-2.5 px-4 py-3'
    : 'gap-5 p-5'} {alert
    ? 'border-rose-300/70 dark:border-rose-500/30'
    : 'border-border/60 hover:border-border'}"
>
  <!-- Top Row: Glossy Squircle Icon + Title/Subtitle + Info Icon -->
  <div class="flex items-center justify-between gap-2.5">
    <div class="flex items-center gap-2.5 min-w-0">
      <div
        class="relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ring-1 ring-inset ring-white/20 {compact
          ? 'h-9 w-9'
          : 'h-11 w-11'} {theme.badgeBg}"
      >
        {@render icon()}
      </div>
      <div class="min-w-0">
        <h3 class="truncate {compact ? 'text-sm' : 'text-[14.5px]'} font-semibold tracking-tight text-foreground leading-snug">
          {title}
        </h3>
        {#if subtitle}
          <p class="truncate text-xs text-muted-foreground mt-0.5">
            {subtitle}
          </p>
        {/if}
      </div>
    </div>

    {#if infoText}
      <button
        type="button"
        title={infoText}
        aria-label={infoText}
        class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground cursor-help"
      >
        <Info class="h-4 w-4" />
      </button>
    {/if}
  </div>

  <!-- Bottom Row: Primary Value & Delta + Inline SVG Visualization -->
  <div class="flex items-end justify-between gap-2.5">
    <div class="min-w-0 flex-1">
      <div
        class="font-bold tracking-tight text-foreground tabular-nums leading-none whitespace-nowrap {compact
          ? 'text-lg sm:text-xl'
          : 'text-2xl sm:text-[26px]'}"
      >
        {@render value()}
      </div>

      {#if deltaText || footerAction}
        <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {#if deltaText}
            <span class="inline-flex items-center gap-1 font-medium text-muted-foreground">
              <span>{deltaText}</span>
              {#if deltaDirection === 'up'}
                <ArrowUpRight class="h-3.5 w-3.5 shrink-0 {theme.arrowUp}" />
              {:else if deltaDirection === 'down'}
                <ArrowDownRight class="h-3.5 w-3.5 shrink-0 {theme.arrowDown}" />
              {/if}
            </span>
          {/if}

          {#if footerAction}
            {@render footerAction()}
          {/if}
        </div>
      {/if}
    </div>

    <!-- Mini Chart -->
    <div
      class="shrink-0 select-none overflow-visible {compact
        ? 'h-[36px] w-[72px] sm:w-[80px]'
        : 'h-[52px] w-[114px] sm:w-[122px]'}"
      aria-hidden="true"
    >
      <svg viewBox="0 0 {SVG_W} {SVG_H}" class="h-full w-full overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color={theme.fillTop} />
            <stop offset="100%" stop-color="transparent" />
          </linearGradient>
        </defs>

        {#if variant === 'area'}
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={theme.stroke}
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        {:else if variant === 'bars'}
          {#each barItems as bar}
            <rect
              x={bar.x}
              y={bar.y}
              width={bar.w}
              height={bar.h}
              rx="4"
              fill={bar.active ? theme.barActive : theme.barSoft}
            />
          {/each}
        {:else}
          <!-- Dotted-stem node curve -->
          {#each points as pt, idx}
            {#if idx === 0 || idx === peakPointIndex || idx % 2 === 1 || idx === points.length - 1}
              <line
                x1={pt.x}
                y1={pt.y + 3}
                x2={pt.x}
                y2={SVG_H - 1}
                stroke={theme.stem}
                stroke-width="1.5"
                stroke-dasharray="2 2.5"
              />
            {/if}
          {/each}
          <path d={areaPath} fill={`url(#${gradId})`} opacity="0.55" />
          <path
            d={linePath}
            fill="none"
            stroke={theme.stroke}
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          {#each points as pt, idx}
            {#if idx === 0 || idx === peakPointIndex || idx % 2 === 1 || idx === points.length - 1}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={idx === peakPointIndex ? 3.5 : 2.6}
                fill={theme.stroke}
                class="stroke-card"
                stroke-width="1.2"
              />
            {/if}
          {/each}
        {/if}
      </svg>
    </div>
  </div>
</div>
