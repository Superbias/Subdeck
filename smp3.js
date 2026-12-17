// Native Mihomo options, pinned to Superbias/smp3-multipath-kit-public @ b52a8f5.
// The standalone client uses a different configuration format.
export const DEFAULT_LEGS = 16,
  MAX_LEGS = 256
export const modes = {
  'scheduler-mode': ['aggregation', 'adaptive', 'static'],
  'capacity-mode': ['dynamic', 'fixed'],
  'activation-mode': ['dynamic', 'legacy'],
  'hol-mode': ['completion', 'legacy', 'disabled'],
  'path-aware-mode': ['enabled', 'disabled'],
  'bounded-rescue-mode': ['bounded', 'disabled'],
  'startup-policy': ['first-ready', 'preferred'],
  'udp.mode': ['adaptive', 'stripe', 'duplicate'],
}
export const rescueBudgets = [25, 50, 100, 300, 500, 909]
const ms = {
  h: 3600000,
  m: 60000,
  s: 1000,
  ms: 1,
  us: 0.001,
  µs: 0.001,
  μs: 0.001,
  ns: 0.000001,
}
function duration(value) {
  if (typeof value !== 'string') return NaN
  if (/^[+]?0$/.test(value)) return 0
  const s = value.replace(/^\+/, '')
  let end = 0,
    total = 0
  for (const part of s.matchAll(
    /(\d+(?:\.\d*)?|\.\d+)(ns|us|µs|μs|ms|s|m|h)/g,
  )) {
    if (part.index !== end) return NaN
    end += part[0].length
    total += Math.floor(Number(part[1]) * ms[part[2]] * 1e6) / 1e6
  }
  return end === s.length && end && total <= 9223372036854.775 ? total : NaN
}
export function verifySmp(m, fail) {
  const { legs, udp = {} } = m
  if (!Array.isArray(legs) || !legs.length || legs.length > MAX_LEGS)
    fail('请配置 1–256 条链路')
  const names = new Set()
  for (const [i, l] of legs.entries()) {
    if (typeof l?.proxy !== 'string' || !l.proxy.trim())
      fail('链路 ' + i + ' 需要选择子代理')
    if (l.proxy === m.name) fail('链路不能引用自身')
    if (names.has(l.proxy)) fail('链路不能重复使用 ' + l.proxy)
    names.add(l.proxy)
  }
  const fallback = m['leg1-fallback']
  if (fallback) {
    if (legs.length < 2) fail('单链路没有 Leg 1，请清空第二条链路的备用代理')
    if (fallback === m.name || names.has(fallback))
      fail('Leg 1 备用代理必须独立，不能与已有链路重复')
  }
  const int = (k, v, min, max) => {
    if (v !== undefined && (!Number.isSafeInteger(v) || v < min || v > max))
      fail(k + ' 需为 ' + min + '–' + max + ' 的整数')
  }
  int('max-active-legs', m['max-active-legs'], 1, MAX_LEGS)
  if (legs.length > (m['max-active-legs'] ?? DEFAULT_LEGS))
    fail('链路数超过上限，请提高 max-active-legs（默认 16）')
  int('startup-preferred-leg', m['startup-preferred-leg'], 0, legs.length - 1)
  if (!udp || typeof udp !== 'object' || Array.isArray(udp))
    fail('udp 需要包含 enabled 等字段')
  for (const k of [
    'experimental-arrival-feedback',
    'experimental-path-aware',
    'allow-path-rtt-v4-fallback',
    'allow-path-rtt-v4-fallback-on-transport-error',
    'udp.enabled',
  ]) {
    const v = k === 'udp.enabled' ? udp.enabled : m[k]
    if (v !== undefined && typeof v !== 'boolean')
      fail(k + ' 需要布尔值 true 或 false')
  }
  if (udp.enabled && legs.length > 2)
    fail('UDP 最多支持两条链路，请关闭 UDP 或减少链路')
  const bw = m['bandwidth-mbps']
  if (bw !== undefined) {
    if (!Array.isArray(bw)) fail('bandwidth-mbps 应为数组')
    bw.forEach((n, i) => int('链路 ' + i + ' 带宽', n, 0, 4294967295))
  }
  const chosen = {}
  for (const [k, allowed] of Object.entries(modes)) {
    const value = k === 'udp.mode' ? udp.mode : m[k]
    if (value === undefined || value === '') continue
    const mode = k === 'udp.mode' ? value : String(value).trim().toLowerCase()
    if (!allowed.includes(mode)) fail(k + ' 可选 ' + allowed.join(' / '))
    chosen[k] = mode
  }
  if ((chosen['scheduler-mode'] || 'aggregation') !== 'aggregation') {
    for (const [key, v] of [
      ['capacity-mode', 'dynamic'],
      ['activation-mode', 'dynamic'],
      ['hol-mode', 'completion'],
    ])
      if (chosen[key] === v)
        fail(key + ' 为 ' + v + ' 时需使用 aggregation 调度')
  }
  if (chosen['path-aware-mode'] === 'disabled' && m['experimental-path-aware'])
    fail('已禁用路径感知，请关闭实验性路径感知')
  const budget = m['bounded-rescue-budget-basis-points']
  int('救援预算', budget, 0, 65535)
  if (chosen['bounded-rescue-mode'] !== 'disabled') {
    if (budget && !rescueBudgets.includes(budget))
      fail('救援预算可选 ' + rescueBudgets.join('、') + ' 基点')
    if (m['bounded-rescue-burst-bytes'] > (m['chunk-size'] || 65536))
      fail('救援突发字节数不能超过分块大小')
  }
  for (const k of [
    'activation-threshold-mbps',
    'chunk-size',
    'queue-frames',
    'max-reorder-frames',
    'max-inflight-frames',
    'bounded-rescue-burst-bytes',
  ])
    int(k, m[k], 0, Number.MAX_SAFE_INTEGER)
  if (udp['max-datagram-size'] !== 0)
    int('UDP 数据报大小', udp['max-datagram-size'], 512, 16384)
  int(
    'UDP 复制阈值',
    udp['adaptive-duplicate-threshold'],
    0,
    udp['max-datagram-size'] || 16384,
  )
  for (const k of [
    'activation-window',
    'ack-interval',
    'retransmit-timeout',
    'recovery-timeout',
    'redial-interval',
    'startup-grace',
    'udp.idle-timeout',
  ]) {
    const value = k === 'udp.idle-timeout' ? udp['idle-timeout'] : m[k]
    if (value === undefined || value === '') continue
    const t = duration(value)
    if (!Number.isFinite(t) || (t === 0 && k !== 'startup-grace'))
      fail(k + ' 请填写有效时长，如 500ms 或 2s')
    if (k === 'startup-grace' && t > 10000) fail('启动宽限期不能超过 10s')
    if (k === 'redial-interval' && (t < 100 || t > 30000))
      fail('重拨间隔应在 100ms–30s 之间')
    if (k === 'udp.idle-timeout' && (t < 5000 || t > 3600000))
      fail('UDP 空闲超时应在 5s–1h 之间')
  }
}
