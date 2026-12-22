/**
 * 使用浏览器 Web Audio API 实时合成并播放两声轻柔的上行提示音（约 C5 → E5）
 * @param {AudioContext | null} ctx 由 useMonitor.js 创建并复用的音频上下文实例
 */
export function playReminder(ctx) {
  // 未初始化或环境不支持 AudioContext 时直接退出
  if (!ctx) return

  // 获取音频引擎内部的高精度当前时间（单位：秒），用于后续精确排程
  const now = ctx.currentTime
  // 两个提示音符的频率（Hz）：528Hz 与 660Hz（纯大三度上行）
  const notes = [528, 660]

  notes.forEach((freq, index) => {
    // 第 1 个音立刻起播，第 2 个音延迟 0.14 秒起播，形成轻微重叠的柔和双音
    const start = now + index * 0.14
    // 创建振荡器节点（音源）与增益节点（音量控制）
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    // 使用最柔和的正弦波，并设定当前音符的发声频率
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, start)

    // 音量包络：指数渐变不能从 0 开始或降到 0，因此用极小值 0.0001 近似静音
    // 先在 0.03 秒内淡入到轻柔音量 0.12，再在 0.28 秒时淡出，避免起止爆音
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28)

    // 连接音频管线：振荡器 → 音量控制 → 扬声器/耳机输出
    osc.connect(gain)
    gain.connect(ctx.destination)

    // 按排程时间起播，并在淡出结束后（0.3 秒处）停止释放振荡器
    osc.start(start)
    osc.stop(start + 0.3)
  })
}
