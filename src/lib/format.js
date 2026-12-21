export function computeHealthScore(goodSeconds, badSeconds, reminders) {
  const effective = Math.max(0, goodSeconds) + Math.max(0, badSeconds)
  if (effective <= 0) return { score: null, grade: null }
  const ratio = Math.max(0, Math.min(1, goodSeconds / effective))
  const hours = Math.max(0.25, effective / 3600)
  const remindersPerHour = Math.max(0, reminders) / hours
  const ratioPart = ratio * 85
  const stabilityPart = Math.max(0, 15 - remindersPerHour * 2.5)
  const score = Math.min(100, Math.max(0, Math.round(ratioPart + stabilityPart)))
  const grade = score >= 88 ? '舒展' : score >= 75 ? '平稳' : score >= 60 ? '需留意' : '易疲劳'
  return { score, grade }
}

export function localDay(time = Date.now()) {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function duration(seconds) {
  const total = Math.max(0, Math.floor(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  if (h > 0) return `${h} 小时 ${m} 分`
  if (m > 0) return `${m} 分 ${total % 60} 秒`
  return `${total} 秒`
}

export function clock(seconds) {
  const total = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function shortTime(at) {
  return new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function dateLabel(date) {
  const [, month, day] = date.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function dayRange(days, end = new Date()) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(end)
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - (days - 1 - i))
    return localDay(d)
  })
}

export function dailyStats(records, days) {
  return dayRange(days).map((date) => {
    let goodSeconds = 0
    let badSeconds = 0
    let candidateSeconds = 0
    let unknownSeconds = 0
    let reminders = 0
    let sessions = 0
    for (const record of records) {
      const dayStart = new Date(`${date}T00:00:00`).getTime()
      const next = new Date(dayStart)
      next.setDate(next.getDate() + 1)
      const dayEnd = next.getTime()
      const segments = (record.segments || []).filter((s) => s.endedAt > dayStart && s.startedAt < dayEnd)
      if (segments.length) sessions++
      for (const s of segments) {
        const span = s.endedAt - s.startedAt
        const overlap = Math.max(0, Math.min(s.endedAt, dayEnd) - Math.max(s.startedAt, dayStart))
        const seconds = span > 0 ? (s.seconds * overlap) / span : 0
        if (s.state === 'normal') goodSeconds += seconds
        if (s.state === 'bad' || (s.state === 'candidate_bad' && record.accountingVersion !== 2)) badSeconds += seconds
        if (s.state === 'candidate_bad') candidateSeconds += seconds
        if (s.state === 'unknown' || s.state === 'need_cal') unknownSeconds += seconds
      }
      reminders += (record.reminders || []).filter((e) => localDay(e.at) === date).length
    }
    const effectiveSeconds = goodSeconds + badSeconds
    const { score, grade } = computeHealthScore(goodSeconds, badSeconds, reminders)
    return {
      date,
      goodSeconds,
      badSeconds,
      candidateSeconds,
      unknownSeconds,
      effectiveSeconds,
      reminders,
      sessions,
      ratio: effectiveSeconds > 0 ? goodSeconds / effectiveSeconds : null,
      score,
      grade,
    }
  })
}

export function csvSummary(records, days) {
  const rows = ['日期,参考坐姿秒数,确认偏离秒数,候选变化秒数,未知秒数,有效监测秒数,参考坐姿占比,提醒次数,健康评分']
  for (const d of dailyStats(records, days)) {
    rows.push([
      d.date,
      Math.round(d.goodSeconds),
      Math.round(d.badSeconds),
      Math.round(d.candidateSeconds),
      Math.round(d.unknownSeconds),
      Math.round(d.effectiveSeconds),
      d.ratio === null ? '' : `${Math.round(d.ratio * 100)}%`,
      d.reminders,
      d.score ?? '',
    ].join(','))
  }
  return '\uFEFF' + rows.join('\r\n')
}

export function downloadFile(name, contents, type = 'application/json') {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([contents], { type }))
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function summarizePerformance(latenciesMs, frameTimestamps) {
  const valid = latenciesMs.filter((n) => Number.isFinite(n) && n >= 0)
  if (!valid.length) {
    return { samples: 0, p50Ms: 0, p95Ms: 0, avgMs: 0, estimatedFps: 0, degraded: false }
  }
  const sorted = [...valid].sort((a, b) => a - b)
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))] ?? 0
  const p50Ms = Number(pick(0.5).toFixed(1))
  const p95Ms = Number(pick(0.95).toFixed(1))
  const avgMs = Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1))

  let estimatedFps = 0
  if (frameTimestamps.length >= 2) {
    const spanSec = (frameTimestamps[frameTimestamps.length - 1] - frameTimestamps[0]) / 1000
    if (spanSec > 0.1) estimatedFps = Number(((frameTimestamps.length - 1) / spanSec).toFixed(1))
  }
  const degraded = valid.length >= 12 && p95Ms > 110
  return { samples: valid.length, p50Ms, p95Ms, avgMs, estimatedFps, degraded }
}
