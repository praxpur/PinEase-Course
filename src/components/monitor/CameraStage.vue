<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMonitor } from '../../lib/useMonitor.js'
import { isMobileDevice } from '../../lib/vision.js'
import PostureIllustration from './Illustration.vue'

const monitor = useMonitor()
const video = ref(null)
const canvas = ref(null)
const isMobile = isMobileDevice()
const isPortraitVideo = computed(() => monitor.frameHeight.value > monitor.frameWidth.value)

// 是否正在显示摄像头预览
const hasPreview = computed(() => !!monitor.stream.value && monitor.settings.value.showPreview)
// 左上角 HUD 状态胶囊文案
const statusText = computed(() => {
  if (monitor.phase.value === 'paused') return '监测已暂停'
  if (monitor.busy.value) return '正在准备…'
  if (monitor.phase.value === 'calibrating') return '正在校准'
  if (monitor.phase.value === 'ready') return '等待校准'
  if (monitor.phase.value === 'monitoring') return monitor.stateLabel.value
  return '摄像头未开启'
})

// MediaPipe 姿态关键点连线关系：双肩、双臂及耳-肩连线
const connections = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [7, 11],
  [8, 12],
]
const drawnJoints = [0, 7, 8, 11, 12, 13, 14, 15, 16]
const ENTER_SCORE = isMobile ? 0.4 : 0.45
const KEEP_SCORE = isMobile ? 0.25 : 0.3
const HOLD_MS = 180
const FADE_END_MS = 480

let resizeObserver = null
let fadeTimer = null
let smoothedPoints = new Map()
let lastSize = { width: 0, height: 0, dpr: 1 }

function clearFadeTimer() {
  if (fadeTimer !== null) {
    window.clearTimeout(fadeTimer)
    fadeTimer = null
  }
}

function resetSkeleton() {
  clearFadeTimer()
  smoothedPoints = new Map()
}

function pointScore(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return 0
  return Math.min(p.visibility ?? 1, p.presence ?? 1)
}

function updateSmoothedPoints(points, now) {
  for (const i of drawnJoints) {
    const raw = points[i]
    const prev = smoothedPoints.get(i)
    const score = pointScore(raw)
    const threshold = prev ? KEEP_SCORE : ENTER_SCORE
    if (raw && score >= threshold) {
      if (prev) {
        const dist = Math.hypot(raw.x - prev.x, raw.y - prev.y)
        // 静止时强平滑抑制抖动，快速移动时提高响应避免拖影
        const alpha = dist < 0.008 ? 0.28 : dist < 0.03 ? 0.5 : 0.78
        smoothedPoints.set(i, {
          x: prev.x + alpha * (raw.x - prev.x),
          y: prev.y + alpha * (raw.y - prev.y),
          score,
          lastSeenAt: now,
        })
      } else {
        smoothedPoints.set(i, { x: raw.x, y: raw.y, score, lastSeenAt: now })
      }
    } else if (prev && now - prev.lastSeenAt > FADE_END_MS) {
      smoothedPoints.delete(i)
    }
  }
}

// 把全局视频流绑定到 <video> 并尝试播放（避免重复赋值 srcObject 重置移动端视频管线）
async function attach() {
  if (!video.value) return
  if (video.value.srcObject !== monitor.stream.value) {
    video.value.srcObject = monitor.stream.value
  }
  if (!monitor.stream.value) {
    resetSkeleton()
    draw()
    return
  }
  if (video.value.paused) {
    try {
      await video.value.play()
    } catch {
      // 等待挂载后播放
    }
  }
}

// 同步视频原始分辨率并重绘骨架层
function updateVideoSize() {
  const source = video.value
  if (!source?.videoWidth || !source.videoHeight) return
  monitor.updateVideoSize(source.videoWidth, source.videoHeight)
  draw()
}

