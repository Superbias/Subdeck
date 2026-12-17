import { verifySmp, modes, rescueBudgets } from './smp3.js'
// UI metadata only. Optional fields are never materialized until edited.
export const families = [
  [
    '常用协议',
    {
      vless: 'VLESS',
      vmess: 'VMess',
      trojan: 'Trojan',
      ss: 'Shadowsocks',
      ssr: 'ShadowsocksR',
      hysteria2: 'Hysteria2',
      socks5: 'SOCKS5',
      http: 'HTTP',
    },
  ],
  [
    '传输与组合',
    {
      smp3: 'SMP3',
      mieru: 'Mieru',
      snell: 'Snell',
      anytls: 'AnyTLS',
      hysteria: 'Hysteria',
      tuic: 'TUIC',
      shadowquic: 'ShadowQUIC',
      sudoku: 'Sudoku',
      trusttunnel: 'TrustTunnel',
    },
  ],
  [
    '隧道与组网',
    {
      wireguard: 'WireGuard',
      ssh: 'SSH',
      masque: 'MASQUE',
      openvpn: 'OpenVPN',
      easytier: 'EasyTier',
      tailscale: 'Tailscale',
      zerotier: 'ZeroTier',
    },
  ],
  ['特殊出站', { direct: 'DIRECT', dns: 'DNS', rematch: 'Rematch' }],
]
export const titles = Object.assign(
  Object.create(null),
  ...families.map((f) => f[1]),
)
const local = ['easytier', 'tailscale', 'zerotier', 'direct', 'dns', 'rematch']
export const usesAddress = (t) => Object.hasOwn(titles, t) && !local.includes(t)
const f = (key, label, kind = 'text', hint = '') => ({ key, label, kind, hint })
const secret = (key, label) => f(key, label, 'secret')
const num = (key, label, hint) => f(key, label, 'number', hint)
const bool = (key, label) => f(key, label, 'boolean')
const multi = (key, label) => f(key, label, 'list', '多项用逗号分隔')
const select = (key, label, ...values) => f(key, label, values)
const user = f('username', '用户名'),
  pwd = secret('password', '密码'),
  uuid = secret('uuid', 'UUID')
