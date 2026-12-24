import { computed, markRaw, ref, shallowRef } from 'vue'
import {
  acceptFrameTimestamp,
  advancePostureHold,
  checkCalibrationCoverage,
  classify,
  FACE_SUPPORT_REASON,
  makeCalibration,
  normalCoverage,
  observe,
  POSTURE_FEATURE_VERSION,
  resumePostureHold,
  smoothFeatures,
  STATE_LABELS,
} from '../lib/posture.js'
import { playReminder } from '../lib/audio.js'
import { dailyStats, localDay, summarizePerformance } from '../lib/format.js'
import * as storage from '../lib/storage.js'
import { cameraError, VisionCamera } from '../lib/vision.js'

const settings = ref(storage.DEFAULT_SETTINGS)
const profiles = ref([])
const sessions = ref([])
const phase = ref('idle')
const loadingStatus = ref('')
const state = ref('need_cal')
const reason = ref('打开摄像头，建立你的参考坐姿')
const displayState = ref('need_cal')
const displayReason = ref('打开摄像头，建立你的参考坐姿')
const displayChannels = shallowRef(null)
const displayQuality = ref(0)
const error = ref('')
const initialized = ref(false)
const stream = shallowRef(null)
const landmarks = shallowRef([])
const frameWidth = ref(640)
const frameHeight = ref(480)
const quality = ref(0)
const inferenceMs = ref(0)
const engine = ref('')
const poseModel = ref('lite')
const cameraId = ref('')
const calibrationProgress = ref(0)
const calibrationSamples = ref(0)
const feature = shallowRef(null)
const channels = shallowRef(null)
const session = ref(null)
const toast = ref('')
const latencyWindow = ref([])
const frameTimeWindow = ref([])

let cameraPreview = null
let camera = null
let token = 0
let timer = null
let saveTimer = null
let toastTimer = null
let lastTick = 0
let lastFrame = 0
let lastCapture = -Infinity
let lastSmooth = 0
let badSince = null
let badReason = null
let badReasonCandidate = null
let badReasonCandidateSince = null
let badGapStarted = null
let badConfirmedBeforeGap = false
let goodSince = null
let absentSince = null
let pendingDisplay = null
let lastDisplaySwitchAt = -Infinity
let lastChannelSyncAt = -Infinity
let lowQualitySince = null
const lastValidVertical = { headPitch: null, headTilt: null, neckHeight: null }
let calibrationStart = 0
let calibrationBuffer = []
let calibrationTimestamps = []
let audio = null
let profileMismatch = false
let lastPostureReminder = -Infinity

const busy = computed(() => phase.value === 'loading')
const running = computed(() => ['ready', 'calibrating', 'monitoring'].includes(phase.value))
const performanceStats = computed(() => summarizePerformance(latencyWindow.value, frameTimeWindow.value))

const profile = computed(() => {
  const id = cameraId.value || settings.value.cameraId
  return profiles.value.find((p) => p.view === 'front' && (id ? p.cameraId === id : true)) ?? null
})

const records = computed(() => {
  if (!session.value) return sessions.value
  return [session.value, ...sessions.value.filter((s) => s.id !== session.value?.id)]
})

const today = computed(() => dailyStats(records.value, 1)[0])
const elapsed = computed(() => (session.value ? session.value.goodSeconds + session.value.badSeconds : 0))
const stateLabel = computed(() =>
  phase.value === 'idle' ? '还没有开始' : phase.value === 'loading' ? '正在准备监测' : STATE_LABELS[displayState.value],
)
const stateColor = computed(() => {
  if (displayState.value === 'normal' && phase.value === 'monitoring') return 'green'
  if (displayState.value === 'bad') return 'amber'
  if (displayState.value === 'candidate_bad') return 'soft'
  return 'muted'
})

const postureCoverage = computed(() => {
  const baseline = profile.value?.baseline
  if (!baseline) return ''
  const head = baseline.headPitch == null ? '鼻耳参考不足，俯仰未启用' : '抬头 / 低头'
  const tilt = baseline.headTilt == null ? '歪头兜底 · 高低肩' : '歪头 · 高低肩'
  const slouch = baseline.neckHeight == null ? '前倾驼背 · 屏幕距离' : '含胸驼背 · 屏幕距离'
  return `${head} · ${tilt} · ${slouch}`
})

