<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import About from './views/About.vue'
import Background from './components/effects/Background.vue'
import BottomNav from './components/layout/BottomNav.vue'
import Cursor from './components/effects/Cursor.vue'
import History from './views/History.vue'
import Home from './views/Home.vue'
import Logo from './components/layout/Logo.vue'
import MonitorView from './views/Monitor.vue'
import NavIcon from './components/layout/NavIcon.vue'
import Shader from './components/effects/Shader.vue'
import SplashScreen from './components/effects/SplashScreen.vue'
import { useMonitor } from './lib/useMonitor.js'
import { isMobileDevice } from './lib/vision.js'

const monitor = useMonitor()
const isMobile = isMobileDevice()
// 移动端监测期间暂停背景 Shader 和粒子动画，避免与姿态识别抢占 GPU/CPU
const pauseEffects = computed(() => isMobile && (monitor.busy.value || monitor.running.value))

const navItems = [
  { key: 'home', label: '首页' },
  { key: 'monitor', label: '监测' },
  { key: 'history', label: '历史' },
  { key: 'about', label: '关于' },
]

const activeView = ref('home')
const navHidden = ref(false)
const dark = ref(localStorage.getItem('pinease-theme') === 'dark')
const initialHomeDelay = ref(1200)
let lastY = window.scrollY

// 滑动隐藏移动端底栏
function handleScroll() {
  const currentY = window.scrollY
  if (Math.abs(currentY - lastY) < 8) return
  navHidden.value = currentY > lastY && currentY > 80
  lastY = currentY
}

onMounted(() => {
  monitor.init()
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
})

function setView(view) {
  initialHomeDelay.value = 0
  activeView.value = view
  navHidden.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function goMonitor() {
  setView('monitor')
}

watch(
  dark,
  (value) => {
    localStorage.setItem('pinease-theme', value ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', value)
  },
  { immediate: true },
)
</script>

<template>
  <SplashScreen />
  <Shader :paused="pauseEffects" />
  <Background :dark="dark" :paused="pauseEffects" />
  <Cursor />
  <div class="app-shell">
    <!-- 桌面端 MD3 左侧导航栏 -->
    <nav class="nav-rail">
      <button class="rail-brand state" title="青松坐姿 · PinEase" @click="setView('home')">
        <Logo :size="34" />
        <span class="rail-brand-name">PinEase</span>
      </button>

      <div class="rail-items">
        <button
          v-for="item in navItems"
          :key="item.key"
          class="rail-item"
          :class="{ active: activeView === item.key }"
          @click="setView(item.key)"
        >
          <span class="rail-pill state">
            <NavIcon :name="item.key" :filled="activeView === item.key" />
          </span>
          <span class="rail-label">{{ item.label }}</span>
        </button>
      </div>

      <div class="rail-footer">
        <button
          class="rail-action state"
          :title="dark ? '切换到浅色模式' : '切换到深色模式'"
          @click="dark = !dark"
        >
          <NavIcon :name="dark ? 'sun' : 'moon'" />
        </button>
      </div>
    </nav>

    <!-- 移动端顶部栏 -->
    <header class="mobile-topbar">
      <button class="brand-button" @click="setView('home')">
        <span class="brand-symbol"><Logo :size="24" /></span>
        <span><strong>青松坐姿</strong><small>PINEASE POSTURE</small></span>
      </button>
      
      <div class="top-actions">
        <button
          class="icon-button state"
          :title="dark ? '切换到浅色模式' : '切换到深色模式'"
          @click="dark = !dark"
        >
          <NavIcon :name="dark ? 'sun' : 'moon'" />
        </button>
      </div>
    </header>

    <main class="main-content">
      <Transition name="page" mode="out-in">
        <Home
          v-if="activeView === 'home'"
          key="home"
          :initial-delay="initialHomeDelay"
          @go-monitor="goMonitor"
          @go-history="setView('history')"
        />
        <MonitorView v-else-if="activeView === 'monitor'" key="monitor" />
        <History v-else-if="activeView === 'history'" key="history" :dark="dark" @go-monitor="goMonitor" />
        <About v-else key="about" />
      </Transition>
    </main>

    <!-- 移动端液态玻璃跟手底栏（下滚隐藏，上滚显示） -->
    <div class="mobile-tabbar-wrap" :class="{ hidden: navHidden }">
      <BottomNav :items="navItems" :active="activeView" @select="setView" />
    </div>

    <Transition name="toast">
      <div v-if="monitor.toast.value" class="toast"><span>✓</span>{{ monitor.toast.value }}</div>
    </Transition>
  </div>
</template>
