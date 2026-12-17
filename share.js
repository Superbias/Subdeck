// Parse one pasted URI locally. Never request a subscription or contact its host.
function decode64(value) {
  const raw = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
  return new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(raw, (c) => c.charCodeAt(0)),
  )
}
function transport(m, p) {
  const net = p.type || 'tcp'
  if (!['tcp', 'ws', 'grpc', 'h2', 'http'].includes(net))
    throw Error('该传输方式请使用节点 YAML 导入')
  m.network = net
  if (net === 'ws')
    m['ws-opts'] = {
      path: p.path || '/',
      ...(p.host ? { headers: { Host: p.host } } : {}),
    }
  if (net === 'grpc')
    m['grpc-opts'] = { 'grpc-service-name': p.serviceName || p.path || '' }
  if (net === 'h2')
    m['h2-opts'] = { path: p.path || '/', host: p.host ? [p.host] : [] }
  if (net === 'http')
    m['http-opts'] = {
      path: [p.path || '/'],
      ...(p.host ? { headers: { Host: [p.host] } } : {}),
    }
  if (m.type !== 'trojan') m.tls = ['tls', 'reality'].includes(p.security)
  if (p.flow) m.flow = p.flow
  if (p.fp) m['client-fingerprint'] = p.fp
  if (p.pbk)
    m['reality-opts'] = { 'public-key': p.pbk, 'short-id': p.sid || '' }
  if (p.security === 'reality' && !p.pbk) throw Error('Reality 链接缺少公钥')
}
export function fromLink(input) {
  let url = input.trim()
  if (!url || /\s/.test(url)) throw Error('每次请粘贴一条完整链接')
  try {
    if (url.startsWith('vmess://')) {
      const v = JSON.parse(decode64(url.slice(8).split('#')[0]))
      const m = {
        type: 'vmess',
        name: v.ps || v.add,
        server: v.add,
        port: Number(v.port),
        uuid: v.id,
        alterId: Number(v.aid || 0),
        cipher: v.scy || 'auto',
      }
      transport(m, {
        type: v.net,
        security: v.tls,
        fp: v.fp,
        path: v.path,
        host: v.host,
      })
      if (v.sni) m.servername = v.sni
      if (v.alpn) m.alpn = String(v.alpn).split(',')
      return m
    }
    if (url.startsWith('ss://') && !url.split('#')[0].includes('@')) {
      const [a, b] = url.slice(5).split('#')
      const decoded = decode64(a),
        i = decoded.lastIndexOf('@')
      if (i < 0) throw Error()
      url =
        'ss://' +
        encodeURIComponent(decoded.slice(0, i)) +
        '@' +
        decoded.slice(i + 1) +
        (b ? '#' + b : '')
    }
    const u = new URL(url),
      p = Object.fromEntries(u.searchParams)
    const type = u.protocol === 'hy2:' ? 'hysteria2' : u.protocol.slice(0, -1)
    if (
      ![
        'vless',
        'trojan',
        'hysteria2',
        'ss',
        'socks5',
        'http',
        'https',
        'tuic',
        'anytls',
      ].includes(type)
    )
      throw Error('暂不支持此分享格式，请使用节点 YAML')
    const username = decodeURIComponent(u.username),
      password = decodeURIComponent(u.password)
    const m = {
      type: type === 'https' ? 'http' : type,
      name: decodeURIComponent(u.hash.slice(1)) || u.hostname,
      server: u.hostname.replace(/^\[|\]$/g, ''),
      port: Number(u.port || { http: 80, socks5: 1080 }[type] || 443),
    }
    if (type === 'vless' || type === 'tuic') m.uuid = username
    if (type === 'tuic') m.password = password
    if (type === 'https') m.tls = true
    if (['http', 'https', 'socks5'].includes(type) && username)
      Object.assign(m, { username, password })
    if (['trojan', 'anytls', 'hysteria2'].includes(type))
      m.password = username + (password ? ':' + password : '')
    if (type === 'ss') {
      const pair = password
        ? username + ':' + password
        : username.includes(':')
          ? username
          : decode64(username)
      const i = pair.indexOf(':')
      if (i < 1) throw Error()
      m.cipher = pair.slice(0, i)
      m.password = pair.slice(i + 1)
    }
    if (type === 'vless' || type === 'trojan') transport(m, p)
    if (p.sni) m[type === 'vless' ? 'servername' : 'sni'] = p.sni
    if (p.alpn) m.alpn = p.alpn.split(',')
    if (p.obfs) m.obfs = p.obfs
    if (p['obfs-password']) m['obfs-password'] = p['obfs-password']
    if (p.insecure || p.allowInsecure)
      m['skip-cert-verify'] = ['1', 'true'].includes(
        p.insecure || p.allowInsecure,
      )
    if (p.encryption && p.encryption !== 'none') m.encryption = p.encryption
    const other = Object.keys(p).filter(
      (k) =>
        ![
          'type',
          'security',
          'sni',
          'fp',
          'flow',
          'pbk',
          'sid',
          'host',
          'path',
          'serviceName',
          'alpn',
          'obfs',
          'obfs-password',
          'allowInsecure',
          'insecure',
          'encryption',
        ].includes(k),
    )
    if (other.length)
      throw Error('存在未支持的参数 ' + other.join('、') + '，请使用节点 YAML')
    return m
  } catch (e) {
    if (/[\u4e00-\u9fa5]/.test(e.message)) throw e
    throw Error('无法解析链接，请检查格式或使用节点 YAML')
  }
}
