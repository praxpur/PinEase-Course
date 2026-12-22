<script setup>
import { computed } from 'vue'

const props = defineProps({
  text: { type: String, required: true },
  delay: { type: Number, default: 0 },
  stagger: { type: Number, default: 35 },
})

const chars = computed(() => [...props.text])
//按 Unicode 码点拆分字符串
</script>

<template>
  <span :key="text" class="split-text" style="perspective: 600px">
    <span
      v-for="(ch, i) in chars"
      :key="i"
      class="split-ch"
      :style="{ animationDelay: delay + i * stagger + 'ms' }"
    >
      {{ ch === ' ' ? '\u00a0' : ch }}
      <!-- 普通空格放进 inline-block 的 <span> 里会被浏览器折叠掉（宽度变 0），换成不换行空格 \u00a0 才能保留英文单词之间的空隙 -->
    </span>
  </span>
</template>

<style>
.split-ch {
  display: inline-block;
  /* Material Design 3 减速曲线 */
  animation: split-in 0.9s cubic-bezier(0.2, 0, 0, 1) backwards;
  transform-origin: 50% 100%;
}
@keyframes split-in {
  from {
    opacity: 0;
    filter: blur(8px);
    transform: translateY(0.6em) rotateX(-70deg);
  }
}
</style>
