<script setup>
import { computed,onBeforeUnmount,onMounted,ref,watch } from 'vue';
import About from './components/About.vue';
import Background from './components/Background.vue';
import BottomNav from './components/BottomNav.vue';
import Cursor from './components/Cursor.vue';
import Shader from './components/Shader.vue';
import Monitor from './components/Monitor.vue';
import NavIcon from './components/NavIcon.vue';
import Split from './components/Split.vue'
import Text from './components/Text.vue'
import History from './components/History.vue';
import SplashScreen from './components/SplashScreen.vue';
import PineLogo from './components/Logo.vue';
import { clock } from './lib/format.js';
import { vTilt } from './lib/tilt.js';
import { useMonitor } from './lib/useMonitor.js';

const monitor = useMonitor()

const navItems=[
    {key:'home',label:'首页'},
    {key:'monitor',label:'监测'},
    {key:'history',label:'历史'},
    {key:'about',label:'关于'},
]

const activeView = ref('home')
const navHidden = ref(false)
const dark = ref(localStorage.getItem('pinease-theme')==='dark')
const initialHomeDelay = ref(1200)
let lastY = window.scrollY

// 滑动隐藏导航栏
function handleScoll(){
    const currentY = window.scrollY
    if(Math.abs(currentY-lastY)<8){
        return;
    }
    navHidden.value = (currentY>lastY && currentY>80)
    lastY = currentY 
}

onMounted(()=>{
    monitor.init()
    window.addEventListener('scroll',handleScoll,{passive:true})
})

onBeforeUnmount(()=>{
    window.removeEventListener("scroll",handleScoll)
})

function setView(view){
    initialHomeDelay.value = 0
    activeView.value = view
    navHidden.value = false
    window.scrollTo({top:0,behavior:'smooth'})
}

function goMonitor(){
    setView('monitor')
}   

watch(
    dark,
    (value)=>{
        localStorage.setItem('pinease-theme', value ? 'dark':'light')
        document.documentElement.classList.toggle('dark',value)   
    },
    {immediate:true},
)

const monitorHeading = computed(()=>{
    const p = monitor.phase.value
    if(p==='paused'){
        return '检测已暂停'
    }else if(p==='ready'){
        return '准备校准'
    }else if(p==='calibrating'){
        return '正在校准参考坐姿'
    }else if(p==='loading'){
        return '准备中'
    }
    return '坐姿检测'
})

const statusDescription = computed(()=>{
    const p = monitor.phase.value
    if (p === 'idle') {
        return '先用几秒钟建立参考坐姿，之后坐姿持续偏离时才会提醒。'
    }else if (p === 'loading') {
        return '首次准备需要加载识别模型，可能要等几秒。画面只在本机处理。'
    }else if (p === 'calibrating') {
        return '保持舒适坐姿，让鼻子、双耳与双肩稳定入镜。'
    }else if (p === 'paused') {
        return '摄像头已关闭，点击“继续监测”恢复。'
    }
    return monitor.displayReason.value
})

const channelLabels = {
  headPitch: '头部俯仰',
  headTilt: '头部歪斜',
  neckHeight: '头颈高度',
  shoulderTilt: '高低肩倾角',
  headShift: '头部横移',
  proximity: '画面尺度',
  faceSupport: '手托脸',
}
const channelStatusText = {
  normal: '未见偏离',
  bad: '偏离参考',
  unknown: '暂不可判断',
  disabled: '未启用',
}

const channelDetails = computed(()=>{
    if(!monitor.displayChannels.value){
        return []
    }
    return Object.entries(monitor.displayChannels.value).map(([key,result])=>({
        label: channelLabels[key] || key,
        status: result.status,
        text: key === 'faceSupport' && result.status === 'bad' ? '手靠近下半脸' : channelStatusText[result.status],
        score: result.landmarkScore,
    }))
})

</script>

