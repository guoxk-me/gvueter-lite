// AI modified: shared editing container lifecycle for FormDialog and FormDrawer.
import { computed, onBeforeUnmount, readonly, shallowRef, watch, type Ref } from 'vue';
import { useTabModal } from '@/composables/use-tab-lifecycle';
import { copySnapshot } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import type {
  EditorContext,
  FieldPath,
  FormField,
  FormHandle,
  GuardOutcome,
  SubmitOutcome,
  SubmitValues,
} from './types';

export interface DiscardConfirmation {
  ask: () => Promise<boolean>;
}

export interface FormContainerOptions<
  T extends object,
  F extends readonly FormField<T>[],
  C extends EditorContext,
  R,
> {
  open: () => boolean;
  context: () => C;
  load: (context: C) => T | Promise<T>;
  submit: (values: SubmitValues<T, F>, context: C) => R | Promise<R>;
  confirmation: Readonly<Ref<DiscardConfirmation | null>>;
  onUpdateOpen: (open: boolean) => void;
  onSaved: (event: { context: C; saved: R }) => void;
}

export function useFormContainer<
  T extends object,
  F extends readonly FormField<T>[],
  C extends EditorContext,
  R,
>(options: FormContainerOptions<T, F, C, R>) {
  const { t } = useAppI18n();
  const isOpen = shallowRef(false);
  useTabModal(isOpen);
  const isLoading = shallowRef(false);
  const initialValues = shallowRef<T>();
  const openedContext = shallowRef<C>();
  const loadError = shallowRef('');
  const epoch = shallowRef(0);
  const sessionKey = shallowRef(0);
  const formRef = shallowRef<FormHandle<R> | null>(null);
  const isReady = computed(
    () => isOpen.value && !isLoading.value && initialValues.value !== undefined,
  );
  const isSubmitting = computed(() => formRef.value?.isSubmitting ?? false);
  const isDirty = computed(() => formRef.value?.isDirty ?? false);
  let alive = true;
  let opener: HTMLElement | null = null;

  async function initialize() {
    const current = ++epoch.value;
    sessionKey.value++;
    isLoading.value = true;
    loadError.value = '';
    initialValues.value = undefined;
    try {
      const loaded = await options.load(copySnapshot(openedContext.value as C));
      if (!alive || current !== epoch.value || !isOpen.value) return;
      initialValues.value = copySnapshot(loaded);
    } catch (error) {
      if (alive && current === epoch.value) {
        loadError.value = error instanceof Error ? error.message : t('form.loadFailed');
      }
    } finally {
      if (alive && current === epoch.value) isLoading.value = false;
    }
  }

  function closeSaved() {
    isOpen.value = false;
    epoch.value++;
    options.onUpdateOpen(false);
  }

  async function requestClose(): Promise<GuardOutcome> {
    if (!alive || isSubmitting.value) return { status: 'blocked' };
    if (!isOpen.value) return { status: 'completed' };
    const current = epoch.value;
    if (isDirty.value && !(await options.confirmation.value?.ask())) {
      return { status: 'cancelled' };
    }
    if (!alive || current !== epoch.value || isSubmitting.value) return { status: 'blocked' };
    closeSaved();
    return { status: 'completed' };
  }

  async function save(values: SubmitValues<T, F>): Promise<R> {
    return options.submit(values, copySnapshot(openedContext.value as C));
  }

  function saved(record: R) {
    const context = copySnapshot(openedContext.value as C);
    closeSaved();
    // AI modified: successful teardown cannot be prevented by a failing resource notification.
    options.onSaved({ context, saved: record });
  }

  function afterClose(event: Event) {
    if (isOpen.value) return;
    initialValues.value = undefined;
    formRef.value = null;
    event.preventDefault();
    // AI modified: return keyboard focus without scrolling the table to a pinned edit button.
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  watch(
    options.open,
    async (open) => {
      if (open && !isOpen.value) {
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openedContext.value = copySnapshot(options.context());
        isOpen.value = true;
        await initialize();
      } else if (!open && isOpen.value) {
        const closed = await requestClose();
        if (closed.status !== 'completed' && alive) options.onUpdateOpen(true);
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    alive = false;
    epoch.value++;
  });

  const submit = (): Promise<SubmitOutcome<R>> =>
    isReady.value && formRef.value
      ? formRef.value.submit()
      : Promise.resolve({ status: 'not-executed' });
  const validate = () =>
    isReady.value && formRef.value ? formRef.value.validate() : Promise.resolve(false);
  const reset = (): Promise<GuardOutcome> =>
    isReady.value && formRef.value ? formRef.value.reset() : Promise.resolve({ status: 'blocked' });
  const focusField = (name: FieldPath<T>) =>
    isReady.value ? (formRef.value?.focusField(name) ?? false) : false;

  return {
    isOpen,
    isLoading: readonly(isLoading),
    initialValues,
    loadError: readonly(loadError),
    sessionKey: readonly(sessionKey),
    formRef,
    isReady,
    isSubmitting,
    isDirty,
    initialize,
    requestClose,
    save,
    saved,
    afterClose,
    submit,
    validate,
    reset,
    focusField,
  };
}
