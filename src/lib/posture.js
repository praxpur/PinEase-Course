export const POSTURE_FEATURE_VERSION = 2
export const FACE_SUPPORT_REASON = '手托脸，试试放下手臂'

export const STATE_LABELS = {
  need_cal: '先校准，找到你的参考坐姿',
  normal: '坐得不错，继续专注',
  candidate_bad: '姿态有些变化',
  bad: '轻轻坐直一些',
  unknown: '暂时看不清',
  absent: '未检测到人',
  paused: '监测已暂停',
}

const QUALITY = 0.55
const degrees = (radians) => (radians * 180) / Math.PI
export const quality = (p) => (p ? Math.min(p.visibility ?? 1, p.presence ?? 1) : 0)
const usable = (p) =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  p.x >= 0 &&
  p.x <= 1 &&
  p.y >= 0 &&
  p.y <= 1 &&
  quality(p) >= QUALITY

const FACE_SUPPORT_HANDS = [
  { elbow: 13, wrist: 15, fingers: [17, 19, 21] },
  { elbow: 14, wrist: 16, fingers: [18, 20, 22] },
]

export function observeFaceSupport(points, width, height) {
  const nose = points[0]
  const mouth = [points[9], points[10]].filter(usable)
  if (!usable(nose) || mouth.length === 0) return { status: 'unknown', landmarkScore: null }

  const mouthY = mouth.reduce((sum, point) => sum + point.y, 0) / mouth.length
  const faceHeight = (mouthY - nose.y) * height
  if (faceHeight < Math.max(5, width * 0.008)) return { status: 'unknown', landmarkScore: null }

  const mouthXs = mouth.map((point) => point.x * width)
  const left = Math.min(...mouthXs) - 1.05 * faceHeight
  const right = Math.max(...mouthXs) + 1.05 * faceHeight
  const top = nose.y * height + 0.35 * faceHeight
  const bottom = mouthY * height + 1.25 * faceHeight
  const faceQuality = Math.min(quality(nose), ...mouth.map(quality))

  // Approximate a lower-cheek/jaw region in pixels and require an upward forearm.
  const hands = FACE_SUPPORT_HANDS.map(({ elbow, wrist, fingers }) => {
    const wristPoint = points[wrist]
    if (!usable(wristPoint)) return { status: 'unknown', landmarkScore: null }
    const wristX = wristPoint.x * width
    const wristY = wristPoint.y * height
    const maxHandReach = 2.5 * faceHeight
    if (
      wristX < left - maxHandReach ||
      wristX > right + maxHandReach ||
      wristY < top - 0.35 * faceHeight ||
      wristY > bottom + maxHandReach
    ) {
      return { status: 'normal', landmarkScore: Math.min(faceQuality, quality(wristPoint)) }
    }
    const elbowPoint = points[elbow]
    const digits = fingers.map((index) => points[index]).filter(usable)
    if (!usable(elbowPoint) || digits.length === 0) return { status: 'unknown', landmarkScore: null }
    const armQuality = Math.min(faceQuality, quality(wristPoint), quality(elbowPoint))
    const supportsFace =
      (elbowPoint.y - wristPoint.y) * height >= 0.7 * faceHeight &&
      digits.find((point) => {
        const x = point.x * width
        const y = point.y * height
        return (
          x >= left &&
          x <= right &&
          y >= top &&
          y <= bottom &&
          y <= wristY + 0.35 * faceHeight &&
          Math.hypot(x - wristX, y - wristY) <= maxHandReach
        )
      })
    if (supportsFace) return { status: 'bad', landmarkScore: Math.min(armQuality, quality(supportsFace)) }
    return { status: 'normal', landmarkScore: Math.min(armQuality, ...digits.map(quality)) }
  })

  const supporting = hands.filter((hand) => hand.status === 'bad')
  if (supporting.length) return { status: 'bad', landmarkScore: Math.max(...supporting.map((hand) => hand.landmarkScore)) }
  if (hands.some((hand) => hand.status === 'unknown')) return { status: 'unknown', landmarkScore: null }
  return { status: 'normal', landmarkScore: Math.min(...hands.map((hand) => hand.landmarkScore)) }
}

