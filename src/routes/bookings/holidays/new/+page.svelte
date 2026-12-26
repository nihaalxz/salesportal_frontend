<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import { countries } from '$lib/utils/countries';
  import { getItineraryById } from '$lib/features/itineraries/api/itinerary-api';
  import PassportScanButton from '$lib/components/PassportScanButton.svelte';
  import HeadSelect from '$lib/components/HeadSelect.svelte';
  import MultiCountrySelect from '$lib/components/MultiCountrySelect.svelte';
  import CustomerAccountWidget from '$lib/features/customer-accounts/components/CustomerAccountWidget.svelte';
  import { customerAccountStore } from '$lib/features/customer-accounts/stores/customer-account-store.svelte';
  import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
  import { createHolidayPackage, type HeadLookup } from '$lib/features/holidays/api/holidays-api';
  import { lookupHeads as lookupHeadsApi } from '$lib/features/heads/api/heads-api';
  import { getBanks, getSuppliers, type BankResponse } from '$lib/features/receipts/api/receipts-api';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import * as Alert from '$lib/components/ui/alert';
  import { 
    ChevronLeft, 
    Save, 
    Loader2, 
    AlertCircle, 
    UserCheck,
    Plus,
    Trash2,
    Map,
    Calendar,
    DollarSign
  } from 'lucide-svelte';
  import { onMount } from 'svelte';

  // Form State
  let clientType = $state('customer');
  let headId = $state<number | null>(null);

  interface PassengerInput {
    prefix: string;
    passengerName: string;
  }

  // Dynamic passengers state
  let passengers = $state<PassengerInput[]>([
    { prefix: 'Mr.', passengerName: '' }
  ]);

  function addPassenger() {
    passengers = [...passengers, { prefix: 'Mr.', passengerName: '' }];
  }

  function removePassenger(index: number) {
    if (passengers.length > 1) {
      passengers = passengers.filter((_, i) => i !== index);
    }
  }

  let agent = $state('');
  let agentId = $state<number | null>(null);
  let supplierId = $state<number | null>(null);
  let isInhouse = $state(true);
  let selectedCountries = $state<string[]>([]);
  let days = $state(1);
  let expectedSupplierCost = $state(0);
  let amount = $state<number | ''>('');
  let paymentMethod = $state('credit');
  let realBanks = $state<BankResponse[]>([]);
  let bankId = $state<number | null>(null);

  // Interactive UI state (Dropdown list)
  let headsList = $state<HeadLookup[]>([]);
  let agentsList = $state<any[]>([]);
  let loadingHeads = $state(false);
  let loadingAgents = $state(false);
  let suppliers = $state<{ id: number; name: string }[]>([]);

  let submitting = $state(false);
  let successMsg = $state('');
  let errorMsg = $state('');
  let validationErrors = $state<Record<string, string[]>>({});

  const prefixes = ['Mr.', 'Mrs.', 'Ms.', 'Master', 'Miss', 'Dr.', 'Prof.'];

  onMount(async () => {
    loadingHeads = true;
    try {
      headsList = await lookupHeadsApi('', 1000, 'customer');
    } catch (err) {
      console.error('Failed to load active customer heads:', err);
    } finally {
      loadingHeads = false;
    }

    loadingAgents = true;
    try {
      agentsList = await lookupHeadsApi('', 1000, 'agent');
    } catch (err) {
      console.error('Failed to load active agents:', err);
    } finally {
      loadingAgents = false;
    }

    getBanks().then(res => {
      realBanks = res;
    }).catch(err => {
      console.error('Failed to load banks:', err);
    });

    getSuppliers().then(res => {
      const filtered = res.filter(s => s.categories && s.categories.some(c => c.toLowerCase().includes('holiday')));
      suppliers = (filtered.length > 0 ? filtered : res).map(s => ({ id: s.id, name: s.name }));
    }).catch(err => {
      console.error('Failed to load suppliers:', err);
    });

    const rawItineraryId = page.url.searchParams.get('itineraryId');
    if (rawItineraryId && Number(rawItineraryId) > 0) {
      getItineraryById(Number(rawItineraryId))
        .then((itn) => {
          if (itn.clientType === 'agent' && itn.agentId) {
            clientType = 'agent';
            agentId = itn.agentId;
          } else {
            clientType = 'customer';
            if (itn.headId) headId = itn.headId;
          }
          if (itn.durationDays > 0) days = itn.durationDays;
          if (itn.totalEstimatedPrice != null && itn.totalEstimatedPrice > 0) {
            amount = Number(itn.totalEstimatedPrice);
          }
          if (itn.clientName && !passengers[0]?.passengerName) {
            passengers = [{ prefix: 'Mr.', passengerName: itn.clientName }, ...passengers.slice(1)];
          }
          if (itn.destinations) {
            const matched = itn.destinations
              .split(',')
              .map((s) => s.trim())
              .map((tok) => countries.find((c) => c.name.toLowerCase() === tok.toLowerCase())?.name)
              .filter((name): name is string => Boolean(name));
            if (matched.length > 0) {
              selectedCountries = Array.from(new Set(matched));
            }
          }
        })
        .catch((err) => {
          console.error('Failed to prefill holiday booking from itinerary:', err);
        });
    }
  });

  // Generate unique idempotency key for this form session
  function getFreshIdempotencyKey() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'idemp-' + Math.random().toString(36).substring(2) + '-' + Date.now();
  }

  // Reactive Profit calculation
  let computedProfit = $derived(isInhouse ? 0 : Math.max(0, (Number(amount) || 0) - expectedSupplierCost));

  function selectHead(head: HeadLookup) {
    headId = head.id ?? null;
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    submitting = true;
    errorMsg = '';
    successMsg = '';
    validationErrors = {};

    const errors: Record<string, string[]> = {};
    if (passengers.length === 0) {
      errors.passengers = ['At least one applicant is required.'];
    } else {
      passengers.forEach((p, i) => {
        if (!p.passengerName.trim()) {
          errors[`passengers_${i}_name`] = [`Applicant ${i + 1} name is required.`];
        }
      });
    }
    if (selectedCountries.length === 0) {
      errors.country = ['At least one destination country is required.'];
    }
    if (days <= 0) errors.days = ['Package duration must be at least 1 day.'];
    if (amount === '' || Number(amount) <= 0) errors.amount = ['Payable amount must be greater than zero.'];
    if (expectedSupplierCost < 0) errors.expectedSupplierCost = ['Expected supplier cost cannot be negative.'];

    if (!isInhouse && !supplierId) {
      errors.supplierId = ['Supplier selection is required when package is not in-house.'];
    }

    if (clientType === 'customer' && !headId) {
      errors.headId = ['Customer account head is required.'];
    }
    if (clientType === 'agent') {
      if (!agentId) {
        errors.agentId = ['Agent selection is required.'];
      }
    }

    if (Object.keys(errors).length > 0) {
      validationErrors = errors;
      submitting = false;
      return;
    }

    const numPassengers = passengers.length || 1;
    const perPassengerAmount = (Number(amount) || 0) / numPassengers;
    const perPassengerCost = (isInhouse ? 0 : expectedSupplierCost) / numPassengers;

    const request: any = {
      clientType,
      headId: clientType === 'customer' ? headId : null,
      agent: clientType === 'agent' ? agent : null,
      agentId: clientType === 'agent' ? agentId : null,
      prefix: passengers[0]?.prefix || 'Mr.',
      passengerName: passengers.map(p => p.passengerName.trim()).filter(Boolean).join(', '),
      passengers: passengers.map(p => ({
        prefix: p.prefix,
        passengerName: p.passengerName.trim(),
        amount: perPassengerAmount,
        expectedSupplierCost: perPassengerCost,
        isInhouse,
        supplierId: isInhouse ? null : supplierId
      })),
      isInhouse,
      supplierId: isInhouse ? null : (supplierId || null),
      country: selectedCountries.join(', '),
      days,
      expectedSupplierCost: isInhouse ? 0 : expectedSupplierCost,
      amount: Number(amount) || 0,
      paymentMethod,
      paymentProof: null,
      bankId: paymentMethod === 'online' ? bankId : null,
      bankName: paymentMethod === 'online' ? (realBanks.find(b => b.id === bankId)?.bankName ?? '') : null
    };

    try {
      const response = await createHolidayPackage(request, getFreshIdempotencyKey());
      if (headId) customerAccountStore.invalidate(headId);
      successMsg = `Holiday Package Booking ${response.documentNumber} successfully created! Ready for next entry.`;

      // Reset holiday fields while preserving customer head selection
      passengers = [{ prefix: 'Mr.', passengerName: '' }];
      selectedCountries = [];
      days = 1;
      expectedSupplierCost = 0;
      amount = '';
      isInhouse = true;
      supplierId = null;
      paymentMethod = 'credit';
      bankId = null;
      validationErrors = {};
      errorMsg = '';
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      if (err.status === 422 || err.status === 400) {
        if (err.errors) {
          validationErrors = err.errors;
        } else {
          errorMsg = err.detail || err.message || 'Validation failed. Please correct the fields.';
        }
      } else {
        errorMsg = err.detail || err.message || 'An unexpected connection failure occurred.';
      }
    } finally {
      submitting = false;
    }
  }
