<script setup>
import { computed, defineAsyncComponent, h, ref, watch } from 'vue'
import { useMonitor } from '../lib/useMonitor.js'
import { computeHealthScore, csvSummary, dailyStats, dateLabel, downloadFile, duration, localDay, shortTime } from '../lib/format.js'
import ScoreRing from '../components/history/Score.vue'
import SplitText from '../components/effects/Split.vue'

// 图表单独加载，弱网下也可以先查看统计、记录和导出按钮。
const TrendChart = defineAsyncComponent({
  loader: () => import('../components/history/Chart.vue'),
  loadingComponent: () => h('p', { role: 'status' }, '正在加载趋势图…'),
  errorComponent: () => h('p', { role: 'alert' }, '趋势图加载失败，请刷新重试。'),
})

defineProps({
  dark: { type: Boolean, default: false },
})

const emit = defineEmits(['go-monitor'])

const monitor = useMonitor()
const days = ref(7)
const details = ref(null)
const visibleCount = ref(30)
const showAllDays = ref(false)

// 切换统计周期时重置分页和展开状态
watch(days, () => {
  visibleCount.value = 30
  showAllDays.value = false
})

const source = computed(() => monitor.records.value)
// 按天切片聚合后的统计数组
const stats = computed(() => dailyStats(source.value, days.value))

// 当前周期总览指标与健康评分
const summary = computed(() => {
  const effective = stats.value.reduce((sum, s) => sum + s.effectiveSeconds, 0)
  const good = stats.value.reduce((sum, s) => sum + s.goodSeconds, 0)
  const bad = stats.value.reduce((sum, s) => sum + s.badSeconds, 0)
  const reminders = stats.value.reduce((sum, s) => sum + s.reminders, 0)
  const { score, grade } = computeHealthScore(good, bad, reminders)
  return {
    effective,
    ratio: effective ? Math.round((good / effective) * 100) : null,
    reminders,
    activeDays: stats.value.filter((s) => s.effectiveSeconds > 0).length,
    score,
    grade,
  }
})

// 每日热力图格子数据
const heatCells = computed(() =>
  stats.value.map((day) => {
    const percent = day.ratio === null ? null : Math.round(day.ratio * 100)
    const level = day.effectiveSeconds <= 0 || percent === null ? 0 : percent < 50 ? 1 : percent < 70 ? 2 : percent < 85 ? 3 : 4
    const label = dateLabel(day.date)
    const text =
      level === 0
        ? `${label}：没有有效监测`
        : `${label}：参考坐姿 ${percent}%，有效监测 ${duration(day.effectiveSeconds)}，提醒 ${day.reminders} 次`
    return { date: day.date, day: String(Number(day.date.split('-')[2])), level, text }
  }),
)

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
// 每日明细表行数据
const dayRows = computed(() => {
  const peak = Math.max(...stats.value.map((d) => d.goodSeconds + d.badSeconds), 1)
  return stats.value
    .map((day) => {
      const percent = day.ratio === null ? null : Math.round(day.ratio * 100)
      const tone = day.effectiveSeconds <= 0 || percent === null ? 'empty' : percent >= 85 ? 'good' : percent >= 70 ? 'steady' : 'warn'
      return {
        date: day.date,
        label: dateLabel(day.date),
        weekday: WEEKDAYS[new Date(`${day.date}T00:00:00`).getDay()],
        goodMinutes: Math.round(day.goodSeconds / 60),
        badMinutes: Math.round(day.badSeconds / 60),
        effective: day.effectiveSeconds,
        goodWidth: (day.goodSeconds / peak) * 100,
        badWidth: (day.badSeconds / peak) * 100,
        percent,
        tone,
        reminders: day.reminders,
        grade: day.grade ?? null,
      }
    })
    .reverse()
})

const visibleDayRows = computed(() => (showAllDays.value ? dayRows.value : dayRows.value.slice(0, 7)))

// 只筛选出与当前时间周期有交集的监测会话
const filteredRecords = computed(() => {
  const first = stats.value[0]?.date ?? localDay()
  const last = stats.value[stats.value.length - 1]?.date ?? localDay()
  return source.value.filter((s) => (s.segments || []).some((seg) => localDay(seg.endedAt) >= first && localDay(seg.startedAt) <= last))
})

const visibleRecords = computed(() => filteredRecords.value.slice(0, visibleCount.value))

// 导出CSV
function exportCSV() {
  downloadFile(`PinEase-summary-${days.value}d-${localDay()}.csv`, csvSummary(source.value, days.value), 'text/csv;charset=utf-8')
}
</script>