function showToast(message) {
  toast.value = message
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = ''
  }, 4200)
}

function syncDisplay(now = performance.now(), immediate = false) {
  if (immediate || phase.value !== 'monitoring') {
    displayState.value = state.value
    displayReason.value = reason.value
    displayChannels.value = channels.value
    displayQuality.value = quality.value
    pendingDisplay = null
    lastDisplaySwitchAt = now
    lastChannelSyncAt = now
    lowQualitySince = null
    return
  }
  if (quality.value >= 0.55) {
    lowQualitySince = null
    displayQuality.value = quality.value
  } else {
    lowQualitySince ??= now
    if (now - lowQualitySince >= 1500) displayQuality.value = quality.value
  }
  if (state.value === displayState.value && reason.value === displayReason.value) {
    pendingDisplay = null
    if (now - lastChannelSyncAt >= 1000 || displayChannels.value === null) {
      displayChannels.value = channels.value
      lastChannelSyncAt = now
    }
    return
  }
  if (!pendingDisplay || pendingDisplay.state !== state.value || pendingDisplay.reason !== reason.value) {
    pendingDisplay = { state: state.value, reason: reason.value, since: now }
  }
  const holdMs = now - pendingDisplay.since
  const dwellMs = now - lastDisplaySwitchAt
  let minHoldMs = 1600
  let minDwellMs = 2500
  if ((state.value === 'bad' || state.value === 'absent') && displayState.value !== state.value) {
    minHoldMs = 0
    minDwellMs = 0
  } else if (displayState.value === 'normal') {
    minHoldMs = 1800
    minDwellMs = 1500
  } else if (state.value === 'normal') {
    const immediateNormal = displayState.value === 'bad' || displayState.value === 'absent' || displayReason.value === '等待识别你的坐姿'
    minHoldMs = immediateNormal ? 0 : 900
    minDwellMs = immediateNormal ? 0 : 2200
  }
  if (holdMs >= minHoldMs && dwellMs >= minDwellMs) {
    displayState.value = state.value
    displayReason.value = reason.value
    displayChannels.value = channels.value
    pendingDisplay = null
    lastDisplaySwitchAt = now
    lastChannelSyncAt = now
  }
}

function persist(record = session.value) {
  if (!record) return
  const snapshot = JSON.parse(JSON.stringify(record))
  const index = sessions.value.findIndex((s) => s.id === snapshot.id)
  if (index >= 0) sessions.value[index] = snapshot
  else sessions.value.unshift(snapshot)
  storage.saveSessions(sessions.value)
}

function resetDynamics() {
  feature.value = null
  channels.value = null
  lastFrame = 0
  lastCapture = -Infinity
  lastSmooth = 0
  badSince = goodSince = absentSince = null
  badReason = null
  badReasonCandidate = null
  badReasonCandidateSince = null
  badGapStarted = null
  badConfirmedBeforeGap = false
  pendingDisplay = null
  lastDisplaySwitchAt = -Infinity
  lastChannelSyncAt = -Infinity
  lowQualitySince = null
  lastValidVertical.headPitch = lastValidVertical.headTilt = lastValidVertical.neckHeight = null
  quality.value = 0
  landmarks.value = []
  latencyWindow.value = []
  frameTimeWindow.value = []
}

function createSession() {
  session.value = {
    id: crypto.randomUUID ? crypto.randomUUID() : `session-${Date.now()}`,
    mode: 'real',
    startedAt: Date.now(),
    endedAt: null,
    view: 'front',
    accountingVersion: 2,
    candidateSeconds: 0,
    goodSeconds: 0,
    badSeconds: 0,
    unknownSeconds: 0,
    absentSeconds: 0,
    pausedSeconds: 0,
    reminders: [],
    segments: [],
  }
  lastPostureReminder = -Infinity
  lastTick = performance.now()
  if (timer !== null) window.clearInterval(timer)
  timer = window.setInterval(tick, 1000)
  if (saveTimer !== null) window.clearInterval(saveTimer)
  saveTimer = window.setInterval(() => {
    persist()
  }, 10000)
}