export function observe(points, width, height) {
  const unknown = (reason, noPerson = false) => ({ valid: false, noPerson, reason, features: null, quality: 0 })
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return unknown('画面尺寸无效，请重新打开摄像头')
  }
  if (!points.length) return unknown('画面里暂时未检测到人', true)
  const nose = points[0]
  const ls = points[11]
  const rs = points[12]
  if (!usable(nose) || !usable(ls) || !usable(rs)) return unknown('请让头部和双肩完整进入画面')
  const centerX = (ls.x + rs.x) / 2
  const centerY = (ls.y + rs.y) / 2
  const span = Math.hypot((ls.x - rs.x) * width, (ls.y - rs.y) * height)
  if (span < width * 0.08) return unknown('双肩太小或角度偏侧，请调整摄像头')

  const leftEar = points[7]
  const rightEar = points[8]
  const frontHead = usable(leftEar) && usable(rightEar)
  const earX = frontHead ? (leftEar.x + rightEar.x) / 2 : null
  const earY = frontHead ? (leftEar.y + rightEar.y) / 2 : null
  const earSpan = frontHead ? Math.abs(rightEar.x - leftEar.x) * width : 0
  const earSign = frontHead && rightEar.x < leftEar.x ? -1 : 1
  const earDx = frontHead ? (rightEar.x - leftEar.x) * width * earSign : 0
  const earDy = frontHead ? (rightEar.y - leftEar.y) * height * earSign : 0
  const earDist = frontHead ? Math.hypot(earDx, earDy) : 0
  const headTilt =
    frontHead && earSpan >= width * 0.04
      ? degrees(Math.atan2((rightEar.y - leftEar.y) * height, Math.abs(rightEar.x - leftEar.x) * width))
      : null
  const noseEarX =
    frontHead && earDist > 0
      ? Math.abs(((nose.x - earX) * width * earSign * earDx + (nose.y - earY) * height * earDy) / earDist)
      : 0
  const nosePerpY =
    frontHead && earDist > 0
      ? (-(nose.x - earX) * width * earSign * earDy + (nose.y - earY) * height * earDx) / earDist
      : 0
  // Frontal yaw can shrink the ear span and masquerade as pitch: only use centered, visible ears.
  const yawLimit = nosePerpY > earDist * 0.22 ? 0.45 : 0.35
  const pitchVisible = frontHead && earSpan >= width * 0.04 && noseEarX < earDist * yawLimit
  const headPitch = pitchVisible ? degrees(Math.atan2(nosePerpY, earDist / 2)) : null
  // Relative heights remove global y translation; shoulder span removes uniform camera zoom.
  const neckHeight = span > 3 && earY !== null && centerY > earY ? ((centerY - earY) * height) / span : null

  const features = {
    headPitch,
    headTilt,
    neckHeight,
    drop: span > 3 ? ((nose.y - centerY) * height) / span : 0,
    shift: span > 3 ? ((nose.x - centerX) * width) / span : 0,
    shoulders: degrees(Math.atan2((rs.y - ls.y) * height, Math.abs(rs.x - ls.x) * width)),
    scale: span / width,
  }
  const q = Math.min(quality(nose), quality(ls), quality(rs))
  const score = (...indices) => (indices.every((i) => usable(points[i])) ? Math.min(...indices.map((i) => quality(points[i]))) : undefined)
  const channelQuality = {
    headPitch: pitchVisible ? score(0, 7, 8) : undefined,
    headTilt: headTilt === null ? undefined : score(7, 8),
    neckHeight: neckHeight === null ? undefined : score(7, 8, 11, 12),
    shoulderTilt: score(11, 12),
    headShift: score(0, 11, 12),
    proximity: score(11, 12),
  }
  return { valid: true, noPerson: false, reason: '', features, quality: q, channelQuality, faceSupport: observeFaceSupport(points, width, height) }
}

