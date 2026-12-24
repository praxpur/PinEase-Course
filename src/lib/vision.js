import { prepareVision } from './visionAssets.js'

export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false
  if (navigator.userAgentData?.mobile === true) return true
  const ua = navigator.userAgent || ''
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) return true
  return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1
}

export class VisionCamera {
  constructor(onFrame, onError, getPreviewVideo, report = () => {}) {
    this.report = report
    this.controller = new AbortController()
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
    this.isMobile = isMobileDevice()
    this.targetIntervalMs = 1000 / 12
  }

  async loadPose(preference = 'lite') {
    const { signal } = this.controller
    this.report('正在加载检测组件…')
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
    signal.throwIfAborted()
    const assets = new URL(import.meta.env.BASE_URL, window.location.href).href
    const files = await FilesetResolver.forVisionTasks(`${assets}wasm`)
    const resources = await prepareVision(files, assets, preference, signal, this.report)
    // 移动端 GPU delegate 易受 FP16 精度和 WebGL 竞争影响导致骨架闪烁或丢检，优先使用 CPU。
    const delegates = this.isMobile ? ['CPU', 'GPU'] : ['GPU', 'CPU']
    const options = {
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: this.isMobile ? 0.5 : 0.6,
      minPosePresenceConfidence: this.isMobile ? 0.5 : 0.6,
      minTrackingConfidence: this.isMobile ? 0.45 : 0.6,
    }

    try {
      for (let i = 0; i < delegates.length; i++) {
        const delegate = delegates[i]
        const isLast = i === delegates.length - 1
        signal.throwIfAborted()
        this.report('正在初始化 ' + delegate + ' 识别引擎…')
        try {
          const pose = await PoseLandmarker.createFromOptions(resources.files, {
            ...options,
            baseOptions: { modelAssetBuffer: resources.buffer, delegate },
          })
          if (signal.aborted) {
            pose.close()
            signal.throwIfAborted()
          }
          this.pose = pose
          this.model = resources.model
          this.delegate = delegate
          return { type: 'ready', delegate, model: this.model }
        } catch (error) {
          if (signal.aborted || isLast) throw error
        }
      }
    } finally {
      resources.release()
    }
  }

  async open(cameraId = '', fps = 12, preference = 'lite') {
    this.closed = false
    this.lastVideoTime = -1
    this.lastTimestamp = -1
    this.isMobile = isMobileDevice()
    const effectiveFps = this.isMobile ? Math.min(fps, 12) : fps
    this.targetIntervalMs = 1000 / Math.max(effectiveFps, 5)
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('摄像头需要 localhost 或 HTTPS，请通过本地开发地址打开。')
    }
    if (typeof HTMLVideoElement === 'undefined') {
      throw new Error('当前浏览器不支持视频元素，请使用新版 Chrome 或 Edge。')
    }
    // 慢网下载时不占用摄像头。用户取消、超时或切到后台时终止未完成的请求。
    let timeoutId
    let result
    try {
      result = await Promise.race([
        this.loadPose(preference),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('识别资源准备超时，请检查网络后重试。'))
            this.controller.abort()
          }, 240_000)
        }),
      ])
    } catch (error) {
      this.controller.abort()
      throw new Error('识别引擎启动失败：' + (error instanceof Error ? error.message : String(error)))
    } finally {
      window.clearTimeout(timeoutId)
    }
    this.controller.signal.throwIfAborted()
    this.report('正在准备摄像头，请允许访问…')


    // 获取视频流
    const portrait = this.isMobile && window.innerHeight > window.innerWidth
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: portrait ? 480 : 640 },
        height: { ideal: portrait ? 640 : 480 },
        frameRate: this.isMobile ? { ideal: 15, max: 24 } : { ideal: 24, max: 30 },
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
    this.video.setAttribute('playsinline', '')
    this.video.setAttribute('webkit-playsinline', '')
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
        
      }
    }

    if (this.closed) throw new Error('已取消启动。')
    this.scheduleNext(0)
    return { ...result, cameraId: track?.getSettings().deviceId ?? cameraId }
  }

  scheduleNext(delayMs) {
    if (this.closed) return
    if (this.timer !== null) window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => {
      this.timer = null
      void this.capture()
    }, Math.max(0, delayMs))
  }

  getSourceVideo() {
    const preview = this.getPreviewVideo()
    if (preview?.srcObject === this.stream) return preview
    if (!this.fallbackVideo) {
      const fallback = document.createElement('video')
      fallback.muted = true
      fallback.playsInline = true
      fallback.setAttribute('playsinline', '')
      fallback.setAttribute('webkit-playsinline', '')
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
    const tickStart = performance.now()
    let hasError = false
    let ranInference = false
    try {
      const source = this.getSourceVideo()
      if (source.paused) await source.play()
      if (this.closed || !this.pose) return
      if (this.video !== source) {
        this.video = source
        this.lastVideoTime = -1
      }
      if (source.readyState < 2 || !source.videoWidth || !source.videoHeight || source.currentTime === this.lastVideoTime) return
      this.lastVideoTime = source.currentTime
      const timestamp = Math.max(performance.now(), this.lastTimestamp + 1)
      this.lastTimestamp = timestamp
      const begin = performance.now()
      const result = this.pose.detectForVideo(source, timestamp)
      ranInference = true
      this.onFrame({
        type: 'frame',
        timestamp,
        landmarks: result.landmarks?.[0] ?? [],
        width: source.videoWidth,
        height: source.videoHeight,
        inferenceMs: performance.now() - begin,
      })
    } catch {
      hasError = true
      this.onError('识别过程遇到问题，结束本次监测后重新开始。')
    } finally {
      this.busy = false
      // 推理完成后至少留出一帧绘制空隙，避免移动端主线程被连续推理饿死。
      if (!this.closed && !hasError) {
        if (ranInference) {
          const elapsed = performance.now() - tickStart
          const minGap = this.isMobile ? 24 : 12
          this.scheduleNext(Math.max(minGap, this.targetIntervalMs - elapsed))
        } else {
          this.scheduleNext(16)
        }
      }
    }
  }

  close() {
    this.closed = true
    this.controller.abort()
    if (this.timer !== null) window.clearTimeout(this.timer)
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
