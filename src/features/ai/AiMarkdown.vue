<script setup lang="ts">
import MarkdownIt from 'markdown-it';
import { computed } from 'vue';
import { isSafeInternalPath } from '@/utils';

const props = defineProps<{ text: string; streaming?: boolean }>();
// AI modified: disable remote media and raw model HTML; allow only explicit web and app paths.
const markdown = new MarkdownIt({ html: false, breaks: true }).disable('image');
markdown.validateLink = (href) => /^https?:\/\//i.test(href) || isSafeInternalPath(href);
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
</script>

<template>
  <div
    class="ai-markdown text-sm leading-6 break-words"
    :aria-busy="streaming || undefined"
    v-html="content"
  />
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
.ai-markdown :deep(table) {
  display: block;
  margin-block: 0.55rem;
  width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 0.8125rem;
  scrollbar-width: thin;
}
.ai-markdown :deep(th),
.ai-markdown :deep(td) {
  border: 1px solid var(--border);
  padding: 0.35rem 0.55rem;
  text-align: left;
  vertical-align: top;
}
.ai-markdown :deep(th) {
  background: var(--muted);
  font-weight: 600;
  color: var(--foreground);
}
</style>
