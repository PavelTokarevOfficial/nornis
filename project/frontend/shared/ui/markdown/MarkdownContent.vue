<script setup lang="ts">
import { computed } from 'vue'
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'
import { renderMarkdown } from '~~/shared/lib'

const props = defineProps<{
  content: string
  class?: HTMLAttributes['class']
}>()

const html = computed(() => renderMarkdown(props.content))
</script>

<template>
  <div
    data-slot="markdown-content"
    :class="cn('markdown-content min-w-0', props.class)"
    v-html="html"
  />
</template>

<style scoped>
.markdown-content {
  overflow-wrap: anywhere;
}

.markdown-content :deep(> :first-child) {
  margin-top: 0;
}

.markdown-content :deep(> :last-child) {
  margin-bottom: 0;
}

.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3),
.markdown-content :deep(h4),
.markdown-content :deep(h5),
.markdown-content :deep(h6) {
  margin: 0.75em 0 0.35em;
  font-weight: 600;
  line-height: 1.35;
}

.markdown-content :deep(h1) {
  font-size: 1.1em;
}

.markdown-content :deep(h2) {
  font-size: 1.05em;
}

.markdown-content :deep(h3),
.markdown-content :deep(h4),
.markdown-content :deep(h5),
.markdown-content :deep(h6) {
  font-size: 1em;
}

.markdown-content :deep(p) {
  margin: 0.45em 0;
}

.markdown-content :deep(strong) {
  font-weight: 600;
}

.markdown-content :deep(em) {
  font-style: italic;
}

.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  margin: 0.45em 0;
  padding-left: 1.25rem;
}

.markdown-content :deep(ul) {
  list-style: disc;
}

.markdown-content :deep(ol) {
  list-style: decimal;
}

.markdown-content :deep(li) {
  margin: 0.15em 0;
}

.markdown-content :deep(li > p) {
  margin: 0.15em 0;
}

.markdown-content :deep(a) {
  color: var(--foreground);
  text-decoration: underline;
  text-decoration-color: var(--border);
  text-underline-offset: 2px;
  transition: text-decoration-color 150ms;
}

.markdown-content :deep(a:hover),
.markdown-content :deep(a:focus-visible) {
  text-decoration-color: var(--foreground);
}

.markdown-content :deep(code) {
  border-radius: calc(var(--radius) * 0.4);
  background: var(--muted);
  padding: 0.1em 0.3em;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.85em;
}

.markdown-content :deep(pre) {
  margin: 0.5em 0;
  overflow-x: auto;
  border-radius: calc(var(--radius) * 0.7);
  background: var(--muted);
  padding: 0.6rem 0.75rem;
}

.markdown-content :deep(pre code) {
  background: transparent;
  padding: 0;
  font-size: 0.8em;
  white-space: pre;
}

.markdown-content :deep(blockquote) {
  margin: 0.5em 0;
  border-left: 2px solid var(--border);
  padding-left: 0.75rem;
  color: var(--muted-foreground);
}

.markdown-content :deep(table) {
  display: block;
  max-width: 100%;
  margin: 0.5em 0;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 0.85em;
}

.markdown-content :deep(th),
.markdown-content :deep(td) {
  border: 1px solid var(--border);
  padding: 0.25rem 0.5rem;
  text-align: left;
  vertical-align: top;
}

.markdown-content :deep(th) {
  background: var(--muted);
  font-weight: 600;
}

.markdown-content :deep(hr) {
  margin: 0.75em 0;
  border: 0;
  border-top: 1px solid var(--border);
}

.markdown-content :deep(img) {
  max-width: 100%;
  height: auto;
  margin: 0.5em 0;
  border-radius: calc(var(--radius) * 0.6);
}
</style>
