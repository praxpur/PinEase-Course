<script setup>
import Split from '../components/effects/Split.vue'
import Scramble from '../components/effects/Scramble.vue'

defineProps({
  initialDelay: { type: Number, default: 0 },
})

const emit = defineEmits(['go-monitor', 'go-history'])
</script>

<template>
  <section class="view home-view">
    <header class="page-head home-page-head">
      <div>
        <h1><Split text="青松坐姿" :delay="initialDelay + 140" :stagger="60" /></h1>
      </div>
    </header>

    <div class="hero-grid">
      <div class="hero-copy">
        <p class="hero-slogan">
          <Scramble text="POSTURE × FOCUS" :delay="initialDelay + 360" />
        </p>
        <p class="hero-desc">面向大学生自习场景的轻量坐姿提醒工具。通过本地摄像头与 MediaPipe 关键点识别，建立 8 秒个人坐姿基线，持续偏离时轻声提醒。</p>
        <div class="hero-actions">
          <button class="filled-button state" @click="emit('go-monitor')"><span>开始监测</span><b>→</b></button>
          <button class="text-button" @click="emit('go-history')">查看我的记录 <span>↗</span></button>
        </div>
        <div class="hero-note">
          <span class="pulse-dot"></span>
          <span>摄像头画面与关键点仅在当前设备处理，记录保存在本机</span>
        </div>
      </div>
    </div>

    <div class="section-heading">
      <div><span class="eyebrow">CORE ALGORITHM</span><h2>核心检测能力</h2></div>
    </div>
    <div class="feature-grid">
      <article class="feature-card feature-primary">
        <h3>8 秒个体校准</h3>
        <p>采集中位数与稳定性校验，自动建立头肩相对几何基线，消除身高与摄像头距离差异。</p>
        <button @click="emit('go-monitor')">立即校准 <span>↗</span></button>
      </article>
      <article class="feature-card">
        <h3>7 通道防抖判断</h3>
        <p>融合头部俯仰、歪头、头颈压缩、高低肩、手托脸与时间窗防抖，短暂动作不误报。</p>
        <button @click="emit('go-monitor')">查看实时通道 <span>↗</span></button>
      </article>
      <article class="feature-card">
        <h3>本地识别与隐私保护</h3>
        <p>浏览器本地运行 Pose Landmarker，画面不上传服务器，并支持本地历史统计。</p>
        <button @click="emit('go-history')">打开历史趋势 <span>↗</span></button>
      </article>
    </div>
  </section>
</template>