function addSegment(s, message, dt) {
  const r = session.value
  if (!r || dt <= 0) return
  const end = Date.now()
  const start = end - dt * 1000
  const last = r.segments[r.segments.length - 1]
  if (last && last.state === s && last.reason === message && localDay(last.startedAt) === localDay(start) && start - last.endedAt < 2500) {
    last.endedAt = end
    last.seconds += dt
  } else {
    r.segments.push({ startedAt: start, endedAt: end, seconds: dt, state: s, reason: message })
  }
  if (s === 'normal') r.goodSeconds += dt
  if (s === 'bad') r.badSeconds += dt
  if (s === 'candidate_bad') r.candidateSeconds = (r.candidateSeconds ?? 0) + dt
  if (s === 'unknown' || s === 'need_cal') r.unknownSeconds += dt
  if (s === 'absent') r.absentSeconds += dt
  if (s === 'paused') r.pausedSeconds += dt
}

function prepareAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}

function playCue() {
  if (!settings.value.soundEnabled) return
  prepareAudio()
  if (!audio) return
  void audio
    .resume()
    .then(() => {
      playReminder(audio)
    })
    .catch(() => {})
}

function remindPosture(message) {
  const now = performance.now()
  if (phase.value !== 'monitoring') return
  if (now - lastPostureReminder < settings.value.cooldownSeconds * 1000) return
  lastPostureReminder = now
  session.value?.reminders.push({ at: Date.now(), kind: 'posture', message })
  showToast(`坐姿提醒 · ${message}`)
  playCue()
  persist()
}

function tick() {
  const now = performance.now()
  const gap = Math.max(0, (now - lastTick) / 1000)
  const dt = Math.min(gap, 1.5)
  lastTick = now
  if (!session.value) return

  let current = state.value
  if (phase.value === 'paused') current = 'paused'
  else if (phase.value === 'calibrating' || phase.value === 'ready') current = 'need_cal'
  else if (now - lastFrame > 2500 || gap > 2.5) {
    current = 'unknown'
    state.value = 'unknown'
    reason.value = '等待可靠的摄像头画面'
    badSince = goodSince = null
    badReason = null
    badReasonCandidate = null
    badReasonCandidateSince = null
    badGapStarted = null
    badConfirmedBeforeGap = false
    syncDisplay(now, true)
  }
  syncDisplay(now)
  addSegment(current, reason.value, dt)

  if (phase.value === 'calibrating') {
    calibrationProgress.value = Math.min(100, (now - calibrationStart) / 80)
    if (now - calibrationStart >= 8000) finishCalibration()
  }
  if (phase.value === 'monitoring' && current === 'bad') {
    remindPosture(reason.value)
  }
}

function updatePosture(f, reference, now, channelQuality, faceSupport) {
  if (badGapStarted !== null) {
    badSince = resumePostureHold(badSince, badGapStarted, now)
    if (badSince === null) {
      badReason = null
      badConfirmedBeforeGap = false
    }
    badGapStarted = null
  }
  const wasConfirmed = state.value === 'bad' || badConfirmedBeforeGap
  const exitSensitivity = wasConfirmed ? settings.value.sensitivity / 0.7 : settings.value.sensitivity
  const verdict = classify(f, reference, { ...settings.value, sensitivity: exitSensitivity }, channelQuality, faceSupport)
  channels.value = verdict.channels

  if (verdict.unknown) {
    badGapStarted ??= now
    badConfirmedBeforeGap ||= state.value === 'bad'
    goodSince = null
    state.value = 'unknown'
    reason.value = verdict.reason
    return
  }

  if (verdict.bad) {
    goodSince = null
    let effectiveReason = verdict.reason
    if (badReason !== null && verdict.reason !== badReason && badReason !== FACE_SUPPORT_REASON && verdict.reason !== FACE_SUPPORT_REASON) {
      if (badReasonCandidate !== verdict.reason) {
        badReasonCandidate = verdict.reason
        badReasonCandidateSince = now
      }
      if (now - (badReasonCandidateSince ?? now) < 1200) {
        effectiveReason = badReason
      } else {
        badReasonCandidate = null
        badReasonCandidateSince = null
      }
    } else {
      badReasonCandidate = null
      badReasonCandidateSince = null
    }
    const hold = advancePostureHold({ reason: badReason, since: badSince }, effectiveReason, now, settings.value.holdSeconds, wasConfirmed)
    badReason = hold.reason
    badSince = hold.since
    badConfirmedBeforeGap = false
    state.value = hold.confirmed ? 'bad' : 'candidate_bad'
    reason.value = effectiveReason
  } else {
    badSince = null
    badReason = null
    badReasonCandidate = null
    badReasonCandidateSince = null
    badConfirmedBeforeGap = false
    if (wasConfirmed) {
      goodSince ??= now
      if (now - goodSince < settings.value.recoverySeconds * 1000) {
        state.value = 'bad'
        reason.value = '正在回到参考坐姿'
        return
      }
    }
    state.value = 'normal'
    reason.value = normalCoverage(verdict.channels)
    goodSince = null
  }
}