export function advancePostureHold(previous, reason, now, holdSeconds, alreadyConfirmed) {
  const sameReason = previous.reason === reason
  const since = sameReason && previous.since !== null ? previous.since : now
  return { reason, since, confirmed: (sameReason && alreadyConfirmed) || now - since >= holdSeconds * 1000 }
}

export function resumePostureHold(since, gapStarted, now, maxGapMs = 750) {
  const gap = now - gapStarted
  return since !== null && Number.isFinite(gap) && gap >= 0 && gap <= maxGapMs ? since + gap : null
}

export function acceptFrameTimestamp(capturedAt, receivedAt, previousCapture, maxAgeMs = 1500) {
  const age = receivedAt - capturedAt
  return Number.isFinite(capturedAt) && Number.isFinite(receivedAt) && capturedAt > previousCapture && age >= -100 && age <= maxAgeMs
}

export function checkCalibrationCoverage(timestamps, minimumSpanMs = 6000, maximumGapMs = 1500) {
  if (timestamps.length < 20) return { valid: false, reason: '有效样本还不够，请让头肩持续清晰入镜。' }
  if (timestamps.some((time, index) => !Number.isFinite(time) || (index > 0 && time <= timestamps[index - 1]))) {
    return { valid: false, reason: '校准采样时间异常，请重新开始。' }
  }
  if (timestamps.at(-1) - timestamps[0] < minimumSpanMs) {
    return { valid: false, reason: '清晰画面持续时间不足，请保持姿势并重新校准。' }
  }
  if (timestamps.some((time, index) => index > 0 && time - timestamps[index - 1] > maximumGapMs)) {
    return { valid: false, reason: '校准期间画面中断较久，请调整光线或机位后重试。' }
  }
  return { valid: true, reason: '' }
}

export function normalCoverage(channels) {
  const head = channels.headPitch.status === 'normal' ? '头部俯仰' : '可见头肩'
  const tilt = channels.headTilt.status === 'normal' ? '、歪头倾角' : ''
  const slouch = channels.neckHeight.status === 'normal' ? '与头颈含胸范围' : '与双肩范围'
  return `${head}${tilt}${slouch}未见持续偏离`
}

export function classify(features, profile, settings, channelQuality, faceSupport) {
  const primary =
    faceSupport?.status === 'bad'
      ? { bad: true, reason: FACE_SUPPORT_REASON, deviation: 0 }
      : classifyPrimary(features, profile, settings)
  const baseline = profile.baseline
  const multiplier = 1 / settings.sensitivity
  const finite = (n) => typeof n === 'number' && Number.isFinite(n)
  const channel = (key, value, reference, unit, threshold, reason, enabled = true) => {
    const landmarkScore = channelQuality?.[key] ?? null
    if (!enabled || !finite(reference)) {
      return {
        status: 'disabled',
        value: finite(value) ? value : null,
        reference: finite(reference) ? reference : null,
        difference: null,
        unit,
        reason: '校准时没有建立这一项参考',
        landmarkScore: null,
      }
    }
    if (!finite(value)) {
      return { status: 'unknown', value: null, reference, difference: null, unit, reason: '当前关键点或拍摄角度不足，暂不可判断', landmarkScore }
    }
    const difference = value - reference
    return { status: Math.abs(difference) > threshold * multiplier ? 'bad' : 'normal', value, reference, difference, unit, reason, landmarkScore }
  }
  const compression = (value, reference) => (finite(value) && finite(reference) && reference > 0.05 ? 1 - value / reference : null)
  const pitch = channel('headPitch', features.headPitch, baseline.headPitch, 'degree', 14, '头部俯仰偏离参考')
  if (pitch.status !== 'disabled' && pitch.status !== 'unknown' && pitch.difference !== null) {
    pitch.status = pitch.difference > 14 * multiplier || pitch.difference < -16 * multiplier ? 'bad' : 'normal'
  }
  const neckCompression = compression(features.neckHeight, baseline.neckHeight)
  const onlyIncrease = (item, threshold) => {
    if (item.difference !== null) item.status = item.difference > threshold * multiplier ? 'bad' : 'normal'
    return item
  }
  const channels = {
    faceSupport: {
      status: faceSupport?.status ?? 'unknown',
      value: null,
      reference: null,
      difference: null,
      unit: 'ratio',
      reason: FACE_SUPPORT_REASON,
      landmarkScore: faceSupport?.landmarkScore ?? null,
    },
    headPitch: pitch,
    headTilt: channel('headTilt', features.headTilt, baseline.headTilt, 'degree', 8.5, '头部歪斜偏离参考', finite(baseline.headTilt)),
    neckHeight: onlyIncrease(channel('neckHeight', neckCompression, 0, 'ratio', 0.22, '头颈高度低于参考', finite(baseline.neckHeight)), 0.22),
    shoulderTilt: channel('shoulderTilt', features.shoulders, baseline.shoulders, 'degree', 4.8, '肩线角度偏离参考'),
    headShift: channel('headShift', features.shift, baseline.shift, 'ratio', 0.2, '头部横向位置偏离参考'),
    proximity: onlyIncrease(
      channel(
        'proximity',
        finite(features.scale) && baseline.scale > 0.08 ? features.scale / baseline.scale - 1 : null,
        0,
        'ratio',
        0.23,
        '画面尺度比参考更大',
        baseline.scale > 0.08,
      ),
      0.23,
    ),
  }
  return { ...primary, channels }
}