// 按 contain 比例在覆盖层 <canvas> 上绘制平滑、无闪烁的姿态骨架与关键点
function draw(fromLandmarkUpdate = false) {
  const target = canvas.value
  if (!target) return
  const rect = target.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const nextW = Math.max(1, Math.round(rect.width * dpr))
  const nextH = Math.max(1, Math.round(rect.height * dpr))
  // 仅在画布尺寸真正变化时才重设 width/height，避免每帧重建位图导致移动端闪烁
  if (target.width !== nextW || target.height !== nextH || lastSize.dpr !== dpr) {
    target.width = nextW
    target.height = nextH
    lastSize = { width: nextW, height: nextH, dpr }
  }

  const ctx = target.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, rect.width, rect.height)

  if (!hasPreview.value || !monitor.settings.value.showSkeleton) {
    resetSkeleton()
    return
  }

  const now = performance.now()
  if (fromLandmarkUpdate) {
    updateSmoothedPoints(monitor.landmarks.value, now)
  }

  // 删除已彻底过期的点，避免离座后残留
  let hasStalePoints = false
  for (const [i, pt] of smoothedPoints) {
    const age = now - pt.lastSeenAt
    if (age > FADE_END_MS) {
      smoothedPoints.delete(i)
    } else if (age > HOLD_MS) {
      hasStalePoints = true
    }
  }

  clearFadeTimer()
  if (hasStalePoints || (smoothedPoints.size > 0 && monitor.landmarks.value.length === 0)) {
    fadeTimer = window.setTimeout(() => {
      fadeTimer = null
      draw(false)
    }, 80)
  }
  if (!smoothedPoints.size) return

  const frameW = video.value?.videoWidth || monitor.frameWidth.value
  const frameH = video.value?.videoHeight || monitor.frameHeight.value
  if (!frameW || !frameH) return

  // 计算视频在画布中的实际显示区域与居中偏移
  const scale = Math.min(rect.width / frameW, rect.height / frameH)
  const w = frameW * scale
  const h = frameH * scale
  const ox = (rect.width - w) / 2
  const oy = (rect.height - h) / 2

  const isBad = monitor.state.value === 'bad'
  const baseStroke = isBad ? '#ffc46b' : '#ffffff'
  const alphaFor = (pt) => {
    const age = now - pt.lastSeenAt
    if (age <= HOLD_MS) return 1
    return Math.max(0, 1 - (age - HOLD_MS) / (FADE_END_MS - HOLD_MS))
  }

  ctx.lineWidth = isMobile ? 2.5 : 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)'
  ctx.shadowBlur = 4

  // 骨架连线
  for (const [from, to] of connections) {
    const a = smoothedPoints.get(from)
    const b = smoothedPoints.get(to)
    if (!a || !b) continue
    const alpha = Math.min(alphaFor(a), alphaFor(b))
    if (alpha <= 0.02) continue
    ctx.globalAlpha = alpha
    ctx.strokeStyle = baseStroke
    ctx.beginPath()
    ctx.moveTo(ox + a.x * w, oy + a.y * h)
    ctx.lineTo(ox + b.x * w, oy + b.y * h)
    ctx.stroke()
  }

  // 画关键点
  ctx.fillStyle = baseStroke
  for (const i of drawnJoints) {
    const p = smoothedPoints.get(i)
    if (!p) continue
    const alpha = alphaFor(p)
    if (alpha <= 0.02) continue
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.arc(ox + p.x * w, oy + p.y * h, isMobile ? 3.5 : 3, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
}

watch(() => monitor.stream.value, attach)
watch(
  () => monitor.landmarks.value,
  () => draw(true),
)
watch(
  () => [
    monitor.settings.value.showSkeleton,
    monitor.settings.value.showPreview,
    monitor.state.value,
    monitor.frameWidth.value,
    monitor.frameHeight.value,
  ],
  () => draw(false),
)

onMounted(() => {
  if (video.value) monitor.bindCameraPreview(video.value)
  void attach()
  if (canvas.value) {
    resizeObserver = new ResizeObserver(() => draw(false))
    resizeObserver.observe(canvas.value)
  }
  window.addEventListener('resize', updateVideoSize)
  window.addEventListener('orientationchange', updateVideoSize)
})

onBeforeUnmount(() => {
  resetSkeleton()
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateVideoSize)
  window.removeEventListener('orientationchange', updateVideoSize)
  if (video.value) video.value.srcObject = null
  monitor.bindCameraPreview(null)
})
</script>

