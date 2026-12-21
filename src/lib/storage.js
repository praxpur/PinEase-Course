const SETTINGS_KEY = 'pinease-settings-v2'
const CALIBRATIONS_KEY = 'pinease-calibrations-v2'
const SESSIONS_KEY = 'pinease-sessions-v2'

export const DEFAULT_SETTINGS = {
  showPreview: true,
  showSkeleton: true,
  sensitivity: 1,
  holdSeconds: 6,
  recoverySeconds: 2,
  cooldownSeconds: 60,
  soundEnabled: false,
  fps: 12,
  modelPreference: 'lite',
  cameraId: '',
}

const clamp = (value, min, max, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function sanitizeSettings(raw = {}) {
  return {
    showPreview: raw.showPreview !== false,
    showSkeleton: raw.showSkeleton !== false,
    sensitivity: clamp(raw.sensitivity, 0.5, 1.5, DEFAULT_SETTINGS.sensitivity),
    holdSeconds: clamp(raw.holdSeconds, 2, 20, DEFAULT_SETTINGS.holdSeconds),
    recoverySeconds: clamp(raw.recoverySeconds, 1, 10, DEFAULT_SETTINGS.recoverySeconds),
    cooldownSeconds: clamp(raw.cooldownSeconds, 15, 300, DEFAULT_SETTINGS.cooldownSeconds),
    soundEnabled: raw.soundEnabled === true,
    fps: clamp(raw.fps, 5, 24, DEFAULT_SETTINGS.fps),
    modelPreference: ['auto', 'full', 'lite'].includes(raw.modelPreference) ? raw.modelPreference : DEFAULT_SETTINGS.modelPreference,
    cameraId: typeof raw.cameraId === 'string' ? raw.cameraId : '',
  }
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadSettings() {
  return sanitizeSettings(readJson(SETTINGS_KEY, {}))
}

export function saveSettings(settings) {
  return writeJson(SETTINGS_KEY, sanitizeSettings(settings))
}

export function loadCalibrations() {
  const list = readJson(CALIBRATIONS_KEY, [])
  return Array.isArray(list) ? list : []
}

export function saveCalibrations(list) {
  return writeJson(CALIBRATIONS_KEY, Array.isArray(list) ? list : [])
}

export function loadSessions() {
  const list = readJson(SESSIONS_KEY, [])
  return Array.isArray(list) ? list : []
}

export function saveSessions(list) {
  const trimmed = Array.isArray(list) ? list.slice(0, 60) : []
  return writeJson(SESSIONS_KEY, trimmed)
}
