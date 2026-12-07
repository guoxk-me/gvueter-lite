<script setup lang="ts">
// AI modified: formal RichText control powered by Tiptap 3 + StarterKit with shadcn-vue toolbar and accessible empty-string semantics.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { useFieldFocus } from './use-field-focus';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Code,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<string>;
    placeholder?: string;
    minHeight?: number;
    maxLength?: number;
  }>(),
  {
    minHeight: 160,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const { onFocusOut } = useFieldFocus(root, () => props.context.blur());

const resolvedPlaceholder = computed(() => props.placeholder ?? t('form.richtext.placeholder'));
const isEditable = computed(
  () => !props.context.disabled && !props.context.readonly && !props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);
const charCount = shallowRef(0);

function syncAriaAttributes(dom: HTMLElement | undefined) {
  if (!dom) return;
  dom.setAttribute('aria-invalid', String(Boolean(props.context.errors.length)));
  if (describedBy.value) dom.setAttribute('aria-describedby', describedBy.value);
  else dom.removeAttribute('aria-describedby');
}

const editor = useEditor({
  content: props.context.value,
  editable: isEditable.value,
  extensions: [
    StarterKit,
    Placeholder.configure({
      placeholder: () => resolvedPlaceholder.value,
    }),
  ],
  editorProps: {
    attributes: {
      id: props.context.inputId,
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-invalid': String(Boolean(props.context.errors.length)),
      ...(describedBy.value ? { 'aria-describedby': describedBy.value } : {}),
      class: 'richtext-prose outline-none px-3 py-2.5 text-sm leading-6 text-foreground',
    },
  },
  onCreate({ editor: instance }) {
    charCount.value = instance.getText().length;
    syncAriaAttributes(instance.view.dom);
  },
  onUpdate({ editor: instance }) {
    const text = instance.getText();
    charCount.value = text.length;
    const html = instance.isEmpty ? '' : instance.getHTML();
    if (html !== props.context.value) {
      props.context.update(html);
    }
  },
});

watch(
  [() => props.context.errors.length, describedBy],
  () => {
    syncAriaAttributes(editor.value?.view.dom);
  },
  { flush: 'post' },
);

watch(isEditable, (editable) => {
  editor.value?.setEditable(editable, false);
});

watch(
  () => props.context.value,
  (nextHtml) => {
    const instance = editor.value;
    if (!instance) return;
    const current = instance.isEmpty ? '' : instance.getHTML();
    if (current !== nextHtml) {
      instance.commands.setContent(nextHtml || '', { emitUpdate: false });
      charCount.value = instance.getText().length;
    }
  },
);

onMounted(() =>
  props.context.registerFocus(() => {
    editor.value?.commands.focus('end');
  }),
);

onBeforeUnmount(() => {
  props.context.registerFocus(undefined);
  editor.value?.destroy();
});
</script>

<template>
  <div
    ref="root"
    @focusout="onFocusOut"
    data-slot="field-richtext-wrap"
    :data-disabled="context.disabled ? 'true' : undefined"
    :aria-invalid="Boolean(context.errors.length)"
    class="overflow-hidden rounded-lg border border-border/80 bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[disabled=true]:opacity-60"
  >
    <div
      data-slot="richtext-toolbar"
      role="toolbar"
      class="flex flex-wrap items-center gap-0.5 border-b border-border/70 bg-secondary/40 px-1.5 py-1"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('bold') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.bold')"
        :aria-pressed="Boolean(editor?.isActive('bold'))"
        @click="editor?.chain().focus().toggleBold().run()"
      >
        <Bold class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('italic') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.italic')"
        :aria-pressed="Boolean(editor?.isActive('italic'))"
        @click="editor?.chain().focus().toggleItalic().run()"
      >
        <Italic class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('strike') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.strike')"
        :aria-pressed="Boolean(editor?.isActive('strike'))"
        @click="editor?.chain().focus().toggleStrike().run()"
      >
        <Strikethrough class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('code') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.code')"
        :aria-pressed="Boolean(editor?.isActive('code'))"
        @click="editor?.chain().focus().toggleCode().run()"
      >
        <Code class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('heading', { level: 2 }) && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.heading2')"
        :aria-pressed="Boolean(editor?.isActive('heading', { level: 2 }))"
        @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()"
      >
        <Heading2 class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('bulletList') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.bulletList')"
        :aria-pressed="Boolean(editor?.isActive('bulletList'))"
        @click="editor?.chain().focus().toggleBulletList().run()"
      >
        <List class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('orderedList') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.orderedList')"
        :aria-pressed="Boolean(editor?.isActive('orderedList'))"
        @click="editor?.chain().focus().toggleOrderedList().run()"
      >
        <ListOrdered class="size-3.5" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7"
        :class="editor?.isActive('blockquote') && 'bg-primary/15 text-primary'"
        :disabled="!isEditable"
        :aria-label="t('form.richtext.blockquote')"
        :aria-pressed="Boolean(editor?.isActive('blockquote'))"
        @click="editor?.chain().focus().toggleBlockquote().run()"
      >
        <Quote class="size-3.5" aria-hidden="true" />
      </Button>
      <div class="ml-auto flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-7"
          :disabled="!isEditable || !editor?.can().undo()"
          :aria-label="t('form.richtext.undo')"
          @click="editor?.chain().focus().undo().run()"
        >
          <Undo2 class="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="size-7"
          :disabled="!isEditable || !editor?.can().redo()"
          :aria-label="t('form.richtext.redo')"
          @click="editor?.chain().focus().redo().run()"
        >
          <Redo2 class="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>

    <EditorContent :editor="editor" :style="{ minHeight: `${minHeight}px` }" />

    <div
      class="flex items-center justify-end border-t border-border/50 bg-secondary/20 px-3 py-1 text-[11px] text-muted-foreground tabular-nums"
    >
      <span :class="maxLength !== undefined && charCount > maxLength && 'text-destructive'">
        {{ t('form.richtext.characters', { count: charCount })
        }}<template v-if="maxLength !== undefined"> / {{ maxLength }}</template>
      </span>
    </div>
  </div>
</template>

<style scoped>
:deep(.richtext-prose p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  color: var(--muted-foreground);
}
:deep(.richtext-prose h2) {
  font-size: 1rem;
  font-weight: 600;
  margin: 0.5rem 0 0.25rem;
}
:deep(.richtext-prose ul) {
  list-style-type: disc;
  padding-left: 1.25rem;
  margin: 0.25rem 0;
}
:deep(.richtext-prose ol) {
  list-style-type: decimal;
  padding-left: 1.25rem;
  margin: 0.25rem 0;
}
:deep(.richtext-prose blockquote) {
  border-left: 2px solid var(--border);
  padding-left: 0.75rem;
  color: var(--muted-foreground);
  margin: 0.25rem 0;
}
:deep(.richtext-prose code) {
  border-radius: 0.25rem;
  background: var(--secondary);
  padding: 0.1rem 0.3rem;
  font-size: 0.85em;
}
</style>
