import { finePointer } from './effects.js'

// v-tilt：3D 透视倾斜 + 跟随光斑。
export const vTilt = {
  mounted(el, { value }) {
    if (!finePointer()) return
    const max = value ?? 8
    const glare = document.createElement('span')
    glare.className = 'tilt-glare'
    el.style.position ||= 'relative'
    el.style.transformStyle = 'preserve-3d'
    el.style.transition = 'transform .5s cubic-bezier(.2,0,0,1)'
    el.appendChild(glare)

    const move = (e) => {
      const b = el.getBoundingClientRect()
      const x = (e.clientX - b.left) / b.width
      const y = (e.clientY - b.top) / b.height
      el.style.transition = 'transform .12s ease-out'
      el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) scale3d(1.02,1.02,1.02)`
      glare.style.opacity = '1'
      glare.style.background = `radial-gradient(circle at ${x * 100}% ${y * 100}%, color-mix(in srgb, var(--md-primary) 20%, transparent), transparent 55%)`
    }

    const leave = () => {
      el.style.transition = 'transform .6s cubic-bezier(.2,0,0,1)'
      el.style.transform = ''
      glare.style.opacity = '0'
    }

    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    el._tilt = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      glare.remove()
    }
  },
  unmounted(el) {
    el._tilt?.()
  },
}
