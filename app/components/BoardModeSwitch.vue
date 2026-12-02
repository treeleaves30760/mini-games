<script setup lang="ts">
const mode = defineModel<"ai" | "local">({ required: true });
const choices = [
  { value: "ai", label: "挑戰 AI" },
  { value: "local", label: "同機雙人" },
] as const;
</script>

<template>
  <div class="panel__group">
    <span class="panel__legend">對弈模式</span>
    <div class="seg" role="group" aria-label="對弈模式">
      <button
        v-for="choice in choices"
        :key="choice.value"
        type="button"
        :aria-pressed="mode === choice.value"
        @click="mode = choice.value"
      >{{ choice.label }}</button>
    </div>
    <p class="hint">切換模式會開始新的一局。</p>
  </div>
</template>

<style scoped>
.seg button {
  min-height: 44px;
  touch-action: manipulation;
}
</style>
