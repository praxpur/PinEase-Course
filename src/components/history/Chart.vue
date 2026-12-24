<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps({
  stats: { type: Array, required: true },
  variant: { type: String, default: 'time' },
  dark: { type: Boolean, default: false },
})

const element = ref(null)
let chart = null
let observer = null

function render() {
  if (!chart) return

  // 读取当前主题下的 --chart-* 变量
  const styles = getComputedStyle(document.documentElement)
  const color = (name) => styles.getPropertyValue('--chart-' + name).trim()
  const options = {
    animation: true,
    animationDuration: 500,
    textStyle: { fontFamily: "'DM Sans', 'Noto Sans SC', sans-serif", fontSize: 12, color: color('text') },
    tooltip: {
      trigger: 'axis',
      backgroundColor: color('surface'),
      borderColor: color('border'),
      padding: 12,
      textStyle: { color: color('text'), fontSize: 12 },
    },
    grid: { left: 40, right: 12, top: 22, bottom: 30 },
    xAxis: {
      type: 'category',
      data: props.stats.map((s) => s.date.slice(5).replace('-', '/')),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { margin: 14, color: color('text') },
    },
    yAxis: {
      type: 'value',
      max: props.variant === 'ratio' ? 100 : undefined,
      axisLabel: { color: color('text'), formatter: props.variant === 'ratio' ? '{value}%' : '{value}分' },
      splitLine: { lineStyle: { color: color('grid'), type: 'dashed' } },
    },
    series:
      // ratio 模式画良好坐姿占比折线图；其余模式画参考/偏离时长堆叠柱状图
      props.variant === 'ratio'
        ? [
            {
              name: '良好占比',
              type: 'line',
              smooth: 0.2,
              connectNulls: false,
              data: props.stats.map((s) => (s.ratio === null ? null : Math.round(s.ratio * 100))),
              symbolSize: 6,
              lineStyle: { color: color('line'), width: 2 },
              itemStyle: { color: color('line') },
              // ECharts 不支持 color-mix()，配合纯色变量用 opacity 控制面积透明度
              areaStyle: { color: color('area'), opacity: 0.22 },
            },
          ]
        : [
            {
              name: '参考坐姿',
              type: 'bar',
              stack: 'time',
              barMaxWidth: 28,
              itemStyle: { color: color('good'), borderRadius: [0, 0, 3, 3] },
              data: props.stats.map((s) => Number((s.goodSeconds / 60).toFixed(1))),
            },
            {
              name: '偏离参考',
              type: 'bar',
              stack: 'time',
              barMaxWidth: 28,
              itemStyle: { color: color('bad'), borderRadius: [4, 4, 0, 0] },
              data: props.stats.map((s) => Number((s.badSeconds / 60).toFixed(1))),
            },
          ],
  }
  // 表示不合并旧配置，切换图表类型或主题时彻底重绘
  chart.setOption(options, true)
}

// 数据、图表类型或主题变化时重绘
watch(() => [props.stats, props.variant, props.dark], render, { deep: true, flush: 'post' })

onMounted(() => {
  if (!element.value) return
  chart = init(element.value)
  render()
  // 监听容器尺寸变化，自动适配图表宽高
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(element.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
})
</script>

<template>
  <div ref="element" class="trend-chart" />
</template>
