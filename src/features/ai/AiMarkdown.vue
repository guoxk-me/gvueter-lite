<script setup lang="ts">
import MarkdownIt from 'markdown-it';
import { computed, inject, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { routerKey } from 'vue-router';
import { Check, Copy } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import { isSafeInternalPath } from '@/utils';

const props = defineProps<{ text: string; streaming?: boolean }>();
const router = inject(routerKey, null);
// AI modified: disable remote media and raw model HTML; allow only explicit web and app paths.
const markdown = new MarkdownIt({ html: false, breaks: true }).disable('image');
markdown.validateLink = (href) => /^https?:\/\//i.test(href) || isSafeInternalPath(href);
const defaultLinkOpen =
  markdown.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const href = String(token?.attrGet('href') ?? '');
  if (token && /^https?:\/\//i.test(href)) {
    token.attrSet('target', '_blank');
    token.attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};
const { t } = useAppI18n();
const root = useTemplateRef('root');
const toolbars = shallowRef<HTMLElement[]>([]);
const copied = ref<number>();
const failed = ref<number>();
// AI modified: only the escaped language and code are rendered as markup. Vue owns copy controls.
const fence = markdown.renderer.rules.fence!;
markdown.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const language = markdown.utils.escapeHtml(
    tokens[idx]!.info.trim().split(/\s+/)[0]?.slice(0, 36) || 'text',
  );
  return (
    '<div class="ai-code"><div class="ai-code-header"><span>' +
    language +
    '</span><span data-code-actions></span></div>' +
    fence(tokens, idx, options, env, self) +
    '</div>'
  );
};
markdown.renderer.rules.table_open = () => '<div class="ai-table-wrap"><table>';
markdown.renderer.rules.table_close = () => '</table></div>';
const content = computed(() => {
  let text = props.text;
  // AI modified: hide an incomplete emphasis marker while its closing delimiter is still in flight.
  if (props.streaming && !text.includes('```')) {
    const line = text.slice(text.lastIndexOf('\n') + 1);
    if (!line.includes('`') && !line.includes('\\')) {
      if (line.endsWith('*') && !line.endsWith('**')) text = text.slice(0, -1);
      if ((line.match(/\*\*/g)?.length ?? 0) % 2 === 1)
        text = text.endsWith('**') ? text.slice(0, -2) : text + '**';
    }
  }
  return markdown.render(text);
});
watch(
  [root, content, () => props.streaming],
  () => {
    toolbars.value = props.streaming
      ? []
      : Array.from(root.value?.querySelectorAll<HTMLElement>('[data-code-actions]') ?? []);
    failed.value = undefined;
    copied.value = undefined;
  },
  { flush: 'post' },
);
async function copyCode(el: HTMLElement, index: number) {
  const code = el.closest('.ai-code')?.querySelector('pre code')?.textContent;
  if (code == null) return;
  try {
    await navigator.clipboard.writeText(code);
    failed.value = undefined;
    copied.value = index;
    setTimeout(() => {
      if (copied.value === index) copied.value = undefined;
    }, 1800);
  } catch {
    failed.value = index;
  }
}
// AI modified: intercept in-app relative links so navigating from AI replies keeps the SPA, docked panel and local attachments intact.
function handleClick(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const anchor = (event.target as Element | null)?.closest('a[href]');
  if (!anchor || anchor.getAttribute('target') === '_blank') return;
  const href = anchor.getAttribute('href') ?? '';
  if (router && isSafeInternalPath(href)) {
    event.preventDefault();
    void router.push(href);
  }
}
</script>

<template>
  <div
    ref="root"
    class="ai-markdown text-[13.5px] leading-[1.65] break-words"
    :aria-busy="streaming || undefined"
    @click="handleClick"
    v-html="content"
  />
  <Teleport v-for="(el, index) in toolbars" :key="index" :to="el">
    <Button
      data-copy-code
      variant="ghost"
      size="sm"
      class="h-6 gap-1 px-1.5 text-[11px]"
      @click="copyCode(el, index)"
    >
      <Check v-if="copied === index" /><Copy v-else />
      {{
        t(
          failed === index
            ? 'shell.ai.copyError'
            : copied === index
              ? 'shell.ai.copied'
              : 'shell.ai.copyCode',
        )
      }}
    </Button>
  </Teleport>