<template>
  <section class="view history-view">
    <header class="page-head">
      <div>
        <h1><SplitText text="历史记录" :stagger="50" /></h1>
        <p class="page-sub">每天的坐姿占比、提醒次数和每一段监测的详情。</p>
      </div>
      <div class="history-head-actions">
        <button class="outlined-button state" :disabled="!source.length" @click="exportCSV">导出最近 {{ days }} 天</button>
        <button v-if="source.length" class="text-button danger" @click="monitor.clearHistory()">清空记录</button>
      </div>
    </header>

    <!-- 周期切换 -->
    <div class="history-toolbar">
      <div class="segmented">
        <button
          v-for="range in [7, 30]"
          :key="range"
          :class="{ selected: days === range }"
          @click="days = range"
        >
          最近 {{ range }} 天
        </button>
      </div>
    </div>

    <!-- 周期健康评分与核心汇总指标 -->
    <section class="summary-band compact">
      <ScoreRing :value="summary.score" :grade="summary.grade" label="周期评分" />
      <div class="summary-metrics">
        <div>
          <span class="metric-label">有效监测</span>
          <strong>{{ duration(summary.effective) }}</strong>
        </div>
        <div>
          <span class="metric-label">参考坐姿占比</span>
          <strong>{{ summary.ratio === null ? '—' : summary.ratio }}<small v-if="summary.ratio !== null">%</small></strong>
        </div>
        <div>
          <span class="metric-label">提醒次数</span>
          <strong>{{ summary.reminders }}<small> 次</small></strong>
        </div>
        <div>
          <span class="metric-label">有记录的天数</span>
          <strong>{{ summary.activeDays }}<small> 天</small></strong>
        </div>
      </div>
    </section>

    <!-- 每日坐姿节奏热力图 -->
    <section class="heat-panel">
      <div class="heat-head">
        <h2>每日坐姿节奏</h2>
        <span class="heat-legend">
          <span>偏离多</span><i class="heat-warn" /><i /><i /><i /><span>参考坐姿多</span>
        </span>
      </div>
      <div class="heat-grid">
        <div v-for="(cell, index) in heatCells" :key="cell.date" class="heat-cell">
          <div class="heat-block" :class="'level-' + cell.level" :title="cell.text" />
          <small>{{ days === 7 || index % 5 === 0 ? cell.day : '' }}</small>
        </div>
      </div>
    </section>

    <!-- ECharts 双图 -->
    <section class="chart-grid">
      <div class="chart-panel">
        <div class="chart-heading">
          <h2>每日监测时长</h2>
          <span>单位：分钟</span>
        </div>
        <div class="chart-legend-row">
          <i class="legend-dot good" />参考坐姿
          <i class="legend-dot bad" />偏离参考
        </div>
        <TrendChart :stats="stats" :dark="dark" />
      </div>

      <div class="chart-panel">
        <div class="chart-heading">
          <h2>参考坐姿占比</h2>
          <span>有效监测期间</span>
        </div>
        <div class="chart-description">没有有效记录的日期留空</div>
        <TrendChart :stats="stats" variant="ratio" :dark="dark" />
      </div>
    </section>

    <!-- 每日明细表格 -->
    <section class="daily-section">
      <div class="section-title-row">
        <h2>每日明细</h2>
        <span class="muted-text">最近一天在最上方</span>
      </div>
      <div class="daily-table-wrap">
        <table class="daily-table">
          <thead>
            <tr>
              <th scope="col">日期</th>
              <th scope="col" class="col-bar">时长分布</th>
              <th scope="col" class="col-split">参考 / 偏离</th>
              <th scope="col" class="col-num">有效监测</th>
              <th scope="col" class="col-num">坐姿占比</th>
              <th scope="col" class="col-num col-remind">提醒</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleDayRows" :key="row.date" :class="{ 'is-empty': row.tone === 'empty' }">
              <th scope="row">
                <strong>{{ row.label }}</strong>
                <small>{{ row.weekday }}</small>
              </th>
              <td class="col-bar">
                <div v-if="row.tone === 'empty'" class="day-bar empty" />
                <div v-else class="day-bar" :title="`参考坐姿 ${row.goodMinutes} 分钟，偏离参考 ${row.badMinutes} 分钟`">
                  <i class="bar-good" :style="{ width: row.goodWidth + '%' }" />
                  <i v-if="row.badMinutes > 0" class="bar-bad" :style="{ width: row.badWidth + '%' }" />
                </div>
              </td>
              <td class="col-split">
                <template v-if="row.tone === 'empty'">—</template>
                <template v-else>
                  <span class="split good">{{ row.goodMinutes }} 分</span>
                  <span class="split bad">{{ row.badMinutes }} 分</span>
                </template>
              </td>
              <td class="col-num">{{ row.tone === 'empty' ? '—' : duration(row.effective) }}</td>
              <td class="col-num">
                <span v-if="row.percent === null" class="muted-text">无记录</span>
                <span v-else class="ratio-pill" :class="row.tone">{{ row.percent }}%<small v-if="row.grade">{{ row.grade }}</small></span>
              </td>
              <td class="col-num col-remind">{{ row.tone === 'empty' ? '—' : row.reminders }}</td>
            </tr>
          </tbody>
        </table>
        <button v-if="dayRows.length > 7" type="button" class="table-toggle" @click="showAllDays = !showAllDays">
          {{ showAllDays ? '收起，只看最近 7 天' : `展开全部 ${dayRows.length} 天` }}
        </button>
      </div>
    </section>

    <!-- 单次监测会话列表 -->
    <section class="records-section">
      <div class="section-title-row">
        <h2>监测记录</h2>
        <span class="muted-text">显示 {{ visibleRecords.length }} / {{ filteredRecords.length }} 段</span>
      </div>

      <div v-if="!visibleRecords.length" class="history-empty">
        <span class="empty-leaf">✦</span>
        <h3>还没有监测记录</h3>
        <p>完成一次监测后，时长与提醒会显示在这里。</p>
        <button class="text-button" @click="emit('go-monitor')">去开始监测 <span>↗</span></button>
      </div>

      <div v-else class="records-table">
        
        <div class="record-table-head">
          <span>开始时间</span>
          <span>有效时长</span>
          <span>参考坐姿</span>
          <span>提醒</span>
          <span />
        </div>

        <button v-for="record in visibleRecords" :key="record.id" class="record-row" @click="details = record">
          <span>
            <strong>{{ dateLabel(localDay(record.startedAt)) }}</strong>
            <small>{{ shortTime(record.startedAt) }}{{ record.endedAt === null ? ' · 未结束' : '' }}</small>
          </span>
          <span class="num">{{ duration(record.goodSeconds + record.badSeconds) }}</span>
          <span class="num">
            {{
              record.goodSeconds + record.badSeconds > 0
                ? `${Math.round((record.goodSeconds / (record.goodSeconds + record.badSeconds)) * 100)}%`
                : '—'
            }}
          </span>
          <span class="num">{{ (record.reminders || []).length }} 次</span>
          <span class="row-arrow">›</span>
        </button>
      </div>

      <button v-if="visibleCount < filteredRecords.length" class="outlined-button records-more" @click="visibleCount += 30">
        加载更多记录
      </button>
      <p class="records-footnote">占比只按可靠识别的时长计算。未知、离座和暂停单独统计，不会被当作正常坐姿。</p>
    </section>

    <!-- 单次监测详情弹窗 -->
    <div v-if="details" class="modal-backdrop" @click="details = null">
      <div class="modal-card" @click.stop>
        <div class="modal-head">
          <div>
            <h3>监测详情</h3>
            <p>记录只包含状态和统计数据，不包含摄像头画面。</p>
          </div>
          <button class="icon-button state" @click="details = null">✕</button>
        </div>
        <div class="detail-date">开始于 {{ new Date(details.startedAt).toLocaleString('zh-CN') }}</div>
        <dl class="detail-stats">
          <div><dt>参考坐姿</dt><dd>{{ duration(details.goodSeconds) }}</dd></div>
          <div><dt>偏离参考</dt><dd>{{ duration(details.badSeconds) }}</dd></div>
          <div><dt>未知 / 校准</dt><dd>{{ duration(details.unknownSeconds) }}</dd></div>
          <div><dt>离座 / 暂停</dt><dd>{{ duration((details.absentSeconds || 0) + (details.pausedSeconds || 0)) }}</dd></div>
        </dl>
        <h4 class="detail-heading">提醒记录</h4>

        <ul class="reminder-list">
          <li v-for="(event, index) in details.reminders || []" :key="index">
            <span>{{ shortTime(event.at) }}</span>
            {{ event.message }}
          </li>
          <li v-if="!(details.reminders || []).length" class="muted-text">这一段没有触发提醒。</li>
        </ul>

      </div>
    </div>
  </section>
</template>