function handleObservation(points, now, width, height) {
  const result = observe(points, width, height)
  quality.value = result.quality
  if (!result.valid || !result.features) {
    feature.value = null
    channels.value = null
    lastSmooth = 0
    goodSince = null
    if (badGapStarted === null) {
      badGapStarted = now
      badConfirmedBeforeGap = state.value === 'bad'
    }
    if (result.noPerson) {
      absentSince ??= now
      state.value = now - absentSince >= 5000 ? 'absent' : 'unknown'
    } else {
      absentSince = null
      state.value = 'unknown'
    }
    reason.value = result.reason
    syncDisplay(now)
    return
  }

  absentSince = null
  if (phase.value === 'calibrating') {
    channels.value = null
    calibrationBuffer.push(result.features)
    calibrationTimestamps.push(now)
    calibrationSamples.value = calibrationBuffer.length
    feature.value = result.features
    syncDisplay(now, true)
    return
  }

  if (phase.value === 'ready' || !profile.value || profileMismatch) {
    state.value = 'need_cal'
    syncDisplay(now, true)
    return
  }

  const stabilizedFeatures = { ...result.features }
  for (const key of ['headPitch', 'headTilt', 'neckHeight']) {
    const val = stabilizedFeatures[key]
    if (typeof val === 'number' && Number.isFinite(val)) {
      lastValidVertical[key] = { value: val, at: now }
    } else if (lastValidVertical[key] && now - lastValidVertical[key].at <= 1000) {
      stabilizedFeatures[key] = lastValidVertical[key].value
    }
  }

  const dt = lastSmooth ? (now - lastSmooth) / 1000 : 10
  feature.value = smoothFeatures(feature.value, stabilizedFeatures, dt)
  lastSmooth = now
  updatePosture(feature.value, profile.value, now, result.channelQuality, result.faceSupport)
  syncDisplay(now)
}

function onFrame(frame) {
  if (!running.value) return
  const receivedAt = performance.now()
  if (!acceptFrameTimestamp(frame.timestamp, receivedAt, lastCapture)) return
  lastCapture = frame.timestamp
  lastFrame = frame.timestamp
  landmarks.value = frame.landmarks
  frameWidth.value = frame.width
  frameHeight.value = frame.height

  const calibrated = profile.value
  if (calibrated && Math.abs(calibrated.aspect - frame.width / frame.height) > 0.08 && !profileMismatch) {
    profileMismatch = true
    phase.value = 'ready'
    state.value = 'need_cal'
    reason.value = '画面比例变了，请重新校准'
    syncDisplay(frame.timestamp, true)
    showToast('画面比例已变化，请重新完成 8 秒校准')
  }

  inferenceMs.value = frame.inferenceMs
  latencyWindow.value = [...latencyWindow.value.slice(-29), frame.inferenceMs]
  frameTimeWindow.value = [...frameTimeWindow.value.slice(-29), frame.timestamp]
  handleObservation(frame.landmarks, frame.timestamp, frame.width, frame.height)
}

