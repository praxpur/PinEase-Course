<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cssColor, mouse, useThemeVersion } from '../../lib/effects.js'

const props = defineProps({
  dark: { type: Boolean, default: false },
})

const canvas = ref(null)
const themeVersion = useThemeVersion()
let raf = 0
let resizeObserver = null
let particles = []
let width = 0
let height = 0
let limeRgb = '91,116,0'
let primaryRgb = '103,80,164'
let lastScroll = window.scrollY

const toRgb = (arr) => arr.map((v) => Math.round(v * 255)).join(',')

function readColors() {
  limeRgb = toRgb(cssColor('--md-tertiary'))
  primaryRgb = toRgb(cssColor('--md-primary'))
}

function resize() {
  const el = canvas.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  width = rect.width
  height = rect.height
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  el.width = width * dpr
  el.height = height * dpr
  const ctx = el.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const want = Math.round(Math.min(110, (width * height) / 9000))
  while (particles.length < want) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 1.6 + 0.6,
    })
  }
  particles.length = want
}

function onScroll() {
  if (!height) return
  const dy = (window.scrollY - lastScroll) * 0.35
  lastScroll = window.scrollY
  for (const p of particles) {
    p.y = (((p.y - dy) % height) + height) % height
  }
}

function draw() {
  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')
  if (!ctx) return

  const rect = el.getBoundingClientRect()
  const mx = mouse.x - rect.left
  const my = mouse.y - rect.top
  const near = mouse.active && mx > -50 && my > -50 && mx < width + 50 && my < height + 50

  ctx.clearRect(0, 0, width, height)

  for (const p of particles) {
    if (near) {
      const dx = p.x - mx
      const dy = p.y - my
      const d2 = dx * dx + dy * dy
      if (d2 < 14000) {
        const f = (1 - d2 / 14000) * 0.6
        const inv = 1 / Math.sqrt(d2 + 1)
        p.vx += dx * inv * f
        p.vy += dy * inv * f
      }
    }
    p.vx *= 0.96
    p.vy *= 0.96
    p.vx += (Math.random() - 0.5) * 0.03
    p.vy += (Math.random() - 0.5) * 0.03
    p.x = (p.x + p.vx + width) % width
    p.y = (p.y + p.vy + height) % height
  }

  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i]
      const b = particles[j]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (d < 110) {
        ctx.strokeStyle = `rgba(${primaryRgb},${(1 - d / 110) * 0.35})`
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
  }

  for (const p of particles) {
    const lit = near && Math.hypot(p.x - mx, p.y - my) < 140
    ctx.fillStyle = `rgba(${lit ? limeRgb : primaryRgb},${lit ? 1 : 0.7})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, lit ? p.r * 1.8 : p.r, 0, Math.PI * 2)
    ctx.fill()
  }

  raf = requestAnimationFrame(draw)
}

function start() {
  cancelAnimationFrame(raf)
  readColors()
  draw()
}

onMounted(() => {
  resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas.value)
  resize()
  readColors()
  window.addEventListener('scroll', onScroll, { passive: true })
  start()
})

watch(() => props.dark, start)
watch(themeVersion, () => requestAnimationFrame(readColors))

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  resizeObserver?.disconnect()
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <div class="effects-layer">
    <canvas ref="canvas" class="particle-canvas"></canvas>
  </div>
</template>