</template>

<style scoped>
/* Keep the cursor beside the last line without adding characters to copied text. */
.ai-markdown[aria-busy='true'] :deep(> :is(p, h1, h2, h3, h4):last-child)::after,
.ai-markdown[aria-busy='true'] :deep(> :is(ul, ol):last-child > li:last-child)::after,
.ai-markdown[aria-busy='true'] :deep(> blockquote:last-child > p:last-child)::after {
  content: '';
  display: inline-block;
  width: 0.18rem;
  height: 1em;
  margin-inline: 0.18rem -0.36rem;
  border-radius: 2px;
  vertical-align: -0.13em;
  background: var(--primary);
}
@media (prefers-reduced-motion: no-preference) {
  .ai-markdown[aria-busy='true'] :deep(> :last-child)::after {
    animation: ai-caret 1.1s ease-in-out infinite;
  }
}
@keyframes ai-caret {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.32;
  }
}
.ai-markdown :deep(> :first-child) {
  margin-top: 0;
}
.ai-markdown :deep(> :last-child) {
  margin-bottom: 0;
}
.ai-markdown :deep(h1),
.ai-markdown :deep(h2),
.ai-markdown :deep(h3),
.ai-markdown :deep(h4) {
  margin-top: 0.9rem;
  margin-bottom: 0.35rem;
  font-weight: 600;
  line-height: 1.4;
  color: var(--foreground);
}
.ai-markdown :deep(h1) {
  font-size: 1rem;
}
.ai-markdown :deep(h2) {
  font-size: 0.9375rem;
}
.ai-markdown :deep(h3),
.ai-markdown :deep(h4) {
  font-size: 0.875rem;
}
.ai-markdown :deep(p) {
  margin-block: 0.45rem;
}
.ai-markdown :deep(strong) {
  font-weight: 600;
  color: var(--foreground);
}
.ai-markdown :deep(ul),
.ai-markdown :deep(ol) {
  list-style: revert;
  margin-block: 0.45rem;
  padding-inline-start: 1.25rem;
}
.ai-markdown :deep(li + li) {
  margin-top: 0.25rem;
}
.ai-markdown :deep(a) {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.ai-markdown :deep(:not(pre) > code) {
  border-radius: calc(var(--radius) - 4px);
  background: var(--muted);
  padding: 0.1rem 0.35rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.82em;
  color: var(--foreground);
}
.ai-markdown :deep(pre) {
  margin-block: 0.55rem;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--muted);
  padding: 0.65rem 0.8rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.78rem;
  line-height: 1.55;
  scrollbar-width: thin;
}
.ai-markdown :deep(pre code) {
  background: transparent;
  padding: 0;
  font-size: inherit;
}
.ai-markdown :deep(blockquote) {
  margin-block: 0.5rem;
  border-inline-start: 2px solid color-mix(in oklab, var(--primary) 45%, transparent);
  padding-inline-start: 0.75rem;
  color: var(--muted-foreground);
}
.ai-markdown :deep(hr) {
  margin-block: 0.75rem;
  border: 0;
  border-top: 1px solid var(--border);
}
.ai-markdown :deep(.ai-code) {
  margin-block: 0.65rem;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.ai-markdown :deep(.ai-code pre) {
  margin: 0;
  border: none;
  border-radius: 0;
  background: var(--card);
}
.ai-markdown :deep(.ai-code-header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 32px;
  padding: 0 8px 0 12px;
  background: var(--muted);
  color: var(--muted-foreground);
  font:
    12px ui-monospace,
    monospace;
}
.ai-markdown :deep(.ai-table-wrap) {
  margin-block: 0.55rem;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  overflow-x: auto;
  scrollbar-width: thin;
}
.ai-markdown :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
}
.ai-markdown :deep(th),
.ai-markdown :deep(td) {
  min-width: 6em;
  padding: 0.45rem 0.65rem;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}
.ai-markdown :deep(tr:last-child td) {
  border-bottom: none;
}
.ai-markdown :deep(th) {
  white-space: nowrap;
  background: var(--muted);
  font-weight: 600;
  color: var(--foreground);
}
</style>
