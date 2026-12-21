<script setup>
/**
 * 移动端跟手滑动液态玻璃底栏（参考 PraxBlog TabBar）：
 * - 按住底栏任意位置，玻璃指示器“浮起”并跟随手指左右滑动，经过的标签会高亮
 * - 松手后指示器以弹簧曲线吸附到最近的标签并切换页面
 * - 轻点或键盘（Tab + Enter）同样可用
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NavIcon from './NavIcon.vue'

const props = defineProps({
  active: { type: String, required: true },
  items: { type: Array, required: true },
})

const emit = defineEmits(['select'])

const bar = ref(null)
const itemEls = ref([])
const x = ref(0)
const w = ref(0)
const dragging = ref(false)
const hoverIdx = ref(-1)
const stretch = ref(1)
const ready = ref(false)

const activeIdx = computed(() => props.items.findIndex((i) => i.key === props.active))
const litIdx = computed(() => (dragging.value ? hoverIdx.value : activeIdx.value))

function snap() {
  const el = itemEls.value[activeIdx.value]
  if (!el) return
  x.value = el.offsetLeft
  w.value = el.offsetWidth
}

watch(() => [props.active, props.items.length], () => nextTick(snap))

let resizeObserver = null
onMounted(() => {
  snap()
  requestAnimationFrame(() => {
    ready.value = true
  })
  resizeObserver = new ResizeObserver(snap)
  if (bar.value) resizeObserver.observe(bar.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())

let startX = 0
let lastX = 0
let lastT = 0
let moved = false

function follow(clientX) {
  const els = itemEls.value
  if (!els.length || !bar.value) return
  const rect = bar.value.getBoundingClientRect()
  const first = els[0]
  const last = els[els.length - 1]
  const min = first.offsetLeft + first.offsetWidth / 2
  const max = last.offsetLeft + last.offsetWidth / 2
  const center = Math.min(max, Math.max(min, clientX - rect.left))

  let idx = 0
  let best = Infinity
  els.forEach((el, i) => {
    const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - center)
    if (d < best) {
      best = d
      idx = i
    }
  })

  w.value = els[idx].offsetWidth
  x.value = center - w.value / 2
  if (idx !== hoverIdx.value) {
    if (hoverIdx.value !== -1) navigator.vibrate?.(6)
    hoverIdx.value = idx
  }
  const now = performance.now()
  const v = Math.abs(clientX - lastX) / Math.max(1, now - lastT)
  stretch.value = 1 + Math.min(v * 0.12, 0.28)
  lastX = clientX
  lastT = now
}

function down(event) {
  if (event.button !== 0 || !bar.value) return
  bar.value.setPointerCapture(event.pointerId)
  startX = lastX = event.clientX
  lastT = performance.now()
  moved = false
  hoverIdx.value = -1
  dragging.value = true
  follow(event.clientX)
}

function move(event) {
  if (!dragging.value) return
  if (Math.abs(event.clientX - startX) > 4) moved = true
  follow(event.clientX)
}

function up() {
  if (!dragging.value) return
  dragging.value = false
  stretch.value = 1
  const item = props.items[hoverIdx.value]
  if (item && item.key !== props.active) emit('select', item.key)
  else if (item && !moved) emit('select', item.key)
  snap()
}

function cancel() {
  dragging.value = false
  stretch.value = 1
  snap()
}

const indicatorStyle = computed(() => ({
  width: `${w.value}px`,
  transform: `translateX(${x.value}px) scale(${(dragging.value ? 1.12 : 1) * stretch.value}, ${
    dragging.value ? 1.12 / Math.sqrt(stretch.value) : 1
  })`,
  transition: !ready.value
    ? 'none'
    : dragging.value
      ? 'transform 90ms ease-out, width 200ms ease-out, background-color 200ms'
      : 'transform 520ms cubic-bezier(0.34, 1.45, 0.64, 1), width 400ms cubic-bezier(0.34, 1.45, 0.64, 1), background-color 300ms',
}))
</script>

<template>
  <nav
    ref="bar"
    class="tabbar"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
  >
    <span
      class="indicator"
      :class="{ lifted: dragging }"
      :style="indicatorStyle"
    ></span>

    <button
      v-for="(item, i) in items"
      :key="item.key"
      :ref="(el) => { if (el) itemEls[i] = el }"
      type="button"
      class="tabbar-item"
      :class="{ lit: litIdx === i }"
      @click="(e) => e.detail === 0 && emit('select', item.key)"
    >
      <span class="tabbar-icon" :class="{ stretched: dragging && litIdx === i }">
        <NavIcon :name="item.key" :filled="litIdx === i" />
      </span>
      <span class="tabbar-label">{{ item.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.tabbar {
  position: relative;
  display: flex;
  align-items: stretch;
  height: 64px;
  padding: 6px;
  border-radius: 9999px;
  touch-action: none;
  user-select: none;
  background: color-mix(in srgb, var(--md-surface-container) 62%, transparent);
  backdrop-filter: blur(24px) saturate(1.6);
  -webkit-backdrop-filter: blur(24px) saturate(1.6);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.45),
    inset 0 0 0 1px color-mix(in srgb, var(--md-outline-variant) 45%, transparent),
    0 10px 30px -10px rgb(0 0 0 / 0.35);
}

:global(.dark) .tabbar {
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.12),
    inset 0 0 0 1px rgb(255 255 255 / 0.06),
    0 10px 30px -10px rgb(0 0 0 / 0.7);
}

.indicator {
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 0;
  border-radius: 9999px;
  pointer-events: none;
  transform-origin: center;
  background: color-mix(in srgb, var(--md-secondary-container) 85%, transparent);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.5);
}

.indicator.lifted {
  background: color-mix(in srgb, var(--md-secondary-container) 55%, rgb(255 255 255 / 0.25));
  backdrop-filter: blur(2px) saturate(1.8) brightness(1.08);
  -webkit-backdrop-filter: blur(2px) saturate(1.8) brightness(1.08);
  box-shadow:
    inset 0 1px 1px rgb(255 255 255 / 0.7),
    inset 0 -1px 1px rgb(0 0 0 / 0.08),
    0 6px 18px -6px color-mix(in srgb, var(--md-primary) 45%, transparent);
}

.tabbar-item {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--md-on-surface-variant);
  transition: color 0.2s;
  outline: none;
}

.tabbar-item.lit {
  color: var(--md-on-secondary-container);
}

.tabbar-item:focus-visible {
  box-shadow: 0 0 0 2px var(--md-primary);
}

.tabbar-icon {
  display: grid;
  place-items: center;
  transition: transform 0.3s;
}

.tabbar-icon.stretched {
  transform: scale(1.1);
}

.tabbar-label {
  font-size: 10px;
  line-height: 12px;
  font-weight: 600;
}
</style>
