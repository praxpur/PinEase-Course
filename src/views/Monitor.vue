<script setup>
import { computed } from 'vue'
import Monitor from '../components/monitor/CameraStage.vue'
import Split from '../components/effects/Split.vue'
import { clock } from '../lib/format.js'
import { useMonitor } from '../lib/useMonitor.js'

const monitor = useMonitor()

const monitorHeading = computed(() => {
  const p = monitor.phase.value
  if (p === 'paused') return '检测已暂停'
  if (p === 'ready') return '准备校准'
  if (p === 'calibrating') return '正在校准参考坐姿'
  if (p === 'loading') return '准备中'
  return '坐姿检测'
})

const statusDescription = computed(() => {
  const p = monitor.phase.value
  if (p === 'idle') return '先用几秒钟建立参考坐姿，之后坐姿持续偏离时才会提醒。'
  if (p === 'loading') return '首次使用需要下载识别资源，准备好后再开启摄像头。画面只在本机处理。'
  if (p === 'calibrating') return '保持舒适坐姿，让鼻子、双耳与双肩稳定入镜。'
  if (p === 'paused') return '摄像头已关闭，点击“继续监测”恢复。'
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

const channelDetails = computed(() => {
  if (!monitor.displayChannels.value) return []
  return Object.entries(monitor.displayChannels.value).map(([key, result]) => ({
    label: channelLabels[key] || key,
    status: result.status,
    text: key === 'faceSupport' && result.status === 'bad' ? '手靠近下半脸' : channelStatusText[result.status],
    score: result.landmarkScore,
  }))
})
</script>

<template>
  <section class="view monitor-view">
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
</template>
