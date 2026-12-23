<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMonitor } from '../../lib/useMonitor.js'
import PostureIllustration from './Illustration.vue'

const monitor = useMonitor()
const video = ref(null)
const canvas = ref(null)

// 是否正在显示摄像头预览（需要已打开视频流且开启“显示画面”）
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
let resizeObserver = null

// 把全局视频流绑定到 <video> 并尝试播放
async function attach() {
  if (!video.value) return
  video.value.srcObject = monitor.stream.value
  if (monitor.stream.value) {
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

// 按 contain 比例在覆盖层 <canvas> 上绘制姿态骨架与关键点
function draw() {
  const target = canvas.value
  if (!target) return
  const rect = target.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  target.width = Math.round(rect.width * dpr)
  target.height = Math.round(rect.height * dpr)
  const ctx = target.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, rect.width, rect.height)
  if (!hasPreview.value || !monitor.settings.value.showSkeleton) return

  // 计算视频在画布中的实际显示区域与居中偏移（与 object-fit: contain 对齐）
  const points = monitor.landmarks.value
  const scale = Math.min(rect.width / monitor.frameWidth.value, rect.height / monitor.frameHeight.value)
  const w = monitor.frameWidth.value * scale
  const h = monitor.frameHeight.value * scale
  const ox = (rect.width - w) / 2
  const oy = (rect.height - h) / 2

  // 叠加在真实画面上，正常用白色、偏离时用亮橙色保证对比度
  const isBad = monitor.state.value === 'bad'
  ctx.strokeStyle = isBad ? '#ffc46b' : '#ffffff'
  ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 2

  // 画骨架连线（过滤可见度低于 0.55 的点位）
  for (const [from, to] of connections) {
    const a = points[from]
    const b = points[to]
    if (!a || !b || (a.visibility ?? 1) < 0.55 || (b.visibility ?? 1) < 0.55) continue
    ctx.beginPath()
    ctx.moveTo(ox + a.x * w, oy + a.y * h)
    ctx.lineTo(ox + b.x * w, oy + b.y * h)
    ctx.stroke()
  }

  // 画关键点圆点（鼻、双耳、双肩、双肘、双腕）
  for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16]) {
    const p = points[i]
    if (!p || (p.visibility ?? 1) < 0.55) continue
    ctx.beginPath()
    ctx.arc(ox + p.x * w, oy + p.y * h, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

watch(() => monitor.stream.value, attach)
watch(
  () => [monitor.landmarks.value, monitor.settings.value.showSkeleton, monitor.settings.value.showPreview, monitor.state.value],
  draw,
)

onMounted(() => {
  // 向监测状态机注册预览 <video> 元素，并监听容器与窗口尺寸变化
  if (video.value) monitor.bindCameraPreview(video.value)
  void attach()
  if (canvas.value) {
    resizeObserver = new ResizeObserver(draw)
    resizeObserver.observe(canvas.value)
  }
  window.addEventListener('resize', updateVideoSize)
  window.addEventListener('orientationchange', updateVideoSize)
})

onBeforeUnmount(() => {
  // 卸载时断开视频引用与监听，避免残留
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateVideoSize)
  window.removeEventListener('orientationchange', updateVideoSize)
  if (video.value) video.value.srcObject = null
  monitor.bindCameraPreview(null)
})
</script>

<template>
    <div class="camera-panel" :class="[{ 'has-video': hasPreview }, monitor.running.value && monitor.stateColor.value ? 'tone-' + monitor.stateColor.value : '']">
    <div class="camera-stage">
      <!-- 摄像头预览与骨架叠加画布（muted 配合 autoplay 满足自动播放策略） -->
      <video
        ref="video"
        autoplay
        muted
        playsinline
        :class="{ 'camera-preview-hidden': !hasPreview }"
        @loadedmetadata="updateVideoSize"
      />
      <canvas ref="canvas" :class="{ invisible: !hasPreview }" />

      <!-- 未显示画面时的占位示意或文字提示 -->
      <div v-if="!hasPreview" class="camera-placeholder">
        <PostureIllustration v-if="!monitor.stream.value && monitor.phase.value !== 'paused'" />
        <p v-else>{{ monitor.phase.value === 'paused' ? '监测已暂停，摄像头已关闭' : '画面已隐藏，监测仍在进行' }}</p>
      </div>

      <!-- 顶部 HUD：状态胶囊 + 显示/隐藏画面开关 -->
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
        <span>正在准备摄像头与本地识别…</span>
      </div>

      <!-- 8 秒基线校准倒计时遮罩 -->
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

      <!-- 底部操作栏：开始 / 暂停 / 继续 / 结束监测 -->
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