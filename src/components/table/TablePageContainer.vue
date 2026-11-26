<template>
  <!-- AI modified: shared production container for full-page DataTable views. -->
  <div
    data-slot="table-page-container"
    class="table-page-container mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-3"
  >
    <slot />
  </div>
</template>

<style scoped>
.table-page-container :deep(section) {
  border-radius: 12px;
  background: var(--card);
  font-size: 13px;
  gap: 14px;
}
.table-page-container :deep(th),
.table-page-container :deep(td) {
  padding: 9.5px 13px;
}
.table-page-container :deep(button),
.table-page-container :deep(select),
.table-page-container :deep(input) {
  min-height: 44px;
}
.table-page-container :deep(button[role='checkbox']) {
  min-height: 16px;
}
.table-page-container :deep(button[data-slot='field-clear']) {
  min-height: 24px;
}
@media (max-width: 767px) {
  .table-page-container :deep([data-slot='table-pagination']) {
    padding-block: 8px;
  }
  .table-page-container :deep([data-slot='tree-toolbar-actions']) {
    order: 1;
    flex-basis: 100%;
  }
  .table-page-container :deep(button[role='checkbox']::after) {
    top: calc(50% - 22px);
    bottom: calc(50% - 22px);
  }
}
@media (min-width: 768px) {
  .table-page-container :deep(button),
  .table-page-container :deep(select),
  .table-page-container :deep(input) {
    min-height: 32px;
  }
  .table-page-container :deep(button[role='checkbox']) {
    min-height: 16px;
  }
  .table-page-container :deep(button[data-slot='field-clear']) {
    min-height: 24px;
  }
}
</style>
