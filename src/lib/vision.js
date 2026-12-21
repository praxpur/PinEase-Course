import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

function buildAttempts(preference = 'lite') {
  const models = preference === 'lite' ? ['lite'] : preference === 'full' ? ['full'] : ['full', 'lite']
  return models.flatMap((model) =>
    ['GPU', 'CPU'].map((delegate) => ({
      model,
      delegate,
      file: `pose_landmarker_${model}.task`,
    })),
  )
}

export class VisionCamera {
  constructor(onFrame, onError, getPreviewVideo) {
    this.onFrame = onFrame
    this.onError = onError
    this.getPreviewVideo = getPreviewVideo
    this.stream = null
    this.video = null
    this.pose = null
    this.fallbackVideo = null
    this.timer = null
    this.busy = false
    this.closed = false
    this.lastVideoTime = -1
    this.lastTimestamp = -1
    this.delegate = 'CPU'
    this.model = 'lite'
  }

  async loadPose(preference = 'lite') {
    const assets = new URL(import.meta.env.BASE_URL, window.location.href).href
    const files = await FilesetResolver.forVisionTasks(`${assets}wasm`)
    const options = {
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    }

    let lastError
    for (const attempt of buildAttempts(preference)) {
      try {
        this.pose?.close()
        const createdPose = await PoseLandmarker.createFromOptions(files, {
          ...options,
          baseOptions: {
            modelAssetPath: `${assets}models/${attempt.file}`,
            delegate: attempt.delegate,
          },
        })
        if (this.closed) {
          createdPose.close()
          throw new Error('已取消启动。')
        }
        this.pose = createdPose
        this.model = attempt.model
        this.delegate = attempt.delegate
        return { type: 'ready', delegate: this.delegate, model: this.model }
      } catch (error) {
        lastError = error
      }
    }
    throw lastError instanceof Error ? lastError : new Error('姿态模型无法加载')
  }

  async open(cameraId = '', fps = 12, preference = 'lite') {
    this.closed = false
    this.lastVideoTime = -1
    this.lastTimestamp = -1
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('摄像头需要 localhost 或 HTTPS，请通过本地开发地址打开。')
    }
    if (typeof HTMLVideoElement === 'undefined') {
      throw new Error('当前浏览器不支持视频元素，请使用新版 Chrome 或 Edge。')
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 24, max: 30 },
        ...(cameraId ? { deviceId: { exact: cameraId } } : { facingMode: { ideal: 'user' } }),
      },
    })
    if (this.closed) {
      this.stream.getTracks().forEach((track) => track.stop())
      throw new Error('已取消启动。')
    }
    this.video = this.getPreviewVideo()
    if (!this.video) {
      this.stream.getTracks().forEach((track) => track.stop())
      this.stream = null
      throw new Error('摄像头预览还未准备好，请切换到监测页面后重试。')
    }
    this.video.muted = true
    this.video.playsInline = true
    this.video.srcObject = this.stream
    await this.video.play().catch(() => {
      throw new Error('无法播放摄像头画面，请确认浏览器允许媒体播放后重试。')
    })

    const track = this.stream.getVideoTracks()[0]
    if (track) {
      track.onended = () => {
        if (!this.closed) this.onError('摄像头已断开，请重新连接后开始。')
      }
      try {
        const caps = track.getCapabilities?.()
        if (caps && Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
          void track.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }).catch(() => {})
        }
      } catch {
        // 硬件曝光控制可选
      }
    }

    let result
    try {
      let timeoutId
      try {
        result = await Promise.race([
          this.loadPose(preference),
          new Promise((_, reject) => {
            timeoutId = window.setTimeout(() => reject(new Error('模型加载超时，请检查本地模型文件。')), 60000)
          }),
        ])
      } finally {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      }
    } catch (error) {
      this.pose?.close()
      this.pose = null
      throw new Error('识别模型加载失败：' + (error instanceof Error ? error.message : String(error)))
    }
    if (this.closed) throw new Error('已取消启动。')
    this.timer = window.setInterval(() => {
      void this.capture()
    }, 1000 / Math.max(fps, 5))
    return { ...result, cameraId: track?.getSettings().deviceId ?? cameraId }
  }

  getSourceVideo() {
    const preview = this.getPreviewVideo()
    if (preview?.srcObject === this.stream) return preview
    if (!this.fallbackVideo) {
      const fallback = document.createElement('video')
      fallback.muted = true
      fallback.playsInline = true
      fallback.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;'
      fallback.srcObject = this.stream
      document.body.append(fallback)
      this.fallbackVideo = fallback
    }
    return this.fallbackVideo
  }

  async capture() {
    if (this.closed || this.busy || !this.pose || !this.stream) return
    this.busy = true
    try {
      const source = this.getSourceVideo()
      if (source.paused) await source.play()
      if (this.closed || !this.pose) return
      if (this.video !== source) {
        this.video = source
        this.lastVideoTime = -1
      }
      if (source.readyState < 2 || source.currentTime === this.lastVideoTime) return
      this.lastVideoTime = source.currentTime
      const timestamp = Math.max(performance.now(), this.lastTimestamp + 1)
      this.lastTimestamp = timestamp
      const begin = performance.now()
      const result = this.pose.detectForVideo(source, timestamp)
      this.onFrame({
        type: 'frame',
        timestamp,
        landmarks: result.landmarks?.[0] ?? [],
        width: source.videoWidth || 640,
        height: source.videoHeight || 480,
        inferenceMs: performance.now() - begin,
      })
    } catch {
      this.onError('识别过程遇到问题，结束本次监测后重新开始。')
    } finally {
      this.busy = false
    }
  }

  close() {
    this.closed = true
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    this.pose?.close()
    this.pose = null
    const ownedStream = this.stream
    ownedStream?.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    for (const video of new Set([this.video, this.fallbackVideo])) {
      if (video && ownedStream && video.srcObject === ownedStream) {
        video.pause()
        video.srcObject = null
      }
    }
    this.fallbackVideo?.remove()
    this.fallbackVideo = null
    this.stream = null
    this.video = null
    this.busy = false
  }
}

export function cameraError(error) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return '摄像头权限未允许，请在浏览器地址栏权限设置中允许后重试。'
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return '没有找到可用的摄像头设备，请检查连接后重试。'
    if (error.name === 'NotReadableError') return '摄像头可能被其他应用占用，请关闭占用它的应用后重试。'
  }
  return error instanceof Error ? error.message : '暂时无法启动摄像头，请重试。'
}