<template>
    <SplashScreen/>
    <Shader />
    <Background :dark="dark" />
    <Cursor />
    <div class="app-shell">
    <!-- 桌面端 MD3 左侧导航栏 -->
    <nav class="nav-rail">
      <button class="rail-brand state" title="青松坐姿 · PinEase" @click="setView('home')">
        <PineLogo :size="34" />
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
        <span class="brand-symbol"><PineLogo :size="24" /></span>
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
        <section v-if="activeView === 'home'" key="home" class="view home-view">
          <header class="page-head home-page-head">
            <div>
              <h1><Split text="青松坐姿" :delay="initialHomeDelay + 140" :stagger="60" /></h1>
            </div>
          </header>

          <div class="hero-grid">
            <div class="hero-copy">
              <p class="hero-slogan">
                <Text text="POSTURE × FOCUS" :delay="initialHomeDelay + 360" />
              </p>
              <p class="hero-desc">面向大学生自习场景的轻量坐姿提醒工具。通过本地摄像头与 MediaPipe 关键点识别，建立 8 秒个人坐姿基线，持续偏离时轻声提醒。</p>
              <div class="hero-actions">
                <button class="filled-button state" @click="goMonitor"><span>开始监测</span><b>→</b></button>
                <button class="text-button" @click="setView('history')">查看我的记录 <span>↗</span></button>
              </div>
              <div class="hero-note">
                <span class="pulse-dot"></span>
                <span>摄像头画面与关键点仅在当前设备处理，记录保存在本机</span>
              </div>
            </div>
            <div v-tilt="5" class="hero-visual">
              <div class="visual-glow"></div>
              <div class="pine-illustration">
                <PineLogo :size="196" class="pine-hero-svg" />
                <span class="pine-ring ring-one"></span>
                <span class="pine-ring ring-two"></span>
              </div>
              <div class="visual-caption">坐得稳，学得久</div>
            </div>
          </div>

          <div class="section-heading">
            <div><span class="eyebrow">CORE ALGORITHM</span><h2>核心检测能力</h2></div>
            <span class="heading-mark">01 / 03</span>
          </div>
          <div class="feature-grid">
            <article class="feature-card feature-primary">
              <span class="feature-icon">⌖</span>
              <h3>8 秒个体校准</h3>
              <p>采集中位数与稳定性校验，自动建立头肩相对几何基线，消除身高与摄像头距离差异。</p>
              <button @click="goMonitor">立即校准 <span>↗</span></button>
            </article>
            <article class="feature-card">
              <span class="feature-icon">⌁</span>
              <h3>7 通道防抖判断</h3>
              <p>融合头部俯仰、歪头、头颈压缩、高低肩、手托脸与时间窗防抖，短暂动作不误报。</p>
              <button @click="goMonitor">查看实时通道 <span>↗</span></button>
            </article>
            <article class="feature-card">
              <span class="feature-icon">◌</span>
              <h3>本地识别与隐私保护</h3>
              <p>浏览器本地运行 Pose Landmarker，画面不上传服务器，并支持本地历史统计。</p>
              <button @click="setView('history')">打开历史趋势 <span>↗</span></button>
            </article>
          </div>
        </section>

        <section v-else-if="activeView === 'monitor'" key="monitor" class="view monitor-view">
          <header class="page-head">
            <div>
              <h1><Split :text="monitorHeading" :stagger="45" /></h1>
              <p v-if="monitor.phase.value === 'idle'" class="page-sub">
                通过摄像头在本机识别头部与肩膀的位置，偏离你的参考坐姿时给出提醒。画面不会上传，也不会保存。
              </p>
            </div>
          </header>

          <div v-if="monitor.error.value" class="error-banner">
            <span>!</span>
            <div>
              <strong>暂时无法开始</strong>
              <p>{{ monitor.error.value }}</p>
            </div>
          </div>

          <section class="monitor-layout">
            <Monitor />

            <aside class="session-panel">
              <div class="panel-kicker">
                <span>当前状态</span>
                <span v-if="monitor.running.value" class="live-chip"><i class="status-dot on" />监测中</span>
              </div>

              <div class="state-block">
                <div class="state-symbol" :class="monitor.stateColor.value">
                  <span v-if="monitor.displayState.value === 'normal' && monitor.phase.value === 'monitoring'">✓</span>
                  <span v-else-if="monitor.phase.value === 'paused'">⏸</span>
                  <span v-else>⌖</span>
                </div>
                <div>
                  <h2 class="state-title">{{ monitor.stateLabel.value }}</h2>
                  <p class="state-description">{{ statusDescription }}</p>
                </div>
              </div>

              <div class="session-time">
                <span>本次有效监测</span>
                <strong>{{ clock(monitor.elapsed.value) }}</strong>
              </div>

              <p v-if="monitor.phase.value === 'calibrating'" class="sample-note">
                已收集 {{ monitor.calibrationSamples.value }} 个有效样本
              </p>
              <div v-else-if="monitor.phase.value === 'ready'" class="setup-note">
                <p>让鼻子、双耳与双肩进入画面，舒适地坐好后开始校准。</p>
              </div>
              <div v-else-if="monitor.running.value" class="signal-line">
                <span class="status-dot" :class="{ on: monitor.displayQuality.value >= 0.55 }" />
                {{ monitor.displayQuality.value >= 0.55 ? '关键点清晰' : '等待清晰画面' }}
                <span>正面参考</span>
              </div>

              <details v-if="monitor.running.value" class="channel-details">
                <summary>检测详情</summary>
                <p v-if="monitor.phase.value === 'monitoring'">
                  识别模型：{{ monitor.engine.value || 'Lite' }}
                  <template v-if="monitor.performanceStats.value.samples">
                    · 推理 p50 {{ monitor.performanceStats.value.p50Ms }}ms / p95 {{ monitor.performanceStats.value.p95Ms }}ms
                  </template>
                </p>
                <p v-if="monitor.phase.value === 'monitoring' && monitor.postureCoverage.value">
                  {{ monitor.postureCoverage.value }}
                </p>
                <ul v-if="monitor.phase.value === 'monitoring' && channelDetails.length">
                  <li v-for="item in channelDetails" :key="item.label">
                    <span>{{ item.label }}</span>
                    <strong :class="item.status">
                      {{ item.text }}
                      <small v-if="item.score !== null"> · 点位分数 {{ item.score.toFixed(2) }}</small>
                    </strong>
                  </li>
                </ul>
                <p v-if="monitor.phase.value === 'monitoring' && channelDetails.length">
                  点位分数来自模型可见度/存在度，不表示姿态判断正确率。提醒按综合规则判断。
                </p>
              </details>

              <button
                v-if="monitor.phase.value === 'ready'"
                class="filled-button state calibration-button"
                @click="monitor.beginCalibration()"
              >
                开始 8 秒校准
              </button>
              <button
                v-if="monitor.phase.value === 'monitoring'"
                class="recalibrate-button state"
                @click="monitor.beginCalibration()"
              >
                <span>重新校准</span>
                <span class="recal-arrow">›</span>
              </button>
            </aside>
          </section>

          <article class="settings-strip">
            <div class="settings-group">
              <span class="card-label">灵敏度</span>
              <div class="chip-row">
                <button
                  v-for="item in [{ label: '柔和', value: 0.8 }, { label: '标准', value: 1 }, { label: '灵敏', value: 1.2 }]"
                  :key="item.value"
                  class="chip-btn"
                  :class="{ active: monitor.settings.value.sensitivity === item.value }"
                  @click="monitor.updateSettings({ sensitivity: item.value })"
                >
                  {{ item.label }}
                </button>
              </div>
            </div>
            <div class="settings-group">
              <span class="card-label">保持触发时长</span>
              <div class="chip-row">
                <button
                  v-for="sec in [4, 6, 10]"
                  :key="sec"
                  class="chip-btn"
                  :class="{ active: monitor.settings.value.holdSeconds === sec }"
                  @click="monitor.updateSettings({ holdSeconds: sec })"
                >
                  {{ sec }} 秒
                </button>
              </div>
            </div>
            <div class="settings-group">
              <span class="card-label">提醒冷却</span>
              <div class="chip-row">
                <button
                  v-for="sec in [30, 60, 90]"
                  :key="sec"
                  class="chip-btn"
                  :class="{ active: monitor.settings.value.cooldownSeconds === sec }"
                  @click="monitor.updateSettings({ cooldownSeconds: sec })"
                >
                  {{ sec }} 秒
                </button>
              </div>
            </div>
            <div class="settings-group">
              <span class="card-label">辅助选项</span>
              <div class="chip-row">
                <button
                  class="chip-btn"
                  :class="{ active: monitor.settings.value.showSkeleton }"
                  @click="monitor.updateSettings({ showSkeleton: !monitor.settings.value.showSkeleton })"
                >
                  骨架叠加
                </button>
                <button
                  class="chip-btn"
                  :class="{ active: monitor.settings.value.soundEnabled }"
                  @click="monitor.updateSettings({ soundEnabled: !monitor.settings.value.soundEnabled })"
                >
                  提示音
                </button>
                <button
                  v-if="monitor.profiles.value.length"
                  class="chip-btn danger-chip"
                  @click="monitor.resetProfiles()"
                >
                  清除校准
                </button>
              </div>
            </div>
          </article>

          <section v-if="monitor.phase.value === 'idle'" class="how-section">
            <div class="section-title-row"><h2>使用方法</h2></div>
            <ol class="how-steps">
              <li><span class="step-number">1</span><div><h3>校准参考坐姿</h3><p>按平时舒适的姿势坐好并点击校准，软件会记录你在当前机位下的基准。</p></div></li>
              <li><span class="step-number">2</span><div><h3>正常工作</h3><p>坐姿持续偏离基准超过设定时间才会提醒，短暂的动作不会打扰你。</p></div></li>
              <li><span class="step-number">3</span><div><h3>查看记录</h3><p>在历史页查看每天的坐姿占比、提醒次数和趋势。</p></div></li>
            </ol>
          </section>
          <p class="closing-note">看不清、离座和暂停的时间不计入有效监测。</p>
        </section>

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