<template>
    <div class="camera-panel" :class="[{ 'has-video': hasPreview }, monitor.running.value && monitor.stateColor.value ? 'tone-' + monitor.stateColor.value : '']">
    <div class="camera-stage" :class="{ 'portrait-video': hasPreview && isPortraitVideo }">
      <!-- 摄像头预览与骨架叠加 -->
      <video
        ref="video"
        autoplay
        muted
        playsinline
        webkit-playsinline
        :class="{ 'camera-preview-hidden': !hasPreview }"
        @loadedmetadata="updateVideoSize"
        @resize="updateVideoSize"
      />
      <canvas ref="canvas" :class="{ invisible: !hasPreview }" />

      <!-- 未显示画面时的占位 -->
      <div v-if="!hasPreview" class="camera-placeholder">
        <PostureIllustration v-if="!monitor.stream.value && monitor.phase.value !== 'paused'" />
        <p v-else>{{ monitor.phase.value === 'paused' ? '监测已暂停，摄像头已关闭' : '画面已隐藏，监测仍在进行' }}</p>
      </div>

      <!-- 顶部 HUD -->
      <div class="hud-top">
        <span class="hud-pill hud-status">
          <span class="status-dot" :class="{ on: monitor.running.value }" />
          {{ statusText }}
        </span>
        <div class="hud-tools">
          <button
            v-if="monitor.stream.value"
            type="button"
            class="hud-pill"
            @click="monitor.updateSettings({ showPreview: !monitor.settings.value.showPreview })"
          >
            {{ monitor.settings.value.showPreview ? '隐藏画面' : '显示画面' }}
          </button>
        </div>
      </div>

      <div v-if="monitor.phase.value === 'loading'" class="camera-loading">
        <span class="loader" />
        <span role="status">{{ monitor.loadingStatus.value }}</span>
      </div>

      <!-- 基线校准倒计时 -->
      <div v-if="monitor.phase.value === 'calibrating'" class="calibration-overlay">
        <span class="calibration-count">{{ Math.max(0, Math.ceil((100 - monitor.calibrationProgress.value) / 12.5)) }}</span>
        <p>保持舒适的坐姿，不要移动</p>
        <div class="calibration-track">
          <i :style="{ width: monitor.calibrationProgress.value + '%' }" />
        </div>
      </div>

      <span v-if="!monitor.running.value && monitor.phase.value !== 'paused'" class="stage-privacy">
        画面只在本机处理
      </span>

      <!-- 底部操作栏 -->
      <div class="hud-bottom">
        <p v-if="!monitor.stream.value && monitor.phase.value === 'idle'" class="stage-caption">
          正面机位：头部与双肩完整入镜
        </p>
        <div v-if="monitor.phase.value === 'idle' && !monitor.busy.value" class="hud-actions">
          <button type="button" class="stage-button stage-cta" @click="monitor.startCamera()">开始监测</button>
        </div>
        <div v-else-if="monitor.running.value || monitor.phase.value === 'paused' || monitor.busy.value" class="hud-actions">
          <button
            v-if="!monitor.busy.value"
            type="button"
            class="stage-button"
            :class="{ 'stage-cta': monitor.phase.value === 'paused' }"
            @click="monitor.phase.value === 'paused' ? monitor.resume() : monitor.pause()"
          >
            {{ monitor.phase.value === 'paused' ? '继续监测' : '暂停监测' }}
          </button>
          <button type="button" class="stage-button stage-danger" @click="monitor.endSession()">
            {{ monitor.busy.value ? '取消启动' : '结束监测' }}
          </button>
        </div>
      </div>
    </div>
  </div>
    
</template>