</script>

<PageHeader title="New Holiday Package" description="Create a custom holiday booking package.">
  <Button onclick={() => goto('/bookings/holidays')} variant="outline" size="sm" class="gap-1.5">
    <ChevronLeft class="h-4 w-4" />
    <span>Back to List</span>
  </Button>
</PageHeader>

<form onsubmit={handleSubmit} class="w-full space-y-6">
  {#if errorMsg}
    <Alert.Root variant="destructive">
      <AlertCircle class="h-5 w-5" />
      <Alert.Title>Submission Error</Alert.Title>
      <Alert.Description class="mt-2 text-sm">{errorMsg}</Alert.Description>
    </Alert.Root>
  {/if}

  {#if successMsg}
    <Alert.Root class="border-success/30 bg-success/10 text-success dark:border-success/20 dark:bg-success/5 dark:text-success-foreground">
      <UserCheck class="h-5 w-5 text-success" />
      <Alert.Title>Success</Alert.Title>
      <Alert.Description class="mt-2 text-sm">{successMsg}</Alert.Description>
    </Alert.Root>
  {/if}

  <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
    <!-- Main Fields -->
    <div class="md:col-span-2 space-y-6">
      
      <!-- Client Segment Card -->
      <Card class="bg-card !overflow-visible relative z-30">
        <CardHeader class="pb-3">
          <CardTitle class="text-base">Client Segment</CardTitle>
          <CardDescription>Select passenger billing type.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="flex gap-4">
            <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="radio" value="customer" bind:group={clientType} class="text-primary accent-primary" />
              <span>Customer</span>
            </label>
            <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="radio" value="agent" bind:group={clientType} class="text-primary accent-primary" />
              <span>Agent</span>
            </label>
          </div>

          <!-- Customer Head Selection Dropdown -->
          {#if clientType === 'customer'}
            <div class="space-y-1.5">
              <label for="customerHeadSelect" class="text-xs font-semibold text-muted-foreground">Select Customer Head *</label>
              <HeadSelect
                id="customerHeadSelect"
                value={headId ?? 0}
                heads={headsList}
                clientType="customer"
                loading={loadingHeads}
                required
                onchange={(val, selectedHead) => {
                  headId = val || null;
                  if (selectedHead) {
                    selectHead(selectedHead);
                  }
                }}
              />
              {#if validationErrors.headId}
                <p class="text-xs text-destructive">{validationErrors.headId[0]}</p>
              {/if}
            </div>

          {:else}
            <!-- Agent Select -->
            <div class="space-y-1.5">
              <label for="agentHeadSelect" class="text-xs font-semibold text-muted-foreground">Select Agent *</label>
              <HeadSelect
                id="agentHeadSelect"
                value={agentId ?? 0}
                heads={agentsList}
                clientType="agent"
                loading={loadingAgents}
                required
                onchange={(val, selectedAgent) => {
                  agentId = val || null;
                  if (selectedAgent) {
                    agent = `${selectedAgent.firstName || ''} ${selectedAgent.lastName || ''}`.trim();
                  } else {
                    agent = '';
                  }
                }}
              />
              {#if validationErrors.agentId}
                <p class="text-xs text-destructive">{validationErrors.agentId[0]}</p>
              {/if}
            </div>
          {/if}
        </CardContent>
      </Card>

      <!-- Vacation Details Card -->
      <Card class="bg-card !overflow-visible relative z-20">
        <CardHeader class="pb-3">
          <CardTitle class="text-base">Itinerary & Package Info</CardTitle>
          <CardDescription>Specify the travel destinations and length of stay.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="space-y-4">
            <div class="space-y-1.5">
              <label for="countrySelect" class="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                <Map class="h-3.5 w-3.5 text-muted-foreground" />
                <span>Destination Countries *</span>
              </label>
              <MultiCountrySelect 
                id="countrySelect"
                bind:values={selectedCountries} 
                placeholder="Search and select one or more destination countries..."
                required 
              />
              {#if validationErrors.country || validationErrors.countries}
                <p class="text-xs text-destructive">{validationErrors.country?.[0] || validationErrors.countries?.[0]}</p>
              {/if}
            </div>

            <div class="space-y-1.5">
              <label for="daysInput" class="text-xs font-semibold text-muted-foreground">Package Duration (Days) *</label>
              <Input 
                id="daysInput"
                type="number" 
                min="1" 
                bind:value={days} 
                required 
              />
              {#if validationErrors.days}
                <p class="text-xs text-destructive">{validationErrors.days[0]}</p>
              {/if}
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Applicants List Card -->
      <Card class="bg-card">
        <CardHeader class="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle class="text-base">Applicants List ({passengers.length})</CardTitle>
            <CardDescription>Enter prefix and name for each applicant traveling on this package.</CardDescription>
          </div>
          <Button onclick={addPassenger} type="button" variant="outline" size="sm" class="gap-1.5 shadow-sm border-primary/30 text-primary hover:bg-primary/10">
            <Plus class="h-3.5 w-3.5" />
            <span>Add Applicant</span>
          </Button>
        </CardHeader>
        <CardContent class="space-y-4 divide-y divide-border">
          {#each passengers as passenger, index}
            <div class="pt-4 first:pt-0 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-primary">Applicant #{index + 1}</span>
                <div class="flex items-center gap-2">
                  <PassportScanButton
                    compact
                    label="Scan Passport"
                    onExtract={(ocr) => {
                      if (ocr.prefix) passenger.prefix = ocr.prefix;
                      if (ocr.fullName) passenger.passengerName = ocr.fullName;
                    }}
                  />
                  {#if passengers.length > 1}
                    <Button onclick={() => removePassenger(index)} type="button" variant="ghost" size="sm" class="h-7 px-2 text-destructive hover:bg-destructive/10 gap-1 text-xs">
                      <Trash2 class="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </Button>
                  {/if}
                </div>
              </div>

              <div class="grid grid-cols-12 gap-3">
                <div class="col-span-3 sm:col-span-3 space-y-1.5">
                  <label for="prefix_{index}" class="text-[10px] font-semibold text-muted-foreground uppercase">Prefix</label>
                  <select 
                    id="prefix_{index}"
                    class="w-full text-xs bg-background border border-border rounded px-2 py-1.5 text-foreground focus:outline-none"
                    bind:value={passenger.prefix}
                  >
                    {#each prefixes as pref}
                      <option value={pref}>{pref}</option>
                    {/each}
                  </select>
                </div>

                <div class="col-span-9 sm:col-span-9 space-y-1.5">
                  <label for="name_{index}" class="text-[10px] font-semibold text-muted-foreground uppercase">Applicant Name *</label>
                  <Input 
                    id="name_{index}"
                    placeholder="Full name as in passport" 
                    bind:value={passenger.passengerName}
                    required
                  />
                  {#if validationErrors[`passengers_${index}_name`] || validationErrors[`passengers[${index}].passengerName`] || validationErrors[`passengers[${index}].PassengerName`]}
                    <p class="text-xs text-destructive">{validationErrors[`passengers_${index}_name`]?.[0] || validationErrors[`passengers[${index}].passengerName`]?.[0] || validationErrors[`passengers[${index}].PassengerName`]?.[0]}</p>
                  {/if}
                </div>
              </div>
            </div>
          {/each}
          {#if validationErrors.passengerName || validationErrors.passengers}
            <p class="text-xs text-destructive pt-2">{validationErrors.passengerName?.[0] || validationErrors.passengers?.[0]}</p>
          {/if}
        </CardContent>
      </Card>
    </div>

    <!-- Right Financial Column -->
    <div class="space-y-6">
      <!-- Pricing Card -->
      <Card class="bg-card">
        <CardHeader class="pb-3">
          <CardTitle class="text-base">Costing & Profit</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">

          <div class="space-y-1.5">
            <label for="amountInput" class="text-xs font-semibold text-muted-foreground">Selling Price (BHD) *</label>
            <div class="relative">
              <span class="absolute left-3 top-2.5 text-xs text-muted-foreground">BHD</span>
              <Input
                id="amountInput"
                type="number"
                step="0.001"
                min="0"
                placeholder="0.000"
                class="pl-11"
                value={amount}
                oninput={(e) => amount = e.currentTarget.value === '' ? '' : Number(e.currentTarget.value)}
                required
              />
            </div>
            {#if validationErrors.amount}
              <p class="text-xs text-destructive">{validationErrors.amount[0]}</p>
            {/if}
          </div>

          {#if !isInhouse}
            <div class="space-y-3.5 border-t border-border pt-4">
              <!-- Supplier Select -->
              <div class="space-y-1.5">
                <label for="supplierSelect" class="text-xs font-semibold text-muted-foreground">Supplier / Tour Operator *</label>
                <select 
                  id="supplierSelect"
                  class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none cursor-pointer"
                  value={supplierId === null ? '' : supplierId}
                  onchange={(e) => supplierId = Number(e.currentTarget.value) || null}
                  required
                >
                  <option value="">Select Supplier</option>
                  {#each suppliers as sup}
                    <option value={sup.id}>{sup.name}</option>
                  {/each}
                </select>
                {#if validationErrors.supplierId}
                  <p class="text-xs text-destructive">{validationErrors.supplierId[0]}</p>
                {/if}
              </div>

              <!-- Supplier Cost -->
              <div class="space-y-1.5">
                <label for="supplierCostInput" class="text-xs font-semibold text-muted-foreground">Expected Supplier Cost (BHD) *</label>
                <div class="relative">
                  <span class="absolute left-3 top-2.5 text-xs text-muted-foreground">BHD</span>
                  <Input
                    id="supplierCostInput"
                    type="number"
                    step="0.001"
                    min="0"
                    class="pl-11"
                    value={expectedSupplierCost}
                    oninput={(e) => expectedSupplierCost = Number(e.currentTarget.value) || 0}
                    required
                  />
                </div>
                {#if validationErrors.expectedSupplierCost}
                  <p class="text-xs text-destructive">{validationErrors.expectedSupplierCost[0]}</p>
                {/if}
              </div>

              <div class="flex items-center justify-between text-xs text-green-600 font-medium">
                <span>Calculated Profit:</span>
                <span class="font-bold font-mono">BHD {computedProfit.toFixed(3)}</span>
              </div>
            </div>
          {/if}
        </CardContent>
      </Card>

      <!-- Settlement Panel -->
      <Card class="bg-card">
        <CardHeader class="pb-3">
          <CardTitle class="text-base">Payment & Settlement</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">
          <div>
            <CustomerAccountWidget headId={clientType === 'customer' ? headId : agentId} headType={clientType === 'agent' ? 'Agent' : 'Customer'} />
          </div>

          <!-- Form submit button -->
          <Button 
            id="submitHolidayBookingBtn"
            type="submit" 
            class="w-full mt-4 gap-1.5" 
            disabled={submitting || (clientType === 'customer' && !headId)}
          >
            {#if submitting}
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>Submitting...</span>
            {:else}
              <Save class="h-4 w-4" />
              <span>Save Booking</span>
            {/if}
          </Button>
        </CardContent>
      </Card>
    </div>
  </div>
</form>
