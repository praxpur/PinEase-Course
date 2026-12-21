<script setup>
// 解码文字：随机字符逐位“锁定”为目标文本；悬停时重播
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  text: { type: String, required: true },
  delay: { type: Number, default: 0 },
})

const out = ref(props.text)
const POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*+=<>/×'
let raf = 0
let timer = 0

function play() {
  cancelAnimationFrame(raf)
  const start = performance.now()
  const step = (now) => {
    const k = (now - start) / 28
    out.value = [...props.text]
      .map((ch, i) => (ch === ' ' || i < k - 4 ? ch : POOL[(Math.random() * POOL.length) | 0]))
      .join('')
    if (k - 4 < props.text.length) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

onMounted(() => {
  timer = window.setTimeout(play, props.delay)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(timer)
})
</script>

<template>
  <span class="scramble-text" data-cursor @pointerenter="play">{{ out }}</span>
</template>

<style scoped>
.scramble-text {
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  display: inline-block;
  cursor: default;
}
</style>