async function startCamera(resuming = false) {
  if (busy.value || running.value) return
  if (!resuming) {
    if (session.value) endSession()
    error.value = ''
    session.value = null
  }
  const generation = ++token
  loadingStatus.value = '正在准备识别资源…'
  phase.value = 'loading'
  resetDynamics()
  profileMismatch = false
  const active = markRaw(
    new VisionCamera(
      onFrame,
      (message) => {
        if (generation !== token) return
        error.value = message
        endSession()
      },
      () => cameraPreview,
      (message) => {
        if (generation === token) loadingStatus.value = message
      },
    ),
  )
  camera = active
  try {
    const current = settings.value
    const result = await active.open(current.cameraId, current.fps, current.modelPreference)
    if (generation !== token) {
      active.close()
      return
    }
    cameraId.value = result.cameraId
    stream.value = active.stream ? markRaw(active.stream) : null
    engine.value = `${result.model === 'full' ? 'Full' : 'Lite'} · ${result.delegate}`
    poseModel.value = result.model === 'full' ? 'full' : 'lite'
    frameWidth.value = active.video?.videoWidth || 640
    frameHeight.value = active.video?.videoHeight || 480
    const aspect = frameWidth.value / frameHeight.value
    const updatedFeatures = !!profile.value && profile.value.featureVersion !== POSTURE_FEATURE_VERSION
    const changedModel = !!profile.value && (profile.value.poseModel ?? 'lite') !== poseModel.value
    profileMismatch = updatedFeatures || changedModel || (!!profile.value && Math.abs(profile.value.aspect - aspect) > 0.08)
    phase.value = profile.value && !profileMismatch ? 'monitoring' : 'ready'
    state.value = phase.value === 'monitoring' ? 'unknown' : 'need_cal'
    reason.value = updatedFeatures
      ? '检测特征已更新，请重新校准'
      : changedModel
        ? '姿态模型已切换，请重新校准'
        : profileMismatch
          ? '画面比例变了，请重新校准'
          : profile.value
            ? '等待识别你的坐姿'
            : '准备好后，花 8 秒建立参考坐姿'
    syncDisplay(performance.now(), true)
    if (!session.value) createSession()
    else lastTick = performance.now()
    if (settings.value.soundEnabled) prepareAudio()
    showToast(`模型已就绪 · ${engine.value}`)
  } catch (failure) {
    active.close()
    if (generation !== token) return
    stream.value = null
    if (camera === active) camera = null
    error.value = cameraError(failure)
    phase.value = resuming && session.value ? 'paused' : 'idle'
    state.value = resuming ? 'paused' : 'need_cal'
    syncDisplay(performance.now(), true)
  }
}

function beginCalibration() {
  if (!running.value || phase.value === 'calibrating') return
  calibrationStart = performance.now()
  calibrationBuffer = []
  calibrationTimestamps = []
  calibrationSamples.value = 0
  calibrationProgress.value = 0
  phase.value = 'calibrating'
  state.value = 'need_cal'
  reason.value = '保持舒适坐姿，头部和肩膀尽量不动'
  feature.value = null
  badSince = goodSince = null
  badReason = null
  badReasonCandidate = null
  badReasonCandidateSince = null
  badGapStarted = null
  badConfirmedBeforeGap = false
  syncDisplay(calibrationStart, true)
}

function finishCalibration() {
  if (phase.value !== 'calibrating') return
  try {
    const timeCoverage = checkCalibrationCoverage(calibrationTimestamps)
    if (!timeCoverage.valid) throw new Error(timeCoverage.reason)
    const result = makeCalibration(calibrationBuffer, cameraId.value, frameWidth.value / frameHeight.value, poseModel.value)
    profiles.value = [result, ...profiles.value.filter((p) => p.id !== result.id)]
    storage.saveCalibrations(profiles.value)
    profileMismatch = false
    calibrationProgress.value = 100
    phase.value = 'monitoring'
    state.value = 'normal'
    reason.value = '参考坐姿已建立，继续专注吧'
    feature.value = null
    lastSmooth = 0
    syncDisplay(performance.now(), true)
    showToast('8 秒校准完成 · 已建立个人参考坐姿')
  } catch (failure) {
    phase.value = 'ready'
    state.value = 'need_cal'
    calibrationProgress.value = 0
    reason.value = failure instanceof Error ? failure.message : '校准未完成，请再试一次。'
    syncDisplay(performance.now(), true)
    showToast(reason.value)
  }
}

