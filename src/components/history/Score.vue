<script setup>
import { computed } from 'vue'

const props = defineProps({
  value: { type: Number, default: null },
  grade: { type: String, default: null },
  label: { type: String, default: '健康评分' },
})

const radius = 52
// 圆环周长，用于按分数比例计算 SVG 进度弧长度
const circumference = 2 * Math.PI * radius
// 限制分数在 0~100 区间，无数据时归 0
const progress = computed(() => (props.value === null ? 0 : Math.max(0, Math.min(100, props.value))))
// 根据分数段映射环形配色状态
const tone = computed(() => (props.value === null ? 'empty' : props.value >= 85 ? 'good' : props.value >= 70 ? 'steady' : 'warn'))
</script>

<template>
  <div class="score-ring" :class="'tone-' + tone">
    <svg viewBox="0 0 120 120">
      <!-- 背景底环 -->
      <circle class="ring-track" cx="60" cy="60" :r="radius" />
      <!-- 进度弧：实线长度 = 占比 * 周长，间隔 = 整圈周长 -->
      <circle
        class="ring-bar"
        cx="60"
        cy="60"
        :r="radius"
        :stroke-dasharray="`${(progress / 100) * circumference} ${circumference}`"
      />
    </svg>
    <!-- 圆环中心分数与等级文案 -->
    <div class="score-ring-center">
      <strong>{{ value === null ? '—' : value }}</strong>
      <span>{{ value === null ? label : grade || label }}</span>
    </div>
  </div>
</template>
