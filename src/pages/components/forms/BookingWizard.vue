<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { z } from 'zod';
import { SchemaForm, type DateTimeRangeValue, type FormField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { useUnsavedGuard } from '@/composables/use-tab-lifecycle';
import { useAppI18n } from '@/locales';

interface Booking {
  subject: string;
  room: string[];
  period: DateTimeRangeValue;
}
const { t } = useAppI18n();
const initial: Booking = { subject: '', room: [], period: { start: null, end: null } };
const step = shallowRef(0);
const heading = useTemplateRef<HTMLElement>('heading');
watch(step, async () => {
  // AI modified: keyboard navigation starts at the new step before its controls.
  await nextTick();
  heading.value?.focus();
});
const hasCompletedStep = shallowRef(false);
const review = shallowRef<Booking>();
const steps = ['request', 'schedule', 'review'] as const;
const locations = computed(() => [
  {
    value: 'east',
    label: t('pages.forms.booking.east'),
    children: [
      { value: 'meeting', label: t('pages.forms.booking.meeting') },
      { value: 'training', label: t('pages.forms.booking.training') },
    ],
  },
  {
    value: 'west',
    label: t('pages.forms.booking.west'),
    children: [{ value: 'meeting', label: t('pages.forms.booking.meeting') }],
  },
]);
const fields = computed(() => {
  const subject = {
    name: 'subject',
    label: t('pages.forms.booking.subject'),
    control: 'input',
    rule: z.string().trim().min(1, t('pages.forms.booking.required')),
  } as const;
  const schedule = [
    {
      name: 'room',
      label: t('pages.forms.booking.room'),
      control: 'cascader',
      props: { nodes: locations.value },
      rule: z.array(z.string()).min(2, t('pages.forms.booking.required')),
    },
    {
      name: 'period',
      label: t('pages.forms.booking.period'),
      control: 'datetime-range',
      rule: z
        .object({ start: z.string().nullable(), end: z.string().nullable() })
        .refine((period) => !!period.start && !!period.end, t('pages.forms.booking.required')),
    },
  ] as const;
  return (
    step.value === 0 ? [subject] : step.value === 1 ? schedule : []
  ) satisfies readonly FormField<Booking>[];
});
const roomLabel = computed(() => {
  const [site, room] = review.value?.room ?? [];
  const location = locations.value.find((entry) => entry.value === site);
  return [location?.label, location?.children.find((entry) => entry.value === room)?.label]
    .filter(Boolean)
    .join(' / ');
});
// AI modified: one SchemaForm keeps every step's draft, while its current field list limits validation.
useUnsavedGuard(computed(() => hasCompletedStep.value && step.value < 3));
function advance(booking: Booking) {
  hasCompletedStep.value = true;
  if (step.value === 1) review.value = booking;
  if (step.value < steps.length) step.value++;
}
</script>
<template>
  <section class="space-y-4 rounded-xl border bg-card p-5" data-slot="booking-wizard">
    <h2 ref="heading" tabindex="-1" class="font-semibold">
      {{ t('pages.forms.booking.title') }}
      <span v-if="steps[step]" class="sr-only">
        · {{ t('pages.forms.booking.' + steps[step]) }}</span
      >
    </h2>
    <ol class="flex flex-wrap gap-4 text-sm">
      <li
        v-for="(name, index) in steps"
        :key="name"
        :aria-current="step === index ? 'step' : undefined"
        :class="index === step ? 'font-semibold text-foreground' : 'text-muted-foreground'"
      >
        {{ index + 1 }}. {{ t('pages.forms.booking.' + name) }}
      </li>
    </ol>
    <p v-if="step === 3" role="status">
      {{ t('pages.forms.booking.submitted', { subject: review?.subject }) }}
    </p>
    <SchemaForm
      v-else
      protect-navigation
      :initial-values="initial"
      :fields="fields"
      :submit="advance"
    >
      <template #actions="{ isSubmitting }">
        <dl v-if="step === 2 && review" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt>{{ t('pages.forms.booking.subject') }}</dt>
          <dd>{{ review.subject }}</dd>
          <dt>{{ t('pages.forms.booking.room') }}</dt>
          <dd>{{ roomLabel }}</dd>
          <dt>{{ t('pages.forms.booking.period') }}</dt>
          <dd>{{ review.period.start }} — {{ review.period.end }}</dd>
        </dl>
        <div class="flex justify-end gap-2">
          <Button
            v-if="step > 0"
            type="button"
            variant="outline"
            :disabled="isSubmitting"
            @click="step--"
            >{{ t('pages.forms.booking.back') }}</Button
          >
          <Button type="submit" :disabled="isSubmitting">{{
            t(step === 2 ? 'pages.forms.booking.confirm' : 'pages.forms.booking.next')
          }}</Button>
        </div>
      </template>
    </SchemaForm>
    <Button
      v-if="step === 3"
      type="button"
      variant="outline"
      @click="
        step = 0;
        review = undefined;
        hasCompletedStep = false;
      "
      >{{ t('pages.forms.booking.restart') }}</Button
    >
  </section>
</template>
