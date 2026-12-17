import { BlockList, isIP } from 'node:net'

export const defaults = { paused: false, until: null, allow: [], audit: true }

function parseRule(rule) {
  if (typeof rule !== 'string' || rule.length > 50 || rule.includes('%')) return
  const [ip, prefix, ...extra] = rule.split('/')
  const family = isIP(ip)
  if (!family || extra.length) return
  const size = family === 4 ? 32 : 128
  if (
    prefix !== undefined &&
    (!/^(0|[1-9]\d{0,2})$/.test(prefix) || Number(prefix) > size)
  )
    return
  return { ip, family, bits: prefix === undefined ? size : Number(prefix) }
}

export function policy(input) {
  const { paused, until, allow, audit } = input || {}
  if (
    typeof paused !== 'boolean' ||
    typeof audit !== 'boolean' ||
    !(
      until === null ||
      (Number.isSafeInteger(until) && until > 0 && until < 253402300800000)
    ) ||
    !Array.isArray(allow) ||
    allow.length > 100 ||
    !allow.every(parseRule)
  )
    return
  return { paused, until, allow: [...new Set(allow)], audit }
}

export function clientAddress(header) {
  if (typeof header !== 'string' || header.includes('%') || !isIP(header))
    return ''
  if (isIP(header) === 4) return header
  const canonical = new URL('http://[' + header + ']/').hostname.slice(1, -1)
  if (!canonical.startsWith('::ffff:')) return canonical
  return canonical
    .slice(7)
    .split(':')
    .flatMap((h) => {
      const n = parseInt(h, 16)
      return [n >> 8, n & 255]
    })
    .join('.')
}

export function mask(ip) {
  if (!ip) return '未知'
  if (isIP(ip) === 4) return ip.replace(/\.\d+$/, '.*')
  const [left, right] = ip.split('::')
  const a = left ? left.split(':') : []
  if (right !== undefined) {
    const b = right ? right.split(':') : []
    a.push(...Array(8 - a.length - b.length).fill('0'), ...b)
  }
  return a.slice(0, 3).join(':') + '::/48'
}

export function decision(settings, ip, now) {
  if (settings.paused) return 'paused'
  if (settings.until !== null && now >= settings.until) return 'expired'
  if (!settings.allow.length) return 'allowed'
  if (!ip) return 'unknown'
  const family = isIP(ip)
  const type = family === 4 ? 'ipv4' : 'ipv6'
  const matches = new BlockList()
  for (const rule of settings.allow) {
    const parsed = parseRule(rule)
    if (parsed?.family === family)
      matches.addSubnet(parsed.ip, parsed.bits, type)
  }
  return matches.check(ip, type) ? 'allowed' : 'denied'
}