const cipher = f('cipher', '加密方式', 'text', '例如 aes-256-gcm')
const rate = [
  f('up', '上行速率', 'text', '10 Mbps'),
  f('down', '下行速率', 'text', '50 Mbps'),
]
const ports = [f('ports', '跳跃端口范围', 'text', '443-8443'), ...rate]
const ipKeys = [
  f('ip', '本地 IPv4'),
  f('ipv6', '本地 IPv6'),
  secret('private-key', '私钥'),
  f('public-key', '公钥'),
]
const dns = [
  num('mtu', 'MTU'),
  bool('remote-dns-resolve', '远端解析'),
  multi('dns', 'DNS 服务器'),
]
const credentials = [user, pwd]
const obfs = [f('obfs', '混淆模式'), secret('obfs-password', '混淆密码')]
const congestion = select(
  'congestion-controller',
  '拥塞控制',
  'bbr',
  'cubic',
  'new_reno',
)
const pem = (key, label) => f(key, label, 'multiline', '粘贴内容或填写路径')
const base = {
  vless: [
    uuid,
    select('flow', '流控', 'xtls-rprx-vision'),
    f('encryption', '加密参数'),
    select('packet-encoding', '数据包编码', 'xudp', 'packetaddr'),
  ],
  vmess: [
    uuid,
    num('alterId', '额外 ID'),
    select(
      'cipher',
      '加密方式',
      'auto',
      'aes-128-gcm',
      'chacha20-poly1305',
      'none',
      'zero',
    ),
    select('packet-encoding', '数据包编码', 'xudp', 'packetaddr'),
    bool('global-padding', '全局填充'),
    bool('authenticated-length', '长度认证'),
  ],
  trojan: [pwd],
  ss: [
    cipher,
    pwd,
    f('plugin', '插件', 'text', 'obfs / v2ray-plugin'),
    f('plugin-opts.mode', '插件模式'),
    f('plugin-opts.host', '插件域名'),
    f('plugin-opts.path', '插件路径'),
    bool('plugin-opts.tls', '插件 TLS'),
    bool('udp-over-tcp', 'UDP over TCP'),
  ],
  ssr: [
    cipher,
    pwd,
    f('protocol', '协议'),
    f('protocol-param', '协议参数'),
    f('obfs', '混淆'),
    f('obfs-param', '混淆参数'),
  ],
  http: credentials,
  socks5: credentials,
  snell: [
    secret('psk', '预共享密钥'),
    num('version', '版本'),
    bool('reuse', '连接复用'),
    f('obfs-opts.mode', '混淆模式'),
    f('obfs-opts.host', '混淆域名'),
    secret('obfs-opts.password', '混淆密码'),
  ],
  mieru: [
    ...credentials,
    select('transport', '传输方式', 'TCP', 'UDP'),
    f('port-range', '端口范围'),
    select(
      'multiplexing',
      '多路复用',
      'MULTIPLEXING_OFF',
      'MULTIPLEXING_LOW',
      'MULTIPLEXING_MIDDLE',
      'MULTIPLEXING_HIGH',
    ),
    select(
      'handshake-mode',
      '握手模式',
      'HANDSHAKE_STANDARD',
      'HANDSHAKE_NO_WAIT',
    ),
    f('traffic-pattern', '流量模式'),
  ],
  hysteria2: [pwd, num('hop-interval', '跳跃间隔（秒）'), ...ports, ...obfs],
  hysteria: [
    secret('auth-str', '认证字符串'),
    f('protocol', '传输协议'),
    ...ports,
    f('obfs', '混淆'),
    bool('fast-open', '快速打开'),
  ],
  anytls: [
    pwd,
    num('idle-session-check-interval', '空闲检查间隔'),
    num('idle-session-timeout', '空闲超时'),
    num('min-idle-session', '最小空闲会话数'),
  ],
  tuic: [
    uuid,
    pwd,
    secret('token', 'v4 令牌'),
    select('udp-relay-mode', 'UDP 中继', 'native', 'quic'),
    congestion,
    bool('reduce-rtt', '降低握手延迟'),
    bool('disable-sni', '关闭 SNI'),
    num('request-timeout', '请求超时'),
  ],
  shadowquic: [
    ...credentials,
    multi('quic-versions', 'QUIC 版本'),
    congestion,
    bool('zero-rtt', '0-RTT'),
    bool('udp-over-stream', '流式 UDP'),
    ...rate,
  ],
  trusttunnel: [
    ...credentials,
    bool('quic', '启用 QUIC'),
    congestion,
    num('max-connections', '最大连接数'),
    num('min-streams', '最小流数'),
    num('max-streams', '最大流数'),
  ],
  sudoku: [
    secret('key', '密钥'),
    f('aead-method', 'AEAD 算法'),
    num('padding-min', '最小填充'),
    num('padding-max', '最大填充'),
    f('table-type', '表类型'),
    f('httpmask.mode', 'HTTP 伪装模式'),
    f('httpmask.host', '伪装域名'),
    f('httpmask.path-root', '路径前缀'),
    bool('httpmask.tls', '伪装 TLS'),
  ],
  ssh: [
    ...credentials,
    pem('private-key', 'SSH 私钥'),
    secret('private-key-passphrase', '私钥口令'),
    multi('host-key', '主机公钥'),
    multi('host-key-algorithms', '主机密钥算法'),
  ],
  wireguard: [
    ...ipKeys,
    secret('pre-shared-key', '预共享密钥'),
    multi('allowed-ips', '允许的网段'),
    f('reserved', '保留字节', 'bytes', '例如 1,2,3'),
    num('persistent-keepalive', '保活间隔'),
    ...dns,
  ],
  masque: [
    ...ipKeys,
    select('network', '网络', 'h3', 'h2', 'h3-l4proxy'),
    ...dns,
  ],
  openvpn: [
    ...credentials,
    select('proto', '传输协议', 'udp', 'tcp'),
    cipher,
    multi('data-ciphers', '数据加密套件'),
    f('auth', '认证算法'),
    pem('ca', 'CA 证书'),
    pem('cert', '客户端证书'),
    pem('key', '客户端私钥'),
    pem('tls-auth', 'TLS 认证'),
    ...dns,
  ],
  easytier: [
    f('network-name', '网络名'),
    secret('network-secret', '网络密钥'),
    f('hostname', '主机名'),
    f('ipv4', 'IPv4 地址'),
    bool('dhcp', '自动分配地址'),
    multi('peers', '对端地址'),
    bool('secure-mode', '安全模式'),
    bool('accept-dns', '接受 DNS'),
    num('mtu', 'MTU'),
  ],
  tailscale: [
    f('hostname', '主机名'),
    secret('auth-key', '授权密钥'),
    f('control-url', '控制服务地址'),
    f('state-dir', '状态目录'),
    bool('ephemeral', '临时节点'),
    bool('accept-routes', '接受路由'),
    f('exit-node', '出口节点'),
    bool('exit-node-allow-lan-access', '允许访问局域网'),
  ],
  zerotier: [
    f('network', '网络 ID'),
    secret('identity-secret', '身份密钥'),
    f('state-dir', '状态目录'),
    num('primary-port', '主端口'),
    num('secondary-port', '备用端口'),
    bool('low-bandwidth', '低带宽模式'),
    ...dns,
  ],
  smp3: [
    pwd,
    num('max-active-legs', '最大链路数', '默认 16，最多 256'),
    bool('udp.enabled', 'UDP 转发'),
    f('leg1-fallback', 'Leg 1 备用代理', 'child'),
  ],
  rematch: [
    f('target-rematch-name', '重匹配名称'),
    f('target-sub-rule', '目标子规则'),
  ],
}
function smpOptions(add) {
  const mode = (k, label) => select(k, label, ...modes[k])
  const timing = (k, label, hint) => f(k, label, 'text', hint)
  add(0, '组合链路', f('legs', '组合链路', 'legs'))
  add(
    1,
    '调度与激活',
    mode('scheduler-mode', '调度模式'),
    mode('capacity-mode', '容量模式'),
    mode('activation-mode', '激活模式'),
    mode('hol-mode', '队头阻塞处理'),
    num('activation-threshold-mbps', '激活阈值 Mbps', '80'),
    timing('activation-window', '激活窗口', '1s'),
  )
  add(
    1,
    '启动策略',
    mode('startup-policy', '启动策略'),
    f('startup-preferred-leg', '首选链路', 'legIndex'),
    timing('startup-grace', '启动宽限期', '如 500ms，最大 10s'),
  )
  add(
    1,
    'UDP 参数',
    mode('udp.mode', 'UDP 模式'),
    num('udp.max-datagram-size', '数据报上限', '512–16384'),
    timing('udp.idle-timeout', '空闲超时', '2m'),
    num('udp.adaptive-duplicate-threshold', '自适应复制阈值'),
  )
  add(
    2,
    '救援预算',
    mode('bounded-rescue-mode', '救援模式'),
    {
      ...f('bounded-rescue-budget-basis-points', '预算（基点）', 'budget'),
      values: rescueBudgets,
    },
    num('bounded-rescue-burst-bytes', '突发字节数', '不超过分块大小'),
  )
  add(
    2,
    '传输与恢复',
    num('chunk-size', '分块大小（字节）', '65536'),
    num('queue-frames', '队列帧数'),
    num('max-reorder-frames', '重排帧数上限'),
    num('max-inflight-frames', '在途帧数上限'),
    timing('ack-interval', '确认间隔', '20ms'),
    timing('retransmit-timeout', '重传超时', '1500ms'),
    timing('recovery-timeout', '恢复超时', '15s'),
    timing('redial-interval', '重拨间隔', '1s'),
  )
  add(
    2,
    '路径与兼容性',
    mode('path-aware-mode', '路径感知模式'),
    bool('experimental-path-aware', '实验性路径感知'),
    bool('experimental-arrival-feedback', '到达反馈诊断'),
    bool('allow-path-rtt-v4-fallback', '允许回退 V4'),
    bool('allow-path-rtt-v4-fallback-on-transport-error', '传输错误时允许回退'),
  )
}
const multiplex = ['vless', 'vmess', 'ss', 'trojan']
const tlsSwitch = ['vless', 'vmess', 'http', 'socks5']
const tlsDefault = [
  'trojan',
  'anytls',
  'tuic',
  'hysteria',
  'hysteria2',
  'shadowquic',
  'trusttunnel',
  'masque',
]
const transport = ['vless', 'vmess', 'trojan']
export function groups(m) {
  const t = m.type,
    result = []
  const add = (tab, title, ...fields) => result.push({ tab, title, fields })
  const endpoint =
    usesAddress(t) && !(t === 'wireguard' && Array.isArray(m.peers))
  add(
    0,
    '节点信息',
    f('name', '节点名称', 'text', '例如 香港 01'),
    ...(endpoint
      ? [
          f('server', '服务器地址', 'text', '域名或 IP'),
          num('port', '端口', '1–65535'),
        ]
      : []),
    ...(Object.hasOwn(base, t) ? base[t] : []),
  )
  if (t === 'smp3') smpOptions(add)
  if (transport.includes(t)) {
    const opts = [
      select(
        'network',
        '传输方式',
        'tcp',
        'ws',
        'grpc',
        ...(t === 'trojan' ? [] : ['h2', 'http']),
      ),
    ]
    if (m.network === 'ws')
      opts.push(
        f('ws-opts.path', '路径'),
        f('ws-opts.headers.Host', 'Host'),
        num('ws-opts.max-early-data', '早期数据上限'),
        f('ws-opts.early-data-header-name', '早期数据请求头'),
      )
    if (m.network === 'grpc')
      opts.push(
        f('grpc-opts.grpc-service-name', '服务名'),
        f('grpc-opts.grpc-user-agent', '用户代理'),
      )
    if (m.network === 'h2')
      opts.push(multi('h2-opts.host', '域名'), f('h2-opts.path', '路径'))
    if (m.network === 'http')
      opts.push(
        f('http-opts.method', '方法'),
        multi('http-opts.path', '路径'),
        multi('http-opts.headers.Host', 'Host'),
      )
    add(1, '传输层', ...opts)
  }
  if (tlsSwitch.includes(t) || tlsDefault.includes(t)) {
    const opts = tlsSwitch.includes(t) ? [bool('tls', 'TLS')] : []
    if (m.tls || tlsDefault.includes(t)) {
      if (t !== 'socks5')
        opts.push(
          f(
            ['vless', 'vmess'].includes(t) ? 'servername' : 'sni',
            '服务器名称 / SNI',
          ),
        )
      if (t !== 'shadowquic')
        opts.push(bool('skip-cert-verify', '跳过证书验证'))
      if (!['http', 'socks5'].includes(t)) opts.push(multi('alpn', 'ALPN'))
      if ([...transport, 'anytls', 'trusttunnel'].includes(t))
        opts.push(
          f(
            'client-fingerprint',
            '客户端指纹',
            'text',
            'chrome / firefox / safari',
          ),
        )
      if (
        !['tuic', 'shadowquic', 'masque', 'anytls', 'trusttunnel'].includes(t)
      )
        opts.push(f('fingerprint', '证书指纹'))
      if (transport.includes(t))
        opts.push(
          f('reality-opts.public-key', 'Reality 公钥'),
          f('reality-opts.short-id', 'Reality Short ID'),
        )
    }
    add(1, 'TLS 与安全', ...opts)
  }
  if (multiplex.includes(t)) {
    add(
      2,
      '多路复用',
      bool('smux.enabled', '启用 SMUX'),
      ...(m.smux?.enabled
        ? [
            select('smux.protocol', '协议', 'h2mux', 'smux', 'yamux'),
            num('smux.max-connections', '最大连接数'),
            num('smux.min-streams', '最小流数'),
            num('smux.max-streams', '最大流数'),
            bool('smux.padding', '填充'),
          ]
        : []),
    )
  }
  if (Object.hasOwn(titles, t) && !['dns', 'rematch'].includes(t)) {
    const fields = []
    if (!['smp3', 'direct'].includes(t))
      fields.push(f('dialer-proxy', '链式代理', 'proxy'))
    if (t !== 'smp3' && t !== 'http') fields.push(bool('udp', 'UDP 转发'))
    fields.push(
      select(
        'ip-version',
        'IP 版本',
        'dual',
        'ipv4',
        'ipv6',
        'ipv4-prefer',
        'ipv6-prefer',
      ),
      f('interface-name', '网络接口'),
      num('routing-mark', '路由标记'),
      bool('tfo', 'TCP Fast Open'),
      bool('mptcp', '多路径 TCP'),
    )
    add(2, '连接选项', ...fields)
  }
  return result
}
export function fresh(type) {
  const m = { name: '', type }
  if (usesAddress(type))
    Object.assign(m, {
      server: '',
      port:
        { ssh: 22, socks5: 1080, http: 8080, wireguard: 51820, openvpn: 1194 }[
          type
        ] || 443,
    })
  switch (type) {
    case 'vless':
    case 'vmess':
      Object.assign(m, { network: 'tcp', tls: true })
      if (type === 'vmess') Object.assign(m, { cipher: 'auto', alterId: 0 })
      break
    case 'smp3':
      Object.assign(m, {
        legs: [{ proxy: '' }, { proxy: '' }],
        'scheduler-mode': 'aggregation',
        port: 24444,
      })
      break
    case 'ss':
    case 'ssr':
      m.cipher = 'aes-256-gcm'
      if (type === 'ssr')
        Object.assign(m, {
          cipher: 'aes-256-cfb',
          protocol: 'origin',
          obfs: 'plain',
        })
      break
    case 'snell':
      m.version = 4
      break
    case 'mieru':
      m.transport = 'TCP'
      break
    case 'openvpn':
      m.proto = 'udp'
      break
  }
  return m
}
const required = {
  vless: ['uuid'],
  vmess: ['uuid'],
  ss: ['cipher', 'password'],
  ssr: ['cipher', 'password', 'protocol', 'obfs'],
  snell: ['psk'],
  mieru: ['username', 'password'],
  trojan: ['password'],
  anytls: ['password'],
  hysteria2: ['password'],
  smp3: ['password'],
  shadowquic: ['username', 'password'],
  sudoku: ['key'],
  ssh: ['username'],
  easytier: ['network-name'],
  zerotier: ['network'],
  wireguard: ['private-key'],
  trusttunnel: ['username', 'password'],
}
export function mandatory(m, key) {
  if (key === 'name') return true
  if (key === 'server' || key === 'port')
    return (
      usesAddress(m.type) &&
      !(m.type === 'wireguard' && m.peers?.length) &&
      !(key === 'port' && m.type === 'mieru' && m['port-range'])
    )
  return Object.hasOwn(required, m.type) && required[m.type].includes(key)
}
export function verifyNode(m) {
  if (
    !m ||
    typeof m.type !== 'string' ||
    !m.type.trim() ||
    typeof m.name !== 'string' ||
    !m.name.trim() ||
    m.name.includes(',')
  )
    throw Error('请填写协议和名称，名称不能包含逗号')
  const fail = (msg) => {
    throw Error(m.name + ' · ' + msg)
  }
  for (const k of [
    'server',
    'port',
    ...(Object.hasOwn(required, m.type) ? required[m.type] : []),
  ]) {
    if (mandatory(m, k) && !String(m[k] ?? '').trim()) fail('请填写 ' + k)
  }
  if (m.server != null && (typeof m.server !== 'string' || /\s/.test(m.server)))
    fail('服务器地址不能包含空格或换行')
  if (
    m.port != null &&
    (!Number.isInteger(m.port) || m.port < 1 || m.port > 65535)
  )
    fail('端口范围为 1–65535')
  if (
    m.type === 'tuic' &&
    !((m.uuid && m.password && !m.token) || (m.token && !m.uuid && !m.password))
  )
    fail('TUIC v4 填写令牌，v5 填写 UUID 和密码，二选一')
  if (m.type === 'wireguard' && !m.peers?.length && !m['public-key'])
    fail('请填写对端公钥')
  if (m.type === 'ssh' && !m.password && !m['private-key'])
    fail('请填写密码或 SSH 私钥')
  if (
    m.type === 'rematch' &&
    !m['target-sub-rule'] &&
    !m['target-rematch-name']
  )
    fail('请指定重匹配名称或目标子规则')
  if (m.type === 'smp3') verifySmp(m, fail)
  if (m['reality-opts']?.['short-id'] && !m['reality-opts']?.['public-key'])
    fail('请填写 Reality 公钥')
}
export function checkChains(nodes, groups = []) {
  const adj = new Map(
    nodes.map((n) => [
      n.name,
      [
        n['dialer-proxy'],
        n['leg1-fallback'],
        ...(Array.isArray(n.legs)
          ? n.legs.map((l) => (typeof l === 'string' ? l : l?.proxy))
          : []),
      ].filter(Boolean),
    ]),
  )
  for (const n of nodes) {
    if (n.type !== 'smp3') continue
    for (const key of [
      n['leg1-fallback'],
      ...(n.legs || []).map((l) => l?.proxy),
    ]) {
      if (key && !adj.has(key))
        throw Error(n.name + ' · ' + key + ' 必须是 proxies 中已定义的子代理')
    }
  }
  for (const group of groups)
    adj.set(
      group.name,
      (group.proxies || []).filter(
        (x) => adj.has(x) || groups.some((g) => g.name === x),
      ),
    )
  const valid = new Set([
    ...adj.keys(),
    ...groups.map((g) => g.name),
    'DIRECT',
    'REJECT',
    'PASS',
    'COMPATIBLE',
    'GLOBAL',
    'REJECT-DROP',
  ])
  const seen = new Set(),
    active = new Set()
  function visit(k) {
    if (active.has(k)) throw Error('存在循环代理链路 · ' + k)
    if (seen.has(k)) return
    active.add(k)
    for (const target of adj.get(k) || []) {
      if (!valid.has(target)) throw Error(k + ' 引用了不存在的代理 ' + target)
      visit(target)
    }
    active.delete(k)
    seen.add(k)
  }
  for (const key of adj.keys()) visit(key)
}
