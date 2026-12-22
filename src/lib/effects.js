import { onBeforeUnmount, onMounted, ref } from 'vue'

export const finePointer = () => window.matchMedia('(pointer: fine)').matches

// 读取 CSS 变量颜色 → [r, g, b] (0..1)，借助离屏 canvas 统一解析任意 CSS 颜色格式
const ctx = document.createElement('canvas').getContext('2d')
export function cssColor(name) {
  if (!ctx) return [0, 0, 0]
  ctx.fillStyle = '#000'
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000'
  ctx.fillRect(0, 0, 1, 1)
  const d = ctx.getImageData(0, 0, 1, 1).data
  return [d[0] / 255, d[1] / 255, d[2] / 255]
}

// 主题（.dark 类）变化时返回递增版本号，便于粒子重读 CSS 变量颜色
export function useThemeVersion() {
  const version = ref(0)
  let observer
  onMounted(() => {
    observer = new MutationObserver(() => {
      version.value += 1
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  })
  onBeforeUnmount(() => observer?.disconnect())
  return version
}

// 全局鼠标位置（视口像素）
export const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false }
window.addEventListener(
  'pointermove',
  (event) => {
    mouse.x = event.clientX
    mouse.y = event.clientY
    mouse.active = true
  },
  { passive: true },
)
document.addEventListener('pointerleave', () => {
  mouse.active = false
})