function classifyPrimary(features, profile, settings) {
  const baseline = profile.baseline
  const multiplier = 1 / settings.sensitivity
  const available = (value) => typeof value === 'number' && Number.isFinite(value)
  const compression = (current, reference) => (available(current) && available(reference) && reference > 0.05 ? 1 - current / reference : 0)
  const neckCompression = compression(features.neckHeight, baseline.neckHeight)
  const pitchDiff = available(features.headPitch) && available(baseline.headPitch) ? features.headPitch - baseline.headPitch : null
  const pitchUnavailable = available(baseline.headPitch) && !available(features.headPitch)
  const noConfirmedDeviation = (deviation) =>
    pitchUnavailable
      ? { bad: false, unknown: true, reason: '暂时看不清头部俯仰，无法确认姿态已恢复', deviation }
      : { bad: false, reason: '保持舒适的参考坐姿', deviation }

  const headDrop = features.drop - baseline.drop
  const closer = baseline.scale > 0.08 ? features.scale / baseline.scale - 1 : 0
  const drop = features.drop - baseline.drop
  const shift = Math.abs(features.shift - baseline.shift)
  const shoulderDelta = features.shoulders - baseline.shoulders
  const tilt = Math.abs(shoulderDelta)
  const headTiltDelta = available(features.headTilt) ? features.headTilt - (available(baseline.headTilt) ? baseline.headTilt : 0) : null
  const headTiltDiff = headTiltDelta !== null ? Math.abs(headTiltDelta) : 0
  const relativeHeadRoll = headTiltDelta !== null ? Math.abs(headTiltDelta - shoulderDelta) : 0

  if (tilt > 4.8 * multiplier && (headTiltDelta === null || relativeHeadRoll < 10 * multiplier)) {
    return { bad: true, reason: '高低肩，身体有些侧倾', deviation: tilt }
  }
  if (headTiltDiff > 8.5 * multiplier) return { bad: true, reason: '头部有些歪斜', deviation: headTiltDiff }
  if (pitchDiff !== null && pitchDiff < -15 * multiplier) return { bad: true, reason: '头部有些抬高', deviation: -pitchDiff }
  if (drop < -0.18 * multiplier) return { bad: true, reason: '头部有些抬高', deviation: -drop * 100 }
  if (pitchDiff !== null && pitchDiff > 15 * multiplier) return { bad: true, reason: '头部有些低下', deviation: pitchDiff }

  const frontSlouch =
    (neckCompression > 0.11 * multiplier && ((pitchDiff !== null && pitchDiff > 6 * multiplier) || closer > 0.1 * multiplier)) ||
    (!available(features.neckHeight) && headDrop > 0.09 * multiplier && closer > 0.12 * multiplier)
  if (frontSlouch) {
    return { bad: true, reason: '头肩下沉、可能有些含胸驼背', deviation: Math.max(neckCompression, closer, Math.max(0, headDrop)) * 100 }
  }
  // Shrugging raises shoulders toward the ears without pitching the head down or leaning closer.
  const neckDropSupported = pitchDiff !== null ? pitchDiff > 6 * multiplier || closer > 0.1 * multiplier : !available(features.headTilt)
  if (neckCompression > 0.22 * multiplier && neckDropSupported) return { bad: true, reason: '头颈有些下沉', deviation: neckCompression * 100 }
  if (drop > 0.13 * multiplier && neckDropSupported) return { bad: true, reason: '头部有些低下', deviation: drop * 100 }
  if (tilt > 4.8 * multiplier) return { bad: true, reason: '高低肩，身体有些侧倾', deviation: tilt }
  if (shift > 0.2 * multiplier && (!available(features.headTilt) || !pitchUnavailable)) {
    return { bad: true, reason: !available(features.headTilt) ? '头部有些歪斜' : '身体有些侧倾', deviation: shift * 100 }
  }
  if (closer > 0.23 * multiplier) return { bad: true, reason: '身体比参考位置更靠近屏幕', deviation: closer * 100 }
  return noConfirmedDeviation(Math.max(0, drop * 100, headTiltDiff, tilt))
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

export function makeCalibration(samples, cameraId, aspect, poseModel = 'lite') {
  if (samples.length < 20) throw new Error('有效样本还不够。调整好机位后再试一次。')
  const spread = (values) => {
    const m = median(values)
    return median(values.map((v) => Math.abs(v - m)))
  }
  if (spread(samples.map((s) => s.drop)) > 0.045 || spread(samples.map((s) => s.shoulders)) > 3.5) {
    throw new Error('刚才的姿态变化较多。保持舒适坐姿，再校准一次。')
  }
  if (spread(samples.map((s) => s.shift)) > 0.08) {
    throw new Error('校准时头部左右移动较多，请保持位置稳定后重试。')
  }
  const scales = samples.map((s) => s.scale)
  if (spread(scales) > Math.max(0.015, median(scales) * 0.08)) {
    throw new Error('校准时画面中的身体大小变化较多，请固定机位并保持距离。')
  }
  const stableVertical = (key) => {
    const values = samples.flatMap((s) => (typeof s[key] === 'number' && Number.isFinite(s[key]) ? [s[key]] : []))
    if (values.length < Math.max(20, Math.ceil(samples.length * 0.6))) return null
    const center = median(values)
    return spread(values) <= (key === 'headPitch' || key === 'headTilt' ? 4.5 : Math.max(0.035, Math.abs(center) * 0.08)) ? center : null
  }
  return {
    featureVersion: POSTURE_FEATURE_VERSION,
    poseModel,
    id: `${cameraId}:front`,
    view: 'front',
    cameraId,
    aspect,
    createdAt: Date.now(),
    sampleCount: samples.length,
    baseline: {
      drop: median(samples.map((s) => s.drop)),
      shift: median(samples.map((s) => s.shift)),
      shoulders: median(samples.map((s) => s.shoulders)),
      scale: median(samples.map((s) => s.scale)),
      headPitch: stableVertical('headPitch'),
      headTilt: stableVertical('headTilt'),
      neckHeight: stableVertical('neckHeight'),
    },
  }
}

export function smoothFeatures(previous, next, dt) {
  if (!previous || dt > 1.5) return next
  const alpha = 1 - Math.exp(-Math.max(0.001, dt) / 0.65)
  const blend = (a, b) => a + alpha * (b - a)
  const optionalBlend = (a, b) => (typeof b !== 'number' ? null : typeof a !== 'number' ? b : blend(a, b))
  return {
    drop: blend(previous.drop, next.drop),
    shift: blend(previous.shift, next.shift),
    shoulders: blend(previous.shoulders, next.shoulders),
    scale: blend(previous.scale, next.scale),
    headPitch: optionalBlend(previous.headPitch, next.headPitch),
    headTilt: optionalBlend(previous.headTilt, next.headTilt),
    neckHeight: optionalBlend(previous.neckHeight, next.neckHeight),
  }
}
