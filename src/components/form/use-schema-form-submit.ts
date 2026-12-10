import { nextTick, shallowRef, type Ref } from 'vue';
import { ApiError } from '@/http/api-error';
import { useAppI18n } from '@/locales';
import type { SubmitOutcome } from './types';
interface FormSubmission<R> {
  isAlive: () => boolean;
  isActive: () => boolean;
  isBlocked: () => boolean;
  revision: () => number;
  validate: () => Promise<boolean>;
  focusInvalid: () => Promise<boolean>;
  save: () => Promise<SubmitOutcome<R>>;
  accept: (saved: R) => void;
  applyServerErrors: (errors: Record<string, string>) => {
    unlocated: string[];
    hasFieldErrors: boolean;
    focus?: () => void;
  };
}
export function useSchemaFormSubmit<R>(isSubmitting: Ref<boolean>, actions: FormSubmission<R>) {
  const { t } = useAppI18n();
  const message = shallowRef('');

  // AI modified: a verified unknown write must not allow the same editor to replay its submission.
  const hasUnknownOutcome = shallowRef(false);
  async function submit(): Promise<SubmitOutcome<R>> {
    if (
      !actions.isAlive() ||
      !actions.isActive() ||
      actions.isBlocked() ||
      hasUnknownOutcome.value ||
      isSubmitting.value
    )
      return { status: 'not-executed' };
    isSubmitting.value = true;
    message.value = '';
    const run = actions.revision();
    const isCurrent = () => actions.isAlive() && run === actions.revision();
    try {
      const valid = await actions.validate();
      if (!isCurrent() || !actions.isActive()) return { status: 'not-executed' };
      if (!valid) {
        isSubmitting.value = false;
        if (!(await actions.focusInvalid())) message.value = t('form.checkErrors');
        return { status: 'validation-failed' };
      }
      const submitted = await actions.save();
      if (!isCurrent() || !actions.isActive()) return { status: 'not-executed' };
      if (submitted.status === 'success') {
        try {
          actions.accept(submitted.saved);
        } catch {
          message.value = t('form.savedSuccess');
        }
      }
      return submitted;
    } catch (error) {
      if (!isCurrent()) return { status: 'not-executed' };
      const failure =
        error instanceof ApiError
          ? error
          : new ApiError({ message: t('form.saveFailed'), kind: 'contract' });
      const { unlocated, hasFieldErrors, focus } = actions.applyServerErrors(failure.fieldErrors);
      // AI modified: only a write protected by a durable server receipt can safely retry an unknown result.
      if (failure.kind === 'unknown' && failure.code !== 'WRITE_RECEIPT_PENDING')
        hasUnknownOutcome.value = true;
      message.value = unlocated.length
        ? unlocated.join(t('form.errorSeparator'))
        : hasFieldErrors
          ? ''
          : failure.message;
      if (focus) {
        isSubmitting.value = false;
        await nextTick();
        if (isCurrent() && actions.isActive()) focus();
      }
      return {
        status:
          failure.kind === 'unknown'
            ? 'unknown'
            : failure.kind === 'not-executed'
              ? 'not-executed'
              : 'failed',
      };
    } finally {
      if (actions.isAlive()) isSubmitting.value = false;
    }
  }
  return { submit, message, hasUnknownOutcome };
}
