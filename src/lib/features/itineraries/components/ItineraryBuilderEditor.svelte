<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import MultiCountrySelect from '$lib/components/MultiCountrySelect.svelte';
  import { countries } from '$lib/utils/countries';
  import { lookupHeads as lookupHeadsApi } from '$lib/features/heads/api/heads-api';
  import {
    ACTIVITY_CATEGORIES,
    EXCLUSION_PRESETS,
    HOTEL_CATEGORY_OPTIONS,
    INCLUSION_PRESETS,
    MEAL_PLAN_OPTIONS,
    TRAVEL_TYPE_OPTIONS,
    createItinerary,
    downloadItineraryPdf,
    formatWhatsAppItinerary,
    getItineraryById,
    resolveItineraryImageUrl,
    updateItinerary,
    uploadItineraryImage,
    type ActivityCategory,
    type ItineraryDetail,
    type UpsertItineraryActivity,
    type UpsertItineraryDay,
    type UpsertItineraryRequest
  } from '$lib/features/itineraries/api/itinerary-api';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import * as Alert from '$lib/components/ui/alert';
  import {
    AlertCircle,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Calendar,
    Car,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Compass,
    Copy,
    Eye,
    FileText,
    Hotel,
    ImagePlus,
    Loader2,
    MapPin,
    MessageSquare,
    Minus,
    Plane,
    Plus,
    Save,
    Send,
    SlidersHorizontal,
    Sparkles,
    Sun,
    Trash2,
    Upload,
    User,
    Utensils,
    X
  } from 'lucide-svelte';

  interface Props {
    mode: 'create' | 'edit';
    initialData?: ItineraryDetail | null;
  }

  let { mode, initialData = null }: Props = $props();

  interface DraftActivity extends UpsertItineraryActivity {
    _uid: string;
    _showDetails?: boolean;
  }

  interface DraftDay extends Omit<UpsertItineraryDay, 'activities'> {
    _uid: string;
    _showStay?: boolean;
    _showSummary?: boolean;
    activities: DraftActivity[];
  }

  let uidCounter = 1;
  function nextUid(prefix: string): string {
    uidCounter += 1;
    return `${prefix}-${Date.now()}-${uidCounter}`;
  }

  function createEmptyActivity(sortOrder = 1, category: ActivityCategory | string = 'Tour', defaultTitle = ''): DraftActivity {
    const defaultTime: Record<string, string> = {
      Flight: '08:00',
      Hotel: '15:00',
      Transfer: '10:00',
      Tour: '09:30',
      Meal: '19:30',
      Visa: '11:00',
      FreeTime: 'Afternoon',
      Note: ''
    };
    return {
      _uid: nextUid('act'),
      sortOrder,
      timeSlot: defaultTime[category] ?? '09:00',
      category,
      title: defaultTitle,
      description: '',
      location: '',
      refDetails: '',
      isIncluded: true,
      _showDetails: false
    };
  }

  function computeDayDate(startDateStr: string, dayNum: number): string {
    if (!startDateStr) return '';
    const d = new Date(`${startDateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + (dayNum - 1));
    return d.toISOString().slice(0, 10);
  }

  function createEmptyDay(dayNumber: number, startDateStr = ''): DraftDay {
    return {
      _uid: nextUid('day'),
      dayNumber,
      date: computeDayDate(startDateStr, dayNumber),
      title: dayNumber === 1 ? 'Arrival & Check-In' : `Day ${dayNumber} Exploration`,
      city: '',
      summary: '',
      accommodationName: '',
      roomType: '',
      mealPlan: 'BB',
      transportSummary: '',
      imageUrl: '',
      sortOrder: dayNumber,
      _showStay: false,
      _showSummary: false,
      activities: [createEmptyActivity(1, dayNumber === 1 ? 'Transfer' : 'Tour')]
    };
  }

  // Wizard Steps & Mobile Pane Toggle
  let currentStep = $state<1 | 2 | 3>(1);
  let activeMobilePane = $state<'builder' | 'preview'>('builder');
  let showCitiesField = $state(false);
  let showTermsSection = $state(false);

  // Head lookup state
  let customerHeads = $state<any[]>([]);
  let agentHeads = $state<any[]>([]);
  let loadingCustomers = $state(false);
  let loadingAgents = $state(false);

  // Core Form State
  let clientType = $state<'prospect' | 'customer' | 'agent'>('prospect');
  let headId = $state<number>(0);
  let agentId = $state<number>(0);
  let leadId = $state<number | null>(null);
  let quotationId = $state<number | null>(null);

  let clientName = $state('');
  let clientContact = $state('');
  let clientEmail = $state('');

  let title = $state('');
  let selectedCountries = $state<string[]>([]);
  let customDestinations = $state('');
  let bannerImageUrl = $state('');
  let startDate = $state('');
  let endDate = $state('');
  let durationDays = $state(4);
  let nights = $state(3);
  let adultsCount = $state(2);
  let childrenCount = $state(0);
  let travelType = $state('Family');
  let hotelCategory = $state('4-Star');

  let currency = $state('BHD');
  let pricePerPerson = $state<string>('');
  let totalEstimatedPrice = $state<string>('');
  let showPricesInPdf = $state(true);

  let inclusionsText = $state('Hotel Accommodation with Daily Breakfast\nPrivate Return Airport Transfers');
  let exclusionsText = $state('Personal Expenses, Laundry & Tips');
  let termsText = $state('Rates & availability are subject to change until final confirmation. Passport must be valid for at least 6 months from travel date.');
  let internalNotes = $state('');

  let status = $state<string>('Draft');
  let isTemplate = $state(false);
  let templateName = $state('');

  const initialDays: DraftDay[] = [
    createEmptyDay(1),
    createEmptyDay(2),
    createEmptyDay(3),
    createEmptyDay(4)
  ];
  let days = $state<DraftDay[]>(initialDays);
  let expandedDayUid = $state<string>(initialDays[0]._uid);

  // Upload & Save states
  let uploadingBanner = $state(false);
  let uploadingDayUid = $state<string | null>(null);
  let saving = $state(false);
  let savingAction = $state<'draft' | 'share' | null>(null);
  let loadingTemplate = $state(false);
  let previewingPdf = $state(false);
  let copiedWhatsApp = $state(false);
  let errorMsg = $state('');
  let successMsg = $state('');

  const DURATION_PRESETS = [
    { days: 3, nights: 2, label: '3 Days / 2 Nights' },
    { days: 4, nights: 3, label: '4 Days / 3 Nights' },
    { days: 5, nights: 4, label: '5 Days / 4 Nights' },
    { days: 7, nights: 6, label: '7 Days / 6 Nights' }
  ];

  const CURRENCY_OPTIONS = ['BHD', 'USD', 'AED', 'SAR', 'EUR'];

  const QUICK_ACTIVITIES: { category: ActivityCategory; label: string }[] = [
    { category: 'Flight', label: 'Flight' },
    { category: 'Hotel', label: 'Hotel' },
    { category: 'Transfer', label: 'Transfer' },
    { category: 'Tour', label: 'Sightseeing' },
    { category: 'Meal', label: 'Meal' },
    { category: 'FreeTime', label: 'Free Time' }
  ];

  const countryNameSet = new Set(countries.map((c) => c.name.toLowerCase()));

  function parseDestinationsToState(destStr?: string | null) {
    if (!destStr?.trim()) {
      selectedCountries = [];
      customDestinations = '';
      showCitiesField = false;
      return;
    }
    const tokens = destStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const matchedCountries: string[] = [];
    const leftovers: string[] = [];
    for (const tok of tokens) {
      const exact = countries.find((c) => c.name.toLowerCase() === tok.toLowerCase());
      if (exact && countryNameSet.has(exact.name.toLowerCase())) {
        if (!matchedCountries.includes(exact.name)) matchedCountries.push(exact.name);
      } else {
        leftovers.push(tok);
      }
    }
    selectedCountries = matchedCountries;
    customDestinations = leftovers.join(', ');
    showCitiesField = leftovers.length > 0;
  }

  let combinedDestinations = $derived(
    [
      ...selectedCountries,
      ...customDestinations
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    ].join(', ')
  );

  function hydrateFromItinerary(src: ItineraryDetail, asTemplateClone = false) {
    if (!asTemplateClone) {
      const ct = (src.clientType || 'prospect').toLowerCase();
      clientType = ct === 'customer' || ct === 'agent' ? ct : 'prospect';
      headId = src.headId ?? 0;
      agentId = src.agentId ?? 0;
      leadId = src.leadId ?? null;
      quotationId = src.quotationId ?? null;
      clientName = src.clientName || '';
      clientContact = src.clientContact || '';
      clientEmail = src.clientEmail || '';
      status = src.status || 'Draft';
      isTemplate = Boolean(src.isTemplate);
      templateName = src.templateName || '';
    }

    title = src.title || '';
    bannerImageUrl = src.bannerImageUrl || '';
    parseDestinationsToState(src.destinations);
    startDate = src.startDate ? src.startDate.slice(0, 10) : '';
    endDate = src.endDate ? src.endDate.slice(0, 10) : '';
    durationDays = Math.max(1, src.durationDays || src.days?.length || 1);
    nights = Math.max(0, src.nights ?? durationDays - 1);
    adultsCount = Math.max(1, src.adultsCount || 2);
    childrenCount = Math.max(0, src.childrenCount || 0);
    travelType = src.travelType || 'Family';
    hotelCategory = src.hotelCategory || '4-Star';
    currency = src.currency || 'BHD';
    pricePerPerson = src.pricePerPerson != null ? String(src.pricePerPerson) : '';
    totalEstimatedPrice = src.totalEstimatedPrice != null ? String(src.totalEstimatedPrice) : '';
    showPricesInPdf = src.showPricesInPdf ?? true;
    inclusionsText = src.inclusionsText || '';
    exclusionsText = src.exclusionsText || '';
    termsText = src.termsText || '';
    internalNotes = src.internalNotes || '';
    showTermsSection = Boolean(src.internalNotes?.trim());

    if (src.days && src.days.length > 0) {
      days = src.days
        .slice()
        .sort((a, b) => a.dayNumber - b.dayNumber)
        .map((d, idx) => ({
          _uid: nextUid('day'),
          dayNumber: idx + 1,
          date: d.date ? d.date.slice(0, 10) : '',
          title: d.title || `Day ${idx + 1}`,
          city: d.city || '',
          summary: d.summary || '',
          accommodationName: d.accommodationName || '',
          roomType: d.roomType || '',
          mealPlan: d.mealPlan || '',
          transportSummary: d.transportSummary || '',
          imageUrl: d.imageUrl || '',
          sortOrder: idx + 1,
          _showStay: Boolean(d.accommodationName || d.roomType || d.transportSummary),
          _showSummary: Boolean(d.summary),
          activities: (d.activities || []).map((a, aIdx) => ({
            _uid: nextUid('act'),
            sortOrder: aIdx + 1,
            timeSlot: a.timeSlot || '',
            category: a.category || 'Tour',
            title: a.title || '',
            description: a.description || '',
            location: a.location || '',
            refDetails: a.refDetails || '',
            isIncluded: a.isIncluded ?? true,
            _showDetails: Boolean(a.description || a.location || a.refDetails || !a.isIncluded)
          }))
        }));
      expandedDayUid = days[0]._uid;
    } else {
      const fallback = createEmptyDay(1, startDate);
      days = [fallback];
      expandedDayUid = fallback._uid;
    }
  }

  onMount(async () => {
    if (mode === 'edit' && initialData) {
      hydrateFromItinerary(initialData, false);
    } else if (mode === 'create') {
      const qp = page.url.searchParams;
      const rawLeadId = qp.get('leadId');
      if (rawLeadId && Number(rawLeadId) > 0) leadId = Number(rawLeadId);
      const rawHeadId = qp.get('headId');
      if (rawHeadId && Number(rawHeadId) > 0) {
        clientType = 'customer';
        headId = Number(rawHeadId);
      }
      if (qp.get('name')) clientName = qp.get('name') || '';
      if (qp.get('contact')) clientContact = qp.get('contact') || '';
      if (qp.get('email')) clientEmail = qp.get('email') || '';

      const rawTemplateId = qp.get('templateId');
      if (rawTemplateId && Number(rawTemplateId) > 0) {
        loadingTemplate = true;
        try {
          const tpl = await getItineraryById(rawTemplateId);
          hydrateFromItinerary(tpl, true);
        } catch (err: any) {
          errorMsg = err?.message || 'Could not load selected package template.';
        } finally {
          loadingTemplate = false;
        }
      }
    }

    loadingCustomers = true;
    lookupHeadsApi('', 1000, 'customer')
      .then((res) => (customerHeads = res))
      .catch((e) => console.error('Customer heads lookup failed:', e))
      .finally(() => (loadingCustomers = false));

    loadingAgents = true;
    lookupHeadsApi('', 1000, 'agent')
      .then((res) => (agentHeads = res))
      .catch((e) => console.error('Agent heads lookup failed:', e))
      .finally(() => (loadingAgents = false));
  });

  function handleClientTypeSwitch(next: 'prospect' | 'customer' | 'agent') {
    clientType = next;
    if (next === 'prospect') {
      headId = 0;
      agentId = 0;
    } else if (next === 'customer') {
      agentId = 0;
    } else {
      headId = 0;
    }
  }

  function handleHeadSelect(_selectedId: number, head: any) {
    if (!head) return;
    const fullName = head.companyName || `${head.firstName || ''} ${head.lastName || ''}`.trim();
    if (fullName) clientName = fullName;
    if (head.mobileNo) clientContact = head.mobileNo;
    if (head.email) clientEmail = head.email;
  }

  function syncEndDateFromStart() {
    if (!startDate) {
      endDate = '';
      return;
    }
    endDate = computeDayDate(startDate, Math.max(1, durationDays));
    days = days.map((d, idx) => ({
      ...d,
      date: computeDayDate(startDate, idx + 1)
    }));
  }

  function applyDurationAndSyncDays(nextDays: number, nextNights?: number) {
    const clamped = Math.max(1, Math.min(45, Number(nextDays) || 1));
    durationDays = clamped;
    nights = nextNights != null ? Math.max(0, nextNights) : Math.max(0, clamped - 1);

    const updated = [...days];
    if (updated.length < clamped) {
      for (let i = updated.length + 1; i <= clamped; i++) {
        updated.push(createEmptyDay(i, startDate));
      }
    } else if (updated.length > clamped) {
      updated.length = clamped;
    }
    days = renumberDays(updated);
    if (!days.some((d) => d._uid === expandedDayUid)) {
      expandedDayUid = days[0]._uid;
    }
    syncEndDateFromStart();
  }

  function renumberDays(list: DraftDay[]): DraftDay[] {
    return list.map((d, idx) => ({
      ...d,
      dayNumber: idx + 1,
      sortOrder: idx + 1,
      date: startDate ? computeDayDate(startDate, idx + 1) : d.date,
      activities: d.activities.map((a, aIdx) => ({ ...a, sortOrder: aIdx + 1 }))
    }));
  }

  function addDay() {
    const nextNum = days.length + 1;
    const newDay = createEmptyDay(nextNum, startDate);
    const nextList = [...days, newDay];
    days = nextList;
    durationDays = nextList.length;
    nights = Math.max(0, nextList.length - 1);
    expandedDayUid = newDay._uid;
    syncEndDateFromStart();
  }

  function duplicateDay(index: number) {
    const source = days[index];
    const cloned: DraftDay = {
      ...source,
      _uid: nextUid('day'),
      title: `${source.title} (Copy)`,
      activities: source.activities.map((a, aIdx) => ({
        ...a,
        _uid: nextUid('act'),
        sortOrder: aIdx + 1
      }))
    };
    const next = [...days];
    next.splice(index + 1, 0, cloned);
    days = renumberDays(next);
    durationDays = days.length;
    nights = Math.max(0, days.length - 1);
    expandedDayUid = cloned._uid;
  }

  function moveDay(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= days.length) return;
    const next = [...days];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    days = renumberDays(next);
  }

  function removeDay(index: number) {
    if (days.length <= 1) return;
    const next = days.filter((_, i) => i !== index);
    days = renumberDays(next);
    durationDays = days.length;
    nights = Math.max(0, days.length - 1);
    if (!days.some((d) => d._uid === expandedDayUid)) {
      expandedDayUid = days[Math.max(0, index - 1)]._uid;
    }
  }

  function addActivity(dayIndex: number, category: ActivityCategory = 'Tour') {
    const day = days[dayIndex];
    const nextAct = createEmptyActivity(day.activities.length + 1, category);
    days = days.map((d, idx) =>
      idx === dayIndex ? { ...d, activities: [...d.activities, nextAct] } : d
    );
  }

  function moveActivity(dayIndex: number, actIndex: number, delta: -1 | 1) {
    const day = days[dayIndex];
    const target = actIndex + delta;
    if (target < 0 || target >= day.activities.length) return;
    const list = [...day.activities];
    const [moved] = list.splice(actIndex, 1);
    list.splice(target, 0, moved);
    const reordered = list.map((a, idx) => ({ ...a, sortOrder: idx + 1 }));
    days = days.map((d, idx) => (idx === dayIndex ? { ...d, activities: reordered } : d));
  }

  function removeActivity(dayIndex: number, actIndex: number) {
    days = days.map((d, idx) => {
      if (idx !== dayIndex) return d;
      const list = d.activities.filter((_, i) => i !== actIndex).map((a, i) => ({ ...a, sortOrder: i + 1 }));
      return { ...d, activities: list };
    });
  }

  function togglePresetLine(which: 'inclusions' | 'exclusions', line: string) {
    const current = (which === 'inclusions' ? inclusionsText : exclusionsText)
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((l) => l.toLowerCase() === line.toLowerCase());
    const next = exists
      ? current.filter((l) => l.toLowerCase() !== line.toLowerCase())
      : [...current, line];
    const joined = next.join('\n');
    if (which === 'inclusions') inclusionsText = joined;
    else exclusionsText = joined;
  }

  function hasPresetLine(which: 'inclusions' | 'exclusions', line: string): boolean {
    const raw = which === 'inclusions' ? inclusionsText : exclusionsText;
    return raw
      .split('\n')
      .map((s) => s.trim().toLowerCase())
      .includes(line.toLowerCase());
  }

  async function handleBannerUpload(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    uploadingBanner = true;
    errorMsg = '';
    try {
      const res = await uploadItineraryImage(file);
      bannerImageUrl = res.url;
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to upload banner image.';
    } finally {
      uploadingBanner = false;
    }
  }

  async function handleDayImageUpload(dayUid: string, dayIndex: number, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    uploadingDayUid = dayUid;
    errorMsg = '';
    try {
      const res = await uploadItineraryImage(file);
      days = days.map((d, idx) => (idx === dayIndex ? { ...d, imageUrl: res.url } : d));
    } catch (err: any) {
      errorMsg = err?.message || 'Failed to upload day photo.';
    } finally {
      uploadingDayUid = null;
    }
  }

  function buildPayload(overrideStatus?: string): UpsertItineraryRequest {
    return {
      clientType,
      headId: clientType === 'customer' && headId > 0 ? headId : null,
      agentId: clientType === 'agent' && agentId > 0 ? agentId : null,
      leadId: leadId ?? null,
      quotationId: quotationId ?? null,
      clientName: isTemplate && !clientName.trim() ? 'Reusable Template' : clientName.trim(),
      clientContact: clientContact.trim() || null,
      clientEmail: clientEmail.trim() || null,
      title: title.trim(),
      destinations: combinedDestinations || null,
      bannerImageUrl: bannerImageUrl.trim() || null,
      startDate: startDate || null,
      endDate: endDate || null,
      durationDays: Math.max(1, Number(durationDays) || days.length),
      nights: Math.max(0, Number(nights) || 0),
      adultsCount: Math.max(1, Number(adultsCount) || 1),
      childrenCount: Math.max(0, Number(childrenCount) || 0),
      travelType: travelType || null,
      hotelCategory: hotelCategory || null,
      currency: currency.trim() || 'BHD',
      pricePerPerson: pricePerPerson !== '' && !Number.isNaN(Number(pricePerPerson)) ? Number(pricePerPerson) : null,
      totalEstimatedPrice:
        totalEstimatedPrice !== '' && !Number.isNaN(Number(totalEstimatedPrice))
          ? Number(totalEstimatedPrice)
          : null,
      showPricesInPdf,
      inclusionsText: inclusionsText.trim() || null,
      exclusionsText: exclusionsText.trim() || null,
      termsText: termsText.trim() || null,
      internalNotes: internalNotes.trim() || null,
      status: overrideStatus || status || 'Draft',
      isTemplate,
      templateName: isTemplate ? (templateName.trim() || title.trim()) : null,
      days: days.map((d, idx) => ({
        dayNumber: idx + 1,
        date: d.date || null,
        title: d.title.trim() || `Day ${idx + 1}`,
        city: d.city?.trim() || null,
        summary: d.summary?.trim() || null,
        accommodationName: d.accommodationName?.trim() || null,
        roomType: d.roomType?.trim() || null,
        mealPlan: d.mealPlan?.trim() || null,
        transportSummary: d.transportSummary?.trim() || null,
        imageUrl: d.imageUrl?.trim() || null,
        sortOrder: idx + 1,
        activities: d.activities
          .filter((a) => a.title.trim().length > 0)
          .map((a, aIdx) => ({
            sortOrder: aIdx + 1,
            timeSlot: a.timeSlot?.trim() || null,
            category: a.category || 'Tour',
            title: a.title.trim(),
            description: a.description?.trim() || null,
            location: a.location?.trim() || null,
            refDetails: a.refDetails?.trim() || null,
            isIncluded: a.isIncluded
          }))
      }))
    };
  }

  function validateForm(): { message: string; step: 1 | 2 | 3 } | null {
    if (!title.trim()) return { message: 'Give your itinerary a Trip Title first.', step: 1 };
    if (!isTemplate && !clientName.trim()) return { message: 'Enter a Client Name or toggle "Save as Reusable Template".', step: 1 };
    if (clientType === 'customer' && !headId) return { message: 'Please select a Customer Head or switch to Prospect.', step: 1 };
    if (clientType === 'agent' && !agentId) return { message: 'Please select an Agent Head.', step: 1 };
    if (isTemplate && !(templateName.trim() || title.trim())) return { message: 'Enter a Package Template Name.', step: 1 };
    return null;
  }

  async function handleSave(targetAction: 'draft' | 'share') {
    errorMsg = '';
    successMsg = '';
    const err = validateForm();
    if (err) {
      currentStep = err.step;
      errorMsg = err.message;
      return;
    }

    saving = true;
    savingAction = targetAction;
    try {
      const nextStatus = targetAction === 'share' ? 'Shared' : mode === 'create' ? 'Draft' : status;
      const payload = buildPayload(nextStatus);
      const saved =
        mode === 'edit' && initialData
          ? await updateItinerary(initialData.id, payload)
          : await createItinerary(payload);

      status = saved.status;
      successMsg =
        mode === 'edit'
          ? `Itinerary ${saved.documentNumber} updated successfully.`
          : `Itinerary ${saved.documentNumber} created successfully.`;
      setTimeout(() => {
        goto(`/itineraries/${saved.id}`);
      }, 450);
    } catch (e: any) {
      errorMsg = e?.detail || e?.message || 'Failed to save itinerary.';
    } finally {
      saving = false;
      savingAction = null;
    }
  }

  async function handlePreviewPdf() {
    if (!initialData?.id) return;
    previewingPdf = true;
    try {
      const blob = await downloadItineraryPdf(initialData.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (e: any) {
      errorMsg = e?.message || 'Failed to open PDF preview.';
    } finally {
      previewingPdf = false;
    }
  }

  async function handleCopyWhatsApp() {
    const text = formatWhatsAppItinerary({
      title: title || 'Travel Itinerary',
      destinations: combinedDestinations,
      durationDays,
      nights,
      startDate,
      endDate,
      showPricesInPdf,
      pricePerPerson: pricePerPerson ? Number(pricePerPerson) : null,
      totalEstimatedPrice: totalEstimatedPrice ? Number(totalEstimatedPrice) : null,
      currency,
      inclusionsText,
      exclusionsText,
      days: days.map((d, idx) => ({
        dayNumber: idx + 1,
        title: d.title || `Day ${idx + 1}`,
        city: d.city,
        accommodationName: d.accommodationName,
        mealPlan: d.mealPlan,
        summary: d.summary,
        activities: d.activities.filter((a) => a.title.trim())
      }))
    });
    await navigator.clipboard.writeText(text);
    copiedWhatsApp = true;
    setTimeout(() => (copiedWhatsApp = false), 2200);
  }
</script>

<PageHeader
  title={mode === 'edit' ? `Edit ${initialData?.documentNumber || 'Itinerary'}` : 'Create Travel Itinerary'}
  description="Follow the 3 quick steps below — changes update your live client brochure in real time."
>
  <div class="flex flex-wrap items-center gap-2">
    <Button
      variant="outline"
      size="sm"
      onclick={() => goto(mode === 'edit' && initialData ? `/itineraries/${initialData.id}` : '/itineraries')}
      class="gap-1.5 text-xs"
    >
      <ArrowLeft class="h-3.5 w-3.5" />
      <span>{mode === 'edit' ? 'Back' : 'All Itineraries'}</span>
    </Button>

    <Button variant="outline" size="sm" onclick={handleCopyWhatsApp} class="gap-1.5 text-xs">
      {#if copiedWhatsApp}
        <CheckCircle2 class="h-3.5 w-3.5 text-emerald-600" />
        <span>Copied!</span>
      {:else}
        <MessageSquare class="h-3.5 w-3.5 text-emerald-600" />
        <span>WhatsApp Text</span>
      {/if}
    </Button>

    {#if mode === 'edit' && initialData?.id}
      <Button variant="outline" size="sm" onclick={handlePreviewPdf} disabled={previewingPdf} class="gap-1.5 text-xs">
        <Eye class="h-3.5 w-3.5 text-primary" />
        <span>{previewingPdf ? 'Opening...' : 'PDF'}</span>
      </Button>
    {/if}

    <Button
      variant="outline"
      size="sm"
      onclick={() => handleSave('draft')}
      disabled={saving}
      class="gap-1.5 text-xs"
    >
      {#if saving && savingAction === 'draft'}
        <Loader2 class="h-3.5 w-3.5 animate-spin" />
        <span>Saving...</span>
      {:else}
        <Save class="h-3.5 w-3.5" />
        <span>{mode === 'edit' ? 'Save' : 'Save Draft'}</span>
      {/if}
    </Button>

    <Button
      variant="default"
      size="sm"
      onclick={() => handleSave('share')}
      disabled={saving}
      class="gap-1.5 text-xs"
    >
      {#if saving && savingAction === 'share'}
        <Loader2 class="h-3.5 w-3.5 animate-spin" />
        <span>Saving...</span>
      {:else}
        <Send class="h-3.5 w-3.5" />
        <span>Save & Share</span>
      {/if}
    </Button>
  </div>
</PageHeader>

{#if errorMsg}
  <Alert.Root variant="destructive" class="mb-4">
    <AlertCircle class="h-4 w-4" />
    <Alert.Description class="text-xs">{errorMsg}</Alert.Description>
  </Alert.Root>
{/if}

{#if successMsg}
  <Alert.Root class="mb-4 border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
    <CheckCircle2 class="h-4 w-4" />
    <Alert.Description class="text-xs font-medium">{successMsg}</Alert.Description>
  </Alert.Root>
{/if}

{#if loadingTemplate}
  <div class="mb-4 flex items-center gap-2 text-xs text-muted-foreground p-3 rounded-lg border border-border bg-card">
    <Loader2 class="h-4 w-4 animate-spin text-primary" />
    <span>Loading package template...</span>
  </div>
{/if}

<!-- Mobile Builder / Preview Switch -->
<div class="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-muted mb-4 border border-border">
  <button
    type="button"
    onclick={() => (activeMobilePane = 'builder')}
    class="flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer {activeMobilePane === 'builder'
      ? 'bg-primary text-primary-foreground shadow-xs'
      : 'text-muted-foreground hover:text-foreground'}"
  >
    Editor
  </button>
  <button
    type="button"
    onclick={() => (activeMobilePane = 'preview')}
    class="flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer {activeMobilePane === 'preview'
      ? 'bg-primary text-primary-foreground shadow-xs'
      : 'text-muted-foreground hover:text-foreground'}"
  >
    Live Brochure Preview
  </button>
</div>

<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
  <!-- LEFT: GUIDED 3-STEP BUILDER (8 cols) -->
  <div class="lg:col-span-8 space-y-5 {activeMobilePane === 'preview' ? 'hidden lg:block' : ''}">
    <!-- Step Progress Bar -->
    <div class="grid grid-cols-3 gap-2 p-1.5 rounded-xl bg-card border border-border shadow-2xs">
      {#each [
        { num: 1, title: 'Trip & Banner', sub: 'Client, dates & cover' },
        { num: 2, title: 'Daily Schedule', sub: `${days.length} ${days.length === 1 ? 'day' : 'days'} planned` },
        { num: 3, title: 'Price & Inclusions', sub: 'Quote & package terms' }
      ] as step}
        <button
          type="button"
          onclick={() => (currentStep = step.num as 1 | 2 | 3)}
          class="flex items-center gap-2.5 p-2.5 rounded-lg text-left transition-all cursor-pointer {currentStep === step.num
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'hover:bg-muted/70 text-foreground'}"
        >
          <span
            class="h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 {currentStep === step.num
              ? 'bg-white/20 text-white'
              : currentStep > step.num
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'bg-muted text-muted-foreground'}"
          >
            {#if currentStep > step.num}
              <Check class="h-3.5 w-3.5" />
            {:else}
              {step.num}
            {/if}
          </span>
          <div class="min-w-0">
            <div class="text-xs font-bold truncate">{step.title}</div>
            <div class="text-[10px] truncate {currentStep === step.num ? 'text-white/80' : 'text-muted-foreground'}">
              {step.sub}
            </div>
          </div>
        </button>
      {/each}
    </div>

    <!-- STEP 1: TRIP OVERVIEW, COVER BANNER & CLIENT -->
    {#if currentStep === 1}
      <Card class="bg-card">
        <CardContent class="p-5 space-y-6 text-xs">
          <!-- Cover Banner Upload -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-bold text-foreground flex items-center gap-1.5 text-sm">
                <ImagePlus class="h-4 w-4 text-primary" />
                <span>Cover Banner Image</span>
                <span class="text-[11px] font-normal text-muted-foreground">(Shown on PDF & preview)</span>
              </span>
              {#if bannerImageUrl}
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onclick={() => (bannerImageUrl = '')}
                  class="text-destructive hover:text-destructive gap-1"
                >
                  <Trash2 class="h-3 w-3" />
                  <span>Remove Banner</span>
                </Button>
              {/if}
            </div>

            {#if bannerImageUrl}
              <div class="relative rounded-xl overflow-hidden border border-border bg-muted/30 group">
                <img
                  src={resolveItineraryImageUrl(bannerImageUrl)}
                  alt="Itinerary banner preview"
                  class="w-full h-44 object-cover"
                />
                <label
                  for="bannerUploadReplace"
                  class="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-background/90 backdrop-blur border border-border text-xs font-semibold text-foreground shadow-sm cursor-pointer hover:bg-background inline-flex items-center gap-1.5"
                >
                  {#if uploadingBanner}
                    <Loader2 class="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Uploading...</span>
                  {:else}
                    <Upload class="h-3.5 w-3.5 text-primary" />
                    <span>Change Photo</span>
                  {/if}
                </label>
                <input
                  id="bannerUploadReplace"
                  type="file"
                  accept=".jpg,.jpeg,.jfif,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                  class="hidden"
                  onchange={handleBannerUpload}
                />
              </div>
            {:else}
              <label
                for="bannerUploadEmpty"
                class="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/35 p-6 text-center cursor-pointer transition-colors"
              >
                {#if uploadingBanner}
                  <Loader2 class="h-7 w-7 animate-spin text-primary" />
                  <span class="font-semibold text-foreground">Uploading banner image...</span>
                {:else}
                  <div class="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                    <ImagePlus class="h-5 w-5" />
                  </div>
                  <div>
                    <div class="font-semibold text-foreground">Click to upload a Cover Banner Photo</div>
                    <div class="text-[11px] text-muted-foreground mt-0.5">Landscape JPG, PNG, WEBP or GIF (max 20 MB) — appears on client PDF header</div>
                  </div>
                {/if}
              </label>
              <input
                id="bannerUploadEmpty"
                type="file"
                accept=".jpg,.jpeg,.jfif,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                class="hidden"
                onchange={handleBannerUpload}
              />
            {/if}
          </div>

          <!-- Core Trip Info -->
          <div class="space-y-4 pt-4 border-t border-border">
            <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div class="md:col-span-7 space-y-1.5">
                <label for="itineraryTitle" class="font-semibold text-foreground block">Trip Title *</label>
                <Input
                  id="itineraryTitle"
                  bind:value={title}
                  placeholder="e.g., 5 Days Magical Georgia Escape"
                  class="h-10 text-sm"
                  required
                />
              </div>

              <div class="md:col-span-5 space-y-1.5">
                <div class="flex items-center justify-between">
                  <label for="itineraryCountries" class="font-semibold text-foreground block">Destination Country</label>
                  <button
                    type="button"
                    onclick={() => (showCitiesField = !showCitiesField)}
                    class="text-[11px] text-primary hover:underline cursor-pointer"
                  >
                    {showCitiesField ? 'Hide cities' : '+ Add specific cities'}
                  </button>
                </div>
                <MultiCountrySelect id="itineraryCountries" bind:values={selectedCountries} placeholder="Pick destination(s)..." />
              </div>
            </div>

            {#if showCitiesField}
              <div class="space-y-1">
                <label for="itineraryCities" class="font-semibold text-foreground block">Specific Cities / Regions (Optional)</label>
                <Input
                  id="itineraryCities"
                  bind:value={customDestinations}
                  placeholder="e.g., Tbilisi, Gudauri, Batumi"
                />
              </div>
            {/if}

            <!-- Quick Duration + Start Date + Travelers -->
            <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start pt-1">
              <div class="md:col-span-6 space-y-1.5">
                <span class="font-semibold text-foreground block">How long is the trip?</span>
                <div class="flex flex-wrap gap-1.5">
                  {#each DURATION_PRESETS as p}
                    <button
                      type="button"
                      onclick={() => applyDurationAndSyncDays(p.days, p.nights)}
                      class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors {durationDays === p.days && nights === p.nights
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-foreground hover:bg-muted'}"
                    >
                      {p.label}
                    </button>
                  {/each}
                </div>
                <div class="flex items-center gap-2 pt-1.5 text-[11px] text-muted-foreground">
                  <span>Custom:</span>
                  <Input
                    aria-label="Custom days"
                    type="number"
                    min="1"
                    max="45"
                    value={durationDays}
                    oninput={(e) => applyDurationAndSyncDays(Number((e.currentTarget as HTMLInputElement).value))}
                    class="w-16 h-7 text-xs text-center"
                  />
                  <span>Days /</span>
                  <Input
                    aria-label="Custom nights"
                    type="number"
                    min="0"
                    max="44"
                    bind:value={nights}
                    class="w-16 h-7 text-xs text-center"
                  />
                  <span>Nights</span>
                </div>
              </div>

              <div class="md:col-span-3 space-y-1.5">
                <label for="itineraryStartDate" class="font-semibold text-foreground block">Travel Start Date</label>
                <Input id="itineraryStartDate" type="date" bind:value={startDate} onchange={syncEndDateFromStart} class="h-9" />
                {#if endDate}
                  <div class="text-[11px] text-muted-foreground">
                    Returns: <span class="font-mono font-semibold text-foreground">{endDate}</span>
                  </div>
                {/if}
              </div>

              <div class="md:col-span-3 space-y-1.5">
                <span class="font-semibold text-foreground block">Travelers</span>
                <div class="flex items-center gap-2">
                  <div class="flex items-center border border-border rounded-md bg-background">
                    <button
                      type="button"
                      onclick={() => (adultsCount = Math.max(1, adultsCount - 1))}
                      class="p-1.5 hover:bg-muted cursor-pointer"
                      aria-label="Decrease adults"
                    >
                      <Minus class="h-3 w-3" />
                    </button>
                    <span class="px-2 font-semibold">{adultsCount}A</span>
                    <button
                      type="button"
                      onclick={() => (adultsCount = Math.min(50, adultsCount + 1))}
                      class="p-1.5 hover:bg-muted cursor-pointer"
                      aria-label="Increase adults"
                    >
                      <Plus class="h-3 w-3" />
                    </button>
                  </div>
                  <div class="flex items-center border border-border rounded-md bg-background">
                    <button
                      type="button"
                      onclick={() => (childrenCount = Math.max(0, childrenCount - 1))}
                      class="p-1.5 hover:bg-muted cursor-pointer"
                      aria-label="Decrease children"
                    >
                      <Minus class="h-3 w-3" />
                    </button>
                    <span class="px-2 font-semibold">{childrenCount}C</span>
                    <button
                      type="button"
                      onclick={() => (childrenCount = Math.min(50, childrenCount + 1))}
                      class="p-1.5 hover:bg-muted cursor-pointer"
                      aria-label="Increase children"
                    >
                      <Plus class="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Style & Hotel Tier Pills -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div class="space-y-1.5">
                <span class="font-semibold text-foreground block">Trip Style</span>
                <div class="flex flex-wrap gap-1.5">
                  {#each TRAVEL_TYPE_OPTIONS as opt}
                    <button
                      type="button"
                      onclick={() => (travelType = opt)}
                      class="px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors {travelType === opt
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-muted-foreground hover:text-foreground'}"
                    >
                      {opt}
                    </button>
                  {/each}
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="font-semibold text-foreground block">Hotel Category</span>
                <div class="flex flex-wrap gap-1.5">
                  {#each HOTEL_CATEGORY_OPTIONS as opt}
                    <button
                      type="button"
                      onclick={() => (hotelCategory = opt)}
                      class="px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors {hotelCategory === opt
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-muted-foreground hover:text-foreground'}"
                    >
                      {opt}
                    </button>
                  {/each}
                </div>
              </div>
            </div>
          </div>

          <!-- Client Section -->
          <div class="space-y-4 pt-4 border-t border-border">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-foreground flex items-center gap-1.5 text-sm">
                <User class="h-4 w-4 text-primary" />
                <span>Who is this itinerary for?</span>
              </span>
              <label for="itineraryIsTemplate" class="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer">
                <input
                  id="itineraryIsTemplate"
                  type="checkbox"
                  bind:checked={isTemplate}
                  class="rounded border-border text-primary focus:ring-primary"
                />
                <span>Save as Reusable Package Template</span>
              </label>
            </div>

            {#if isTemplate}
              <div class="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-1.5">
                <label for="itineraryTemplateName" class="font-semibold text-foreground block">Package Template Name *</label>
                <Input
                  id="itineraryTemplateName"
                  bind:value={templateName}
                  placeholder="e.g., 5D/4N Georgia Standard Package"
                />
              </div>
            {:else}
              <div class="flex flex-wrap gap-2">
                {#each [
                  { id: 'prospect', label: 'New Prospect / Walk-in' },
                  { id: 'customer', label: 'Existing Customer' },
                  { id: 'agent', label: 'Travel Agent' }
                ] as opt}
                  <button
                    type="button"
                    onclick={() => handleClientTypeSwitch(opt.id as 'prospect' | 'customer' | 'agent')}
                    class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors {clientType === opt.id
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background border-border text-foreground hover:bg-muted'}"
                  >
                    {opt.label}
                  </button>
                {/each}
              </div>

              {#if clientType === 'customer'}
                <div class="space-y-1">
                  <label for="itineraryCustomerHead" class="font-semibold text-foreground block">Select Customer *</label>
                  <HeadSelect
                    id="itineraryCustomerHead"
                    bind:value={headId}
                    heads={customerHeads}
                    clientType="customer"
                    loading={loadingCustomers}
                    onchange={handleHeadSelect}
                  />
                </div>
              {:else if clientType === 'agent'}
                <div class="space-y-1">
                  <label for="itineraryAgentHead" class="font-semibold text-foreground block">Select Agent *</label>
                  <HeadSelect
                    id="itineraryAgentHead"
                    bind:value={agentId}
                    heads={agentHeads}
                    clientType="agent"
                    loading={loadingAgents}
                    onchange={handleHeadSelect}
                  />
                </div>
              {/if}

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="space-y-1">
                  <label for="itineraryClientName" class="font-semibold text-foreground block">Client Name *</label>
                  <Input id="itineraryClientName" bind:value={clientName} placeholder="e.g., Ahmed Al Khalifa" />
                </div>
                <div class="space-y-1">
                  <label for="itineraryClientContact" class="font-semibold text-foreground block">Phone / WhatsApp</label>
                  <Input id="itineraryClientContact" bind:value={clientContact} placeholder="+973 3300 0000" />
                </div>
                <div class="space-y-1">
                  <label for="itineraryClientEmail" class="font-semibold text-foreground block">Email</label>
                  <Input id="itineraryClientEmail" type="email" bind:value={clientEmail} placeholder="client@example.com" />
                </div>
              </div>
            {/if}
          </div>

          <div class="flex justify-end pt-2 border-t border-border">
            <Button type="button" onclick={() => (currentStep = 2)} class="gap-1.5 text-xs">
              <span>Next: Plan Daily Schedule</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>

    <!-- STEP 2: ACCORDION DAY-BY-DAY PLANNER -->
    {:else if currentStep === 2}
      <div class="space-y-4">
        <!-- Day Selector Pill Strip -->
        <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-card border border-border">
          <div class="flex flex-wrap items-center gap-1.5">
            {#each days as d, i (d._uid)}
              <button
                type="button"
                onclick={() => (expandedDayUid = d._uid)}
                class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors {expandedDayUid === d._uid
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted/60 text-foreground hover:bg-muted'}"
              >
                Day {i + 1}
              </button>
            {/each}
          </div>
          <Button type="button" size="xs" variant="outline" onclick={addDay} class="gap-1">
            <Plus class="h-3.5 w-3.5" />
            <span>Add Day</span>
          </Button>
        </div>

        <!-- Accordion Day List -->
        {#each days as day, dIdx (day._uid)}
          {@const isExpanded = expandedDayUid === day._uid}
          <Card class="bg-card overflow-hidden transition-all {isExpanded ? 'border-primary/40 shadow-sm' : ''}">
            <!-- Collapsible Header -->
            <div
              class="px-4 py-3 flex flex-wrap items-center justify-between gap-2 {isExpanded
                ? 'bg-primary/5 border-b border-border'
                : 'hover:bg-muted/30 cursor-pointer'}"
            >
              <button
                type="button"
                onclick={() => (expandedDayUid = isExpanded ? '' : day._uid)}
                class="flex-1 flex items-center gap-3 text-left cursor-pointer min-w-0"
              >
                <span class="px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-bold shrink-0">
                  DAY {dIdx + 1}
                </span>
                <div class="min-w-0 flex-1">
                  <div class="text-sm font-bold text-foreground truncate">{day.title || `Day ${dIdx + 1}`}</div>
                  {#if !isExpanded}
                    <div class="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2">
                      {#if day.city}
                        <span>{day.city}</span>
                      {/if}
                      <span>· {day.activities.filter((a) => a.title.trim()).length} activities</span>
                      {#if day.accommodationName}
                        <span>· 🏨 {day.accommodationName}</span>
                      {/if}
                      {#if day.imageUrl}
                        <span>· 🖼️ Photo attached</span>
                      {/if}
                    </div>
                  {/if}
                </div>
                {#if isExpanded}
                  <ChevronUp class="h-4 w-4 text-muted-foreground shrink-0" />
                {:else}
                  <ChevronDown class="h-4 w-4 text-muted-foreground shrink-0" />
                {/if}
              </button>

              {#if isExpanded}
                <div class="flex items-center gap-0.5 pl-2 border-l border-border">
                  <Button type="button" variant="ghost" size="icon-xs" onclick={() => moveDay(dIdx, -1)} disabled={dIdx === 0} title="Move up">
                    <ArrowUp class="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-xs" onclick={() => moveDay(dIdx, 1)} disabled={dIdx === days.length - 1} title="Move down">
                    <ArrowDown class="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-xs" onclick={() => duplicateDay(dIdx)} title="Duplicate day">
                    <Copy class="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onclick={() => removeDay(dIdx)}
                    disabled={days.length <= 1}
                    class="text-destructive hover:text-destructive"
                    title="Delete day"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </Button>
                </div>
              {/if}
            </div>

            {#if isExpanded}
              <CardContent class="p-4 space-y-5 text-xs">
                <!-- Day Essentials: Title, City & Day Photo -->
                <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                  <div class="md:col-span-5 space-y-1">
                    <label for={`day-title-${day._uid}`} class="font-semibold text-foreground block">Day Title *</label>
                    <Input id={`day-title-${day._uid}`} bind:value={day.title} placeholder="e.g., Arrival & Old Town Walk" />
                  </div>
                  <div class="md:col-span-3 space-y-1">
                    <label for={`day-city-${day._uid}`} class="font-semibold text-foreground block">City</label>
                    <Input id={`day-city-${day._uid}`} bind:value={day.city} placeholder="e.g., Tbilisi" />
                  </div>
                  <div class="md:col-span-4 space-y-1">
                    <span class="font-semibold text-foreground block">Day Photo (Optional)</span>
                    {#if day.imageUrl}
                      <div class="flex items-center gap-2 p-1.5 rounded-lg border border-border bg-muted/20">
                        <img
                          src={resolveItineraryImageUrl(day.imageUrl)}
                          alt={`Day ${dIdx + 1}`}
                          class="h-10 w-14 object-cover rounded shrink-0"
                        />
                        <div class="flex-1 min-w-0 flex items-center gap-1">
                          <label
                            for={`day-img-rep-${day._uid}`}
                            class="px-2 py-1 rounded bg-background border border-border text-[11px] font-medium cursor-pointer hover:bg-muted"
                          >
                            Change
                          </label>
                          <button
                            type="button"
                            onclick={() => (day.imageUrl = '')}
                            class="p-1 text-destructive hover:bg-destructive/10 rounded cursor-pointer"
                            aria-label="Remove day photo"
                          >
                            <X class="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <input
                          id={`day-img-rep-${day._uid}`}
                          type="file"
                          accept=".jpg,.jpeg,.jfif,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                          class="hidden"
                          onchange={(e) => handleDayImageUpload(day._uid, dIdx, e)}
                        />
                      </div>
                    {:else}
                      <label
                        for={`day-img-${day._uid}`}
                        class="h-9 px-3 rounded-md border border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/35 flex items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                      >
                        {#if uploadingDayUid === day._uid}
                          <Loader2 class="h-3.5 w-3.5 animate-spin text-primary" />
                          <span>Uploading...</span>
                        {:else}
                          <ImagePlus class="h-3.5 w-3.5 text-primary" />
                          <span>Upload Day Photo</span>
                        {/if}
                      </label>
                      <input
                        id={`day-img-${day._uid}`}
                        type="file"
                        accept=".jpg,.jpeg,.jfif,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                        class="hidden"
                        onchange={(e) => handleDayImageUpload(day._uid, dIdx, e)}
                      />
                    {/if}
                  </div>
                </div>

                <!-- Progressive Disclosure: Stay, Meals & Transport -->
                <div class="rounded-lg border border-border/80 bg-muted/15 p-3 space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onclick={() => (day._showStay = !day._showStay)}
                      class="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer"
                    >
                      <Hotel class="h-3.5 w-3.5 text-primary" />
                      <span>
                        {#if day.accommodationName || day.mealPlan || day.transportSummary}
                          Stay & Transfer: {[day.accommodationName, day.mealPlan, day.transportSummary].filter(Boolean).join(' · ')}
                        {:else}
                          + Add Overnight Hotel, Meals & Transfer
                        {/if}
                      </span>
                    </button>
                    <button
                      type="button"
                      onclick={() => (day._showStay = !day._showStay)}
                      class="text-[11px] text-primary hover:underline cursor-pointer"
                    >
                      {day._showStay ? 'Collapse' : 'Edit'}
                    </button>
                  </div>

                  {#if day._showStay}
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border/60">
                      <div class="space-y-1">
                        <label for={`day-hotel-${day._uid}`} class="font-semibold text-muted-foreground block">Hotel Name</label>
                        <Input id={`day-hotel-${day._uid}`} bind:value={day.accommodationName} placeholder="e.g., Rooms Hotel" />
                      </div>
                      <div class="space-y-1">
                        <label for={`day-room-${day._uid}`} class="font-semibold text-muted-foreground block">Room Type</label>
                        <Input id={`day-room-${day._uid}`} bind:value={day.roomType} placeholder="Deluxe King / Twin" />
                      </div>
                      <div class="space-y-1">
                        <label for={`day-transport-${day._uid}`} class="font-semibold text-muted-foreground block">Transfer / Car</label>
                        <Input id={`day-transport-${day._uid}`} bind:value={day.transportSummary} placeholder="Private Sedan / Van" />
                      </div>
                      <div class="sm:col-span-3 space-y-1">
                        <span class="font-semibold text-muted-foreground block">Meal Plan</span>
                        <div class="flex flex-wrap gap-1.5">
                          {#each MEAL_PLAN_OPTIONS as m}
                            <button
                              type="button"
                              onclick={() => (day.mealPlan = m.value)}
                              class="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors {day.mealPlan === m.value
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background border-border text-foreground hover:bg-muted'}"
                            >
                              {m.value || 'None'}
                            </button>
                          {/each}
                        </div>
                      </div>
                    </div>
                  {/if}
                </div>

                <!-- Activities Section -->
                <div class="space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-foreground text-xs">Day Activities</span>
                    <div class="flex flex-wrap gap-1">
                      {#each QUICK_ACTIVITIES as qa}
                        <button
                          type="button"
                          onclick={() => addActivity(dIdx, qa.category)}
                          class="px-2 py-1 rounded-md border border-border bg-background hover:bg-primary/10 hover:border-primary/40 text-[11px] font-medium text-foreground cursor-pointer transition-colors inline-flex items-center gap-1"
                        >
                          <Plus class="h-3 w-3 text-primary" />
                          <span>{qa.label}</span>
                        </button>
                      {/each}
                    </div>
                  </div>

                  {#if day.activities.length === 0}
                    <div class="p-4 rounded-lg border border-dashed border-border text-center text-[11px] text-muted-foreground">
                      Click any quick-add chip above (+ Flight, + Transfer, + Sightseeing...) to add an activity.
                    </div>
                  {:else}
                    <div class="space-y-2">
                      {#each day.activities as act, aIdx (act._uid)}
                        <div class="p-2.5 rounded-lg border border-border bg-background space-y-2">
                          <div class="flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <Input
                              aria-label="Time slot"
                              bind:value={act.timeSlot}
                              placeholder="09:00"
                              class="w-24 h-8 text-xs font-mono shrink-0"
                            />
                            <select
                              aria-label="Category"
                              bind:value={act.category}
                              class="w-32 h-8 px-2 rounded-md border border-border bg-muted/40 text-xs font-medium text-foreground shrink-0"
                            >
                              {#each ACTIVITY_CATEGORIES as cat}
                                <option value={cat.value}>{cat.label}</option>
                              {/each}
                            </select>
                            <Input
                              aria-label="Activity title"
                              bind:value={act.title}
                              placeholder="What happens at this step?"
                              class="flex-1 h-8 text-xs min-w-[160px]"
                            />
                            <div class="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                size="icon-xs"
                                variant={act._showDetails ? 'secondary' : 'ghost'}
                                onclick={() => (act._showDetails = !act._showDetails)}
                                title="Location, Ref # & Notes"
                              >
                                <SlidersHorizontal class="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                onclick={() => moveActivity(dIdx, aIdx, -1)}
                                disabled={aIdx === 0}
                                title="Move up"
                              >
                                <ArrowUp class="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                onclick={() => moveActivity(dIdx, aIdx, 1)}
                                disabled={aIdx === day.activities.length - 1}
                                title="Move down"
                              >
                                <ArrowDown class="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                onclick={() => removeActivity(dIdx, aIdx)}
                                class="text-destructive hover:text-destructive"
                                title="Remove"
                              >
                                <Trash2 class="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          {#if act._showDetails}
                            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-border/60 items-center">
                              <div class="sm:col-span-5">
                                <Input
                                  aria-label="Location"
                                  bind:value={act.location}
                                  placeholder="Meeting point / address"
                                  class="h-8 text-xs"
                                />
                              </div>
                              <div class="sm:col-span-4">
                                <Input
                                  aria-label="Reference"
                                  bind:value={act.refDetails}
                                  placeholder="Flight / Ref #"
                                  class="h-8 text-xs"
                                />
                              </div>
                              <div class="sm:col-span-3 flex items-center sm:justify-end">
                                <label for={`act-inc-${act._uid}`} class="inline-flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
                                  <input id={`act-inc-${act._uid}`} type="checkbox" bind:checked={act.isIncluded} class="rounded border-border text-primary" />
                                  <span>Included</span>
                                </label>
                              </div>
                              <div class="sm:col-span-12">
                                <Input
                                  aria-label="Notes"
                                  bind:value={act.description}
                                  placeholder="Extra notes for client..."
                                  class="h-8 text-xs"
                                />
                              </div>
                            </div>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>

                <!-- Optional Narrative Toggle -->
                <div>
                  {#if !day._showSummary && !day.summary}
                    <button
                      type="button"
                      onclick={() => (day._showSummary = true)}
                      class="text-[11px] text-primary hover:underline cursor-pointer"
                    >
                      + Add short narrative note for Day {dIdx + 1}
                    </button>
                  {:else}
                    <div class="space-y-1">
                      <label for={`day-summary-${day._uid}`} class="font-semibold text-muted-foreground block">Day Narrative (Optional)</label>
                      <textarea
                        id={`day-summary-${day._uid}`}
                        rows={2}
                        bind:value={day.summary}
                        placeholder="Short scenic summary shown above activities..."
                        class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      ></textarea>
                    </div>
                  {/if}
                </div>
              </CardContent>
            {/if}
          </Card>
        {/each}

        <div class="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onclick={() => (currentStep = 1)} class="gap-1.5 text-xs">
            <ArrowLeft class="h-3.5 w-3.5" />
            <span>Previous: Trip & Banner</span>
          </Button>
          <Button type="button" onclick={() => (currentStep = 3)} class="gap-1.5 text-xs">
            <span>Next: Pricing & Inclusions</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

    <!-- STEP 3: PRICING, INCLUSIONS & TERMS -->
    {:else}
      <Card class="bg-card">
        <CardContent class="p-5 space-y-6 text-xs">
          <!-- Pricing -->
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-foreground text-sm flex items-center gap-1.5">
                <Sparkles class="h-4 w-4 text-primary" />
                <span>Estimated Package Pricing</span>
              </span>
              <label for="itineraryShowPrices" class="inline-flex items-center gap-2 font-semibold text-foreground cursor-pointer">
                <input id="itineraryShowPrices" type="checkbox" bind:checked={showPricesInPdf} class="rounded border-border text-primary" />
                <span>Show prices in PDF & WhatsApp</span>
              </label>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div class="sm:col-span-4 space-y-1.5">
                <span class="font-semibold text-foreground block">Currency</span>
                <div class="flex flex-wrap gap-1">
                  {#each CURRENCY_OPTIONS as c}
                    <button
                      type="button"
                      onclick={() => (currency = c)}
                      class="px-2.5 py-1.5 rounded-md border text-xs font-bold cursor-pointer transition-colors {currency === c
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-foreground hover:bg-muted'}"
                    >
                      {c}
                    </button>
                  {/each}
                </div>
              </div>
              <div class="sm:col-span-4 space-y-1">
                <label for="itineraryPricePerPerson" class="font-semibold text-foreground block">Price Per Person ({currency})</label>
                <Input id="itineraryPricePerPerson" type="number" step="0.001" min="0" bind:value={pricePerPerson} placeholder="0.000" />
              </div>
              <div class="sm:col-span-4 space-y-1">
                <label for="itineraryTotalPrice" class="font-semibold text-foreground block">Total Package Price ({currency})</label>
                <Input id="itineraryTotalPrice" type="number" step="0.001" min="0" bind:value={totalEstimatedPrice} placeholder="0.000" />
              </div>
            </div>
          </div>

          <!-- Inclusions & Exclusions -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-border">
            <div class="space-y-2">
              <label for="itineraryInclusions" class="font-semibold text-foreground block">What's Included</label>
              <div class="flex flex-wrap gap-1.5">
                {#each INCLUSION_PRESETS as preset}
                  <button
                    type="button"
                    onclick={() => togglePresetLine('inclusions', preset)}
                    class="px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors {hasPresetLine('inclusions', preset)
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                      : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground'}"
                  >
                    {hasPresetLine('inclusions', preset) ? '✓ ' : '+ '}{preset}
                  </button>
                {/each}
              </div>
              <textarea
                id="itineraryInclusions"
                rows={4}
                bind:value={inclusionsText}
                placeholder="One inclusion per line..."
                class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              ></textarea>
            </div>

            <div class="space-y-2">
              <label for="itineraryExclusions" class="font-semibold text-foreground block">What's Not Included</label>
              <div class="flex flex-wrap gap-1.5">
                {#each EXCLUSION_PRESETS as preset}
                  <button
                    type="button"
                    onclick={() => togglePresetLine('exclusions', preset)}
                    class="px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors {hasPresetLine('exclusions', preset)
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                      : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground'}"
                  >
                    {hasPresetLine('exclusions', preset) ? '✕ ' : '+ '}{preset}
                  </button>
                {/each}
              </div>
              <textarea
                id="itineraryExclusions"
                rows={4}
                bind:value={exclusionsText}
                placeholder="One exclusion per line..."
                class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              ></textarea>
            </div>
          </div>

          <!-- Optional Terms & Internal Notes Accordion -->
          <div class="pt-3 border-t border-border space-y-3">
            <button
              type="button"
              onclick={() => (showTermsSection = !showTermsSection)}
              class="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <FileText class="h-3.5 w-3.5" />
              <span>{showTermsSection ? 'Hide Terms & Internal Sales Notes' : 'Customize Terms & Add Internal Notes'}</span>
            </button>

            {#if showTermsSection}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="space-y-1">
                  <label for="itineraryTerms" class="font-semibold text-foreground block">Terms & Validity (PDF Footer)</label>
                  <textarea
                    id="itineraryTerms"
                    rows={3}
                    bind:value={termsText}
                    class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  ></textarea>
                </div>
                <div class="space-y-1">
                  <label for="itineraryInternalNotes" class="font-semibold text-foreground block">Internal Sales Notes (Hidden from PDF)</label>
                  <textarea
                    id="itineraryInternalNotes"
                    rows={3}
                    bind:value={internalNotes}
                    placeholder="Supplier quote notes, margin target..."
                    class="w-full px-3 py-2 rounded-md border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  ></textarea>
                </div>
              </div>
            {/if}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onclick={() => (currentStep = 2)} class="gap-1.5 text-xs">
              <ArrowLeft class="h-3.5 w-3.5" />
              <span>Previous: Daily Schedule</span>
            </Button>
            <div class="flex items-center gap-2">
              <Button type="button" variant="outline" onclick={() => handleSave('draft')} disabled={saving} class="gap-1.5 text-xs">
                <Save class="h-3.5 w-3.5" />
                <span>{mode === 'edit' ? 'Save Changes' : 'Save Draft'}</span>
              </Button>
              <Button type="button" variant="default" onclick={() => handleSave('share')} disabled={saving} class="gap-1.5 text-xs">
                <Send class="h-3.5 w-3.5" />
                <span>Save & Share Proposal</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    {/if}
  </div>

  <!-- RIGHT: LIVE BROCHURE PREVIEW (4 cols) -->
  <div class="lg:col-span-4 lg:sticky lg:top-20 {activeMobilePane === 'builder' ? 'hidden lg:block' : ''}">
    <Card class="bg-card overflow-hidden border-primary/25 shadow-sm">
      {#if bannerImageUrl}
        <div class="relative h-36 w-full overflow-hidden">
          <img
            src={resolveItineraryImageUrl(bannerImageUrl)}
            alt="Cover Banner"
            class="w-full h-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3.5 flex flex-col justify-end text-white">
            <div class="text-[10px] uppercase tracking-wider text-white/85 font-semibold">
              Texas Travel & Tourism · {durationDays}D / {nights}N
            </div>
            <h3 class="text-sm font-bold leading-snug line-clamp-2">
              {title.trim() || 'Untitled Travel Itinerary'}
            </h3>
          </div>
        </div>
      {:else}
        <div class="bg-[#573C96] text-white p-4 space-y-2">
          <div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-white/80 font-semibold">
            <span>Texas Travel & Tourism</span>
            <span>{durationDays}D / {nights}N</span>
          </div>
          <h3 class="text-base font-bold leading-snug">
            {title.trim() || 'Untitled Travel Itinerary'}
          </h3>
        </div>
      {/if}

      <CardContent class="p-4 space-y-4 text-xs max-h-[72vh] overflow-y-auto">
        <div class="flex flex-wrap gap-1.5 text-[11px]">
          {#if combinedDestinations}
            <span class="inline-flex items-center gap-1 bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded-full">
              <MapPin class="h-3 w-3" />
              {combinedDestinations}
            </span>
          {/if}
          {#if travelType}
            <span class="bg-muted text-foreground px-2 py-0.5 rounded-full">{travelType}</span>
          {/if}
          {#if hotelCategory}
            <span class="bg-muted text-foreground px-2 py-0.5 rounded-full">{hotelCategory}</span>
          {/if}
        </div>

        <div class="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-muted/40 border border-border text-[11px]">
          <div>
            <span class="text-muted-foreground block">Prepared For</span>
            <span class="font-semibold text-foreground">{clientName.trim() || (isTemplate ? 'Reusable Template' : 'Prospect')}</span>
          </div>
          <div>
            <span class="text-muted-foreground block">Travelers</span>
            <span class="font-semibold text-foreground">
              {adultsCount} Adult{adultsCount === 1 ? '' : 's'}{childrenCount > 0 ? `, ${childrenCount} Child` : ''}
            </span>
          </div>
          {#if startDate}
            <div class="col-span-2">
              <span class="text-muted-foreground block">Dates</span>
              <span class="font-mono text-foreground">{startDate}{endDate ? ` → ${endDate}` : ''}</span>
            </div>
          {/if}
        </div>

        {#if showPricesInPdf && (totalEstimatedPrice || pricePerPerson)}
          <div class="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                {totalEstimatedPrice ? 'Total Package Estimate' : 'Price Per Person'}
              </span>
              {#if pricePerPerson && totalEstimatedPrice}
                <span class="text-[11px] text-muted-foreground">
                  {currency} {Number(pricePerPerson).toFixed(3)} / person
                </span>
              {/if}
            </div>
            <span class="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-300">
              {currency} {Number(totalEstimatedPrice || pricePerPerson).toFixed(3)}
            </span>
          </div>
        {/if}

        <div class="space-y-3">
          <div class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Day Breakdown</div>
          {#each days as d, i (d._uid)}
            <div class="border-l-2 border-primary pl-3 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-foreground">Day {i + 1}: {d.title || `Day ${i + 1}`}</span>
                {#if d.city}
                  <span class="text-[10px] text-primary font-semibold">{d.city}</span>
                {/if}
              </div>
              {#if d.imageUrl}
                <img
                  src={resolveItineraryImageUrl(d.imageUrl)}
                  alt={`Day ${i + 1}`}
                  class="w-full h-24 object-cover rounded-md border border-border"
                />
              {/if}
              {#if d.accommodationName || d.mealPlan}
                <div class="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                  {#if d.accommodationName}
                    <span class="inline-flex items-center gap-1"><Hotel class="h-3 w-3" /> {d.accommodationName}</span>
                  {/if}
                  {#if d.mealPlan}
                    <span class="inline-flex items-center gap-1"><Utensils class="h-3 w-3" /> {d.mealPlan}</span>
                  {/if}
                </div>
              {/if}
              {#if d.activities.some((a) => a.title.trim())}
                <ul class="space-y-1 pt-0.5 text-[11px] text-foreground/90">
                  {#each d.activities.filter((a) => a.title.trim()) as a}
                    <li class="flex items-start gap-1.5">
                      <span class="text-primary font-mono shrink-0">{a.timeSlot || '•'}</span>
                      <span>
                        {a.title}
                        {#if !a.isIncluded}
                          <span class="text-[10px] text-amber-600 dark:text-amber-400">(Optional)</span>
                        {/if}
                      </span>
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          {/each}
        </div>
      </CardContent>
    </Card>
  </div>
</div>
