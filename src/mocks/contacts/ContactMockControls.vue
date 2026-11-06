<script setup lang="ts">
import { toast } from 'vue-sonner';
import { useQueryRuntime } from '@/query/runtime';
import { scenarioSchema } from './contracts';
import { readScenario, setScenario, resetContacts } from './controls';

// AI modified: development fault controls are separated from the production contact page.
const props = defineProps<{ isLocked: boolean }>();
const runtime = useQueryRuntime();
const scenario = shallowRef('normal');
const isResetting = shallowRef(false);
async function changeScenario(next: unknown) {
  const chosen = scenarioSchema.safeParse(next);
  if (!chosen.success) return;
  try {
    await setScenario(chosen.data);
    scenario.value = chosen.data;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '场景切换失败');
  }
}
async function reset() {
  if (props.isLocked || isResetting.value) return;
  isResetting.value = true;
  try {
    await resetContacts();
    runtime.operations.clear();
    runtime.client.clear();
    location.reload();
  } catch {
    toast.error('重置失败');
  } finally {
    isResetting.value = false;
  }
}
onMounted(async () => {
  try {
    scenario.value = await readScenario();
  } catch {
    toast.error('无法读取模拟场景，请重试刷新。');
  }
});
</script>
<template>
  <section aria-label="开发 Mock 控制" class="flex flex-col gap-3">
    <Button class="self-start" variant="outline" :disabled="isLocked || isResetting" @click="reset"
      >重置模拟数据</Button
    >
    <details class="rounded-lg border p-4">
      <summary class="cursor-pointer">模拟场景</summary>
      <div class="mt-3 flex items-center gap-3">
        <label for="scenario">响应行为</label
        ><NativeSelect id="scenario" :model-value="scenario" @update:model-value="changeScenario"
          ><NativeSelectOption value="normal">正常</NativeSelectOption
          ><NativeSelectOption value="read-failure">列表读取失败</NativeSelectOption
          ><NativeSelectOption value="save-rejected">保存明确失败</NativeSelectOption
          ><NativeSelectOption value="refresh-failure">保存成功，刷新失败</NativeSelectOption
          ><NativeSelectOption value="unknown">写入成功，响应丢失</NativeSelectOption
          ><NativeSelectOption value="unknown-pending">响应丢失，暂不能核实</NativeSelectOption
          ><NativeSelectOption value="slow-save"
            >写入成功，延迟响应</NativeSelectOption
          ></NativeSelect
        >
      </div>
    </details>
  </section>
</template>
