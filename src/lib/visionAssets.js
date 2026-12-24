// Vite 在构建时从 public/wasm 和 public/models 生成清单。
const manifest = __VISION_ASSETS__
const CACHE_NAME = 'pinease-vision-v1'
const STALL_MS = 45_000

async function verify(bytes, asset) {
  if (bytes.length !== asset.size) throw new Error('文件长度不符')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
  if (hex !== asset.hash) throw new Error('文件校验失败')
}

async function download(url, asset, signal, progress, retry) {
  const request = new AbortController()
  const cancel = () => request.abort()
  signal.addEventListener('abort', cancel)
  let timer
  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(cancel, STALL_MS)
  }

  try {
    signal.throwIfAborted()
    reset()
    const response = await fetch(url, { signal: request.signal, cache: retry ? 'reload' : 'default' })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const reader = response.body.getReader()
    const bytes = new Uint8Array(asset.size)
    let length = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      reset()
      if (length + value.length > asset.size) throw new Error('文件过大')
      bytes.set(value, length)
      length += value.length
      progress(length)
    }
    if (length !== asset.size) throw new Error('下载不完整')
    await verify(bytes, asset)
    return bytes
  } catch (error) {
    signal.throwIfAborted()
    if (request.signal.aborted) throw new Error('连续 45 秒未收到数据')
    request.abort()
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

async function loadAsset(cache, asset, signal, progress) {
  const url = new URL(asset.path)
  url.searchParams.set('v', asset.hash.slice(0, 16))
  const key = url.href

  if (cache) {
    try {
      const saved = await cache.match(key)
      if (saved) {
        const bytes = new Uint8Array(await saved.arrayBuffer())
        await verify(bytes, asset)
        progress(asset.size)
        return bytes
      }
    } catch {
      // 缓存损坏或站点存储不可用时仍然可以在线使用。
      await cache.delete(key).catch(() => {})
    }
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted()
    progress(0, attempt > 0)
    try {
      const bytes = await download(key, asset, signal, progress, attempt > 0)
      if (cache) await cache.put(key, new Response(bytes)).catch(() => {})
      return bytes
    } catch (error) {
      signal.throwIfAborted()
      if (attempt) throw new Error(asset.label + '下载失败（' + error.message + '），请检查网络后重试。')
    }
  }
}

export async function prepareVision(files, base, preference, signal, report) {
  // 当前课程版只带 Lite。兼容曾选择 Full 的旧设置，避免请求不存在的模型。
  const model = preference !== 'lite' && manifest['pose_landmarker_full.task'] ? 'full' : 'lite'
  const paths = [files.wasmLoaderPath, files.wasmBinaryPath, base + 'models/pose_landmarker_' + model + '.task']
  const entries = paths.map((path, i) => {
    const info = manifest[path.split('/').pop()]
    if (!info) throw new Error('网站缺少识别资源，请检查部署文件。')
    return { path, ...info, label: ['引擎脚本', 'WASM 引擎', '姿态模型'][i], loaded: 0 }
  })
  const total = entries.reduce((sum, item) => sum + item.size, 0)
  let cache
  try {
    cache = await caches.open(CACHE_NAME)
  } catch {
    // 隐私模式下浏览器可能禁用 Cache Storage。
  }
  let last = ''
  const [loader, wasm, buffer] = await Promise.all(entries.map(item =>
    loadAsset(cache, item, signal, (size, retry = false) => {
      item.loaded = size
      if (retry) item.retry = true
      const percent = Math.floor(entries.reduce((sum, entry) => sum + entry.loaded, 0) * 100 / total)
      const pending = entries.find(entry => entry.retry && entry.loaded < entry.size)
      const status = (pending ? '正在重试' + pending.label : '正在准备识别资源') + ' ' + percent + '%'
      if (status !== last) report(status)
      last = status
    })
  ))
  signal.throwIfAborted()
  // 两个临时地址只引用已校验的字节，MediaPipe 不再串行重复下载。
  const wasmLoaderPath = URL.createObjectURL(new Blob([loader], { type: 'text/javascript' }))
  const wasmBinaryPath = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
  return {
    files: { ...files, wasmLoaderPath, wasmBinaryPath }, buffer, model,
    release() {
      URL.revokeObjectURL(wasmLoaderPath)
      URL.revokeObjectURL(wasmBinaryPath)
    },
  }
}