function pause(message = '监测已暂停，摄像头已关闭') {
  if (busy.value) {
    endSession()
    reason.value = message
    syncDisplay(performance.now(), true)
    return
  }
  if (!running.value) return
  tick()
  phase.value = 'paused'
  state.value = 'paused'
  reason.value = message
  camera?.close()
  camera = null
  stream.value = null
  calibrationBuffer = []
  calibrationTimestamps = []
  resetDynamics()
  syncDisplay(performance.now(), true)
  persist()
}

async function resume() {
  if (phase.value !== 'paused') return
  await startCamera(true)
}

function endSession() {
  if (phase.value !== 'idle' && session.value) tick()
  token++
  camera?.close()
  camera = null
  stream.value = null
  phase.value = 'idle'
  state.value = 'need_cal'
  if (timer !== null) clearInterval(timer)
  if (saveTimer !== null) clearInterval(saveTimer)
  timer = saveTimer = null
  const ended = session.value
  session.value = null
  resetDynamics()
  reason.value = '本次监测已结束'
  syncDisplay(performance.now(), true)
  if (ended) {
    ended.endedAt = Date.now()
    persist(ended)
    if (ended.goodSeconds + ended.badSeconds > 0) {
      showToast('本次监测记录已保存到历史')
    }
  }
}

function updateSettings(partial) {
  const next = storage.sanitizeSettings({ ...settings.value, ...partial })
  const needsRestart =
    next.cameraId !== settings.value.cameraId ||
    next.modelPreference !== settings.value.modelPreference ||
    next.fps !== settings.value.fps
  if (needsRestart && (running.value || phase.value === 'paused' || busy.value)) {
    endSession()
  }
  settings.value = next
  if (next.soundEnabled) prepareAudio()
  storage.saveSettings(next)
  if (needsRestart) showToast('检测模式已更新，请重新开始监测')
}

function resetProfiles() {
  endSession()
  profiles.value = []
  storage.saveCalibrations([])
  showToast('参考坐姿已清除，下次开始时需重新校准')
}

function clearHistory() {
  endSession()
  sessions.value = []
  storage.saveSessions([])
  showToast('历史记录已清空')
}

function bindCameraPreview(videoEl) {
  cameraPreview = videoEl
}

function updateVideoSize(width, height) {
  if (!width || !height) return
  frameWidth.value = width
  frameHeight.value = height
}

function init() {
  if (initialized.value) return
  initialized.value = true
  settings.value = storage.loadSettings()
  profiles.value = storage.loadCalibrations()
  sessions.value = storage.loadSessions()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (running.value || busy.value)) {
      pause('页面移到后台，已暂停监测')
    }
  })
  window.addEventListener('pagehide', () => {
    if (running.value || busy.value) pause('页面已离开，监测已暂停')
    else persist()
  })
}

export function useMonitor() {
  return {
    settings,
    profiles,
    sessions,
    records,
    today,
    elapsed,
    phase,
    state,
    reason,
    displayState,
    displayReason,
    displayChannels,
    displayQuality,
    error,
    busy,
    loadingStatus,
    running,
    stream,
    landmarks,
    frameWidth,
    frameHeight,
    quality,
    inferenceMs,
    engine,
    poseModel,
    calibrationProgress,
    calibrationSamples,
    feature,
    channels,
    session,
    profile,
    toast,
    performanceStats,
    stateLabel,
    stateColor,
    postureCoverage,
    init,
    startCamera,
    beginCalibration,
    pause,
    resume,
    endSession,
    updateSettings,
    resetProfiles,
    clearHistory,
    bindCameraPreview,
    updateVideoSize,
    showToast,
  }
}
