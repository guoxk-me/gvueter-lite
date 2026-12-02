<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Printer, ListChecks } from '@lucide/vue';
import { Descriptions, DescriptionItem } from '@/components/descriptions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAppI18n } from '@/locales';
const { t, locale } = useAppI18n();
const router = useRouter();
const orderNumber = 'PO-2026-0418';
const showHistory = ref(false);
const lines = [
  { name: 'keyboard', count: 4, price: 320 },
  { name: 'display', count: 2, price: 1260 },
] as const;
const total = lines.reduce((sum, row) => sum + row.count * row.price, 0);
const currency = (amount: number) =>
  new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'CNY' }).format(amount);
function back() {
  if (router.options.history.state.back) router.back();
  else void router.push('/');
}
function printOrder() {
  window.print();
}
</script>
<template>
  <article
    class="purchase-order mx-auto w-full max-w-5xl space-y-6 rounded-xl border bg-card p-5 md:p-8"
  >
    <header class="space-y-3">
      <Button variant="ghost" size="sm" class="print:hidden" @click="back"
        ><ArrowLeft />{{ t('detail.back') }}</Button
      >
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="font-mono text-xs text-muted-foreground">{{ orderNumber }}</p>
          <h1 class="text-2xl font-semibold">{{ t('detail.order') }}</h1>
        </div>
        <div class="flex flex-wrap gap-2 print:hidden">
          <Button
            variant="outline"
            :aria-expanded="showHistory"
            aria-controls="order-history"
            @click="showHistory = !showHistory"
            ><ListChecks />{{ t('detail.history') }}</Button
          ><Button @click="printOrder"><Printer />{{ t('detail.print') }}</Button>
        </div>
      </div>
    </header>
    <Descriptions :columns="3" bordered>
      <DescriptionItem :label="t('detail.number')" :value="orderNumber" copyable />
      <DescriptionItem :label="t('detail.status')"
        ><Badge variant="secondary">{{ t('detail.approved') }}</Badge></DescriptionItem
      >
      <DescriptionItem :label="t('detail.total')" :value="currency(total)" />
      <DescriptionItem :label="t('detail.requester')" value="Alex Chen" />
      <DescriptionItem :label="t('detail.date')" value="2026-04-18" />
      <DescriptionItem :label="t('detail.notes')" />
    </Descriptions>
    <section>
      <h2 class="mb-3 font-semibold">{{ t('detail.items') }}</h2>
      <Table
        ><TableHeader
          ><TableRow
            ><TableHead v-for="key in ['product', 'quantity', 'unit', 'subtotal']" :key="key">{{
              t('detail.' + key)
            }}</TableHead></TableRow
          ></TableHeader
        ><TableBody
          ><TableRow v-for="row in lines" :key="row.name"
            ><TableCell>{{ t('detail.' + row.name) }}</TableCell
            ><TableCell>{{ row.count }}</TableCell
            ><TableCell>{{ currency(row.price) }}</TableCell
            ><TableCell>{{ currency(row.count * row.price) }}</TableCell></TableRow
          ></TableBody
        ></Table
      >
    </section>
    <section id="order-history" :class="!showHistory && 'hidden print:block'">
      <h2 class="font-semibold">{{ t('detail.history') }}</h2>
      <ol class="mt-3 space-y-3 border-l pl-4 text-sm">
        <li v-for="entry in ['created', 'approved']" :key="entry">
          <time class="mr-3 text-muted-foreground"
            >2026-04-18 {{ entry === 'created' ? '09:12' : '10:25' }}</time
          >{{ t('detail.' + entry) }}
        </li>
      </ol>
    </section>
  </article>
</template>

<style>
@media print {
  /* AI modified: print the whole order in document flow, retaining any configured site watermark. */
  body:has(.purchase-order)
    :not(:has(.purchase-order), .purchase-order, .purchase-order *, [data-slot='app-watermark']),
  [inert] .purchase-order,
  .purchase-order button {
    display: none !important;
  }
  body :has(.purchase-order) {
    display: block;
    height: auto;
    overflow: visible;
    padding: 0;
    box-shadow: none;
  }
  .purchase-order {
    max-width: none;
    padding: 0;
    border: 0;
  }
}
</style>
