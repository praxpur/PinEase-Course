<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { mouse } from '../../lib/effects.js'

const dot = ref(null)
const ring = ref(null)

const down = ref(false)
const shown = ref(false)
const hover = ref(false)

let raf = 0
const ringPos = { x: mouse.x, y: mouse.y }

const onOver = (event) => {
  if (event.pointerType === 'touch') return
  hover.value = !!event.target?.closest?.('a,button,input,textarea,select,summary,[data-cursor]')
}
const onDown = (event) => {
  if (event.pointerType === 'touch') return
  down.value = true
}
const onUp = (event) => {
  if (event.pointerType === 'touch') return
  down.value = false
}
const onMove = (event) => {
  if (event.pointerType === 'touch') {
    shown.value = false
    return
  }
  shown.value = true
}
const onLeave = () => {
  shown.value = false
}
onMounted(() => {
  window.addEventListener('pointerover', onOver)
  window.addEventListener('pointerdown', onDown)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('pointerleave', onLeave)

  const frame = () => {
    if (shown.value && dot.value && ring.value) {
      ringPos.x += (mouse.x - ringPos.x) * 0.18
      ringPos.y += (mouse.y - ringPos.y) * 0.18
      dot.value.style.transform = `translate3d(${mouse.x}px,${mouse.y}px,0)`
      ring.value.style.transform = `translate3d(${ringPos.x}px,${ringPos.y}px,0)`
    }
    raf = requestAnimationFrame(frame)
  }
  frame()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('pointerover', onOver)
  window.removeEventListener('pointerdown', onDown)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointermove', onMove)
  document.removeEventListener('pointerleave', onLeave)
})
</script>

<template>
  <div class="cursor-layer" :class="{ shown }">
    <div ref="ring" class="cursor-anchor">
      <div class="cursor-ring" :class="{ hover, down }"></div>
    </div>
    <div ref="dot" class="cursor-anchor">
      <div class="cursor-dot" :class="{ hover }"></div>
    </div>
  </div>
</template>

<style scoped>
.cursor-layer {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 60;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.cursor-layer.shown {
  opacity: 1;
}
.cursor-anchor {
  position: absolute;
  top: 0;
  left: 0;
}
.cursor-ring {
  width: 32px;
  height: 32px;
  transform: translate(-50%, -50%);
  border-radius: 9999px;
  border: 1.5px solid var(--md-error);
  transition:
    width 0.3s ease-out,
    height 0.3s ease-out,
    background-color 0.3s ease-out,
    transform 0.18s ease-out;
}
.cursor-ring.hover {
  width: 56px;
  height: 56px;
  background-color: color-mix(in srgb, var(--md-error) 14%, transparent);
}
.cursor-ring.down {
  transform: translate(-50%, -50%) scale(0.75);
}
.cursor-dot {
  width: 6px;
  height: 6px;
  transform: translate(-50%, -50%);
  border-radius: 9999px;
  background: var(--md-error);
  transition: transform 0.2s ease;
}
.cursor-dot.hover {
  transform: translate(-50%, -50%) scale(0);
}
</style>
