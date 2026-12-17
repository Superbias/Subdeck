import { checkChains, verifyNode } from './protocols.js'
import { parseDocument, stringify, isMap, isAlias } from 'yaml'
export const keys = ['proxies', 'proxy-groups', 'rules', 'listeners']
export function node(type, i = 0) {
  const creds = {
    vless: {
      uuid: '00000000-0000-4000-8000-00000000000' + i,
      tls: true,
      servername: 'edge.example.com',
      network: 'tcp',
    },
    vmess: {
      uuid: '00000000-0000-4000-8000-000000000000',
      alterId: 0,
      cipher: 'auto',
    },
    ss: { cipher: 'aes-256-gcm', password: '' },
    socks5: { username: '', password: '' },
    mieru: {
      username: '',
      password: '',
      transport: 'TCP',
      multiplexing: 'MULTIPLEXING_LOW',
    },
    snell: { psk: '', version: 4 },
    trojan: { password: '', sni: '' },
    hysteria2: { password: '', sni: '' },
  }
  return { name: '', type, server: '', port: 443, ...creds[type], udp: true }
}
export const blank = {
  'mixed-port': 7890,
  mode: 'rule',
  'allow-lan': false,
  proxies: [],
  'proxy-groups': [],
  rules: ['MATCH,DIRECT'],
}
function sample(second) {
  const nodes = [
    '香港 01',
    '香港 02',
    '东京 01',
    '新加坡 01',
    '洛杉矶 01',
    '首尔 01',
    '东京 02',
    '伦敦 01',
    '法兰克福 01',
    '新加坡 02',
    '悉尼 01',
    '香港 03',
    '洛杉矶 02',
  ]
  const types = [
    'vless',
    'hysteria2',
    'vless',
    'ss',
    'vless',
    'mieru',
    'snell',
    'hysteria2',
    'vless',
    'vless',
    'vless',
    ...(second ? ['socks5', 'socks5'] : ['smp3', 'smp3']),
  ]
  const proxies = nodes.map((name, i) => {
    const t = types[i],
      n = node(t, i % 10)
    n.server =
      [
        'hk',
        'hk',
        'tyo',
        'sg',
        'lax',
        'sel',
        'tyo',
        'lon',
        'fra',
        'sg',
        'syd',
        'hk',
        'lax',
      ][i] +
      name.slice(-2) +
      '.example.com'
    n.name = name
    n.port = [
      443, 8443, 443, 8388, 443, 1080, 443, 8443, 443, 443, 443, 1080, 1080,
    ][i]
    if (i === 6 || i === 5) n.udp = false
    for (const k of ['psk', 'password', 'username'])
      if (k in n) n[k] = 'example'
    if (t === 'smp3')
      return {
        name,
        type: t,
        server: n.server,
        port: 443,
        password: 'example',
        legs: [{ proxy: nodes[i - 11] }, { proxy: nodes[i - 9] }],
        'leg1-fallback': nodes[4],
        'bandwidth-mbps': [100, 50],
        'capacity-mode': 'dynamic',
        'scheduler-mode': 'aggregation',
        udp: { enabled: true, mode: 'adaptive' },
      }
    if (i === 0)
      n['reality-opts'] = { 'public-key': 'demo', 'short-id': '0000' }
    return n
  })
  const groups = [
    '节点选择',
    '自动测速',
    '流媒体',
    '开发服务',
    '即时通讯',
    '人工智能',
    '游戏平台',
    '境外网站',
    '音乐',
    '办公',
    '云存储',
    '广告过滤',
    '兜底策略',
  ].map((name, i) => ({
    name,
    type: i === 1 ? 'url-test' : 'select',
    ...(i === 1 ? { url: 'https://www.example.com/', interval: 300 } : {}),
    proxies:
      i === 0
        ? ['自动测速', ...nodes, 'DIRECT']
        : i === 1
          ? nodes.slice(0, 7)
          : i === 11
            ? ['REJECT', 'DIRECT']
            : ['节点选择', 'DIRECT', nodes[i % 5]],
  }))
  const rules = [
    'DOMAIN-SUFFIX,example.com,开发服务',
    'DOMAIN,video.example.net,流媒体',
    'DOMAIN-KEYWORD,ads,广告过滤',
  ]
  for (let i = 0; i < 9850; i++)
    rules.push(
      'DOMAIN-SUFFIX,site-' +
        (i + 1) +
        '.example.org,' +
        groups[2 + (i % 10)].name,
    )
  rules.push('GEOIP,CN,DIRECT', 'MATCH,兜底策略')
  const listeners = Array.from({ length: 4 }, (_, i) => ({
    name: 'socks-' + (i + 1),
    type: 'socks',
    port: 10801 + i,
    listen: '127.0.0.1',
    proxy: nodes[i],
  }))
  return (
    '# Subdeck · 本地演示数据，仅用于界面预览\n' +
    stringify({
      port: 7890,
      'socks-port': 7891,
      'allow-lan': false,
      mode: 'rule',
      'log-level': 'info',
      'unified-delay': true,
      dns: {
        enable: true,
        'enhanced-mode': 'fake-ip',
        nameserver: ['1.1.1.1', '8.8.8.8'],
      },
      proxies,
      ...(second ? { listeners } : {}),
      'proxy-groups': groups,
      rules,
    })
  )
}
export function samples() {
  return ['main.yml', 'socks.yml'].map((name, i) => ({
    name,
    source: sample(i),
    when: Date.now() - (i ? 86400000 : 720000),
    token: i ? 'demo-socks' : 'demo-main',
    history: [],
    legacy: true,
  }))
}
export function parse(source) {
  const doc = parseDocument(source, { prettyErrors: true, logLevel: 'silent' })
  if (doc.errors.length || doc.warnings.length)
    throw doc.errors[0] || doc.warnings[0]
  if (!isMap(doc.contents)) throw Error('订阅文件的顶层必须是 YAML 映射')
  const data = doc.toJS({ maxAliasCount: 80 })
  for (const k of keys) {
    if (!(k in data)) continue
    if (!Array.isArray(data[k])) throw Error(k + ' 需要是列表')
    for (const [i, r] of data[k].entries()) {
      if (
        k === 'rules'
          ? typeof r !== 'string'
          : !r || typeof r.name !== 'string' || typeof r.type !== 'string'
      )
        throw Error(k + ' 第 ' + (i + 1) + ' 项格式有误')
    }
  }
  for (const g of data['proxy-groups'] || []) {
    if (
      g.proxies !== undefined &&
      (!Array.isArray(g.proxies) ||
        g.proxies.some((p) => typeof p !== 'string'))
    )
      throw Error('策略组成员必须是名称列表')
  }
  return { doc, data }
}
export function dynamicMembers(group) {
  return (
    group.use?.length ||
    group['include-all'] ||
    group['include-all-proxies'] ||
    group['include-all-providers']
  )
}

// Build the preview and the actual edits together. Arrays are edited back to front.
export function nodeRemoval(data, index) {
  const name = data.proxies[index].name
  const edits = [],
    groups = [],
    empty = [],
    detached = [],
    rules = [],
    legs = [],
    noLegs = []
  const remove = (path) => edits.push({ path })
  const set = (path, value) => edits.push({ path, value })
  function detach(
    row,
    path,
    fields = ['proxy', 'dialer-proxy', 'leg1-fallback'],
  ) {
    for (const key of fields)
      if (row?.[key] === name) {
        remove([...path, key])
        detached.push(path.join('.') + '.' + key)
      }
  }
  function members(row, path) {
    if (!Array.isArray(row.proxies)) return
    for (let i = row.proxies.length - 1; i >= 0; i--)
      if (row.proxies[i] === name) remove([...path, 'proxies', i])
  }
  for (const key of ['proxy-groups', 'proxies', 'listeners', 'tunnels']) {
    if (!Array.isArray(data[key])) continue
    data[key].forEach((row, i) => {
      if (key === 'proxies' && i === index) return
      const path = [key, i]
      if (key === 'tunnels' && typeof row === 'string') {
        const parts = row.split(',')
        if (parts.length === 4 && parts[3].trim() === name) {
          set(path, parts.slice(0, 3).join(','))
          detached.push('tunnels.' + i)
        }
        return
      }
      if (!row) return
      detach(row, path)
      if (Array.isArray(row.proxies) && row.proxies.includes(name)) {
        members(row, path)
        if (key === 'proxy-groups') {
          groups.push(row.name)
          if (!dynamicMembers(row) && row.proxies.every((n) => n === name))
            empty.push(row.name)
        } else detached.push(path.join('.') + '.proxies')
      }
      if (!Array.isArray(row.legs)) return
      const removed = []
      for (let j = row.legs.length - 1; j >= 0; j--) {
        const leg = row.legs[j]
        if (leg !== name && leg?.proxy !== name) continue
        removed.push(j)
        remove([...path, 'legs', j])
        if (
          Array.isArray(row['bandwidth-mbps']) &&
          row['bandwidth-mbps'].length > j
        )
          remove([...path, 'bandwidth-mbps', j])
      }
      if (!removed.length) return
      legs.push(row.name)
      const left = row.legs.length - removed.length
      if (!left) noLegs.push(row.name)
      if (left < 2 && row['leg1-fallback'] && row['leg1-fallback'] !== name) {
        remove([...path, 'leg1-fallback'])
        detached.push(row.name + ' · leg1-fallback')
      }
      const pref = row['startup-preferred-leg']
      if (removed.includes(pref)) {
        remove([...path, 'startup-preferred-leg'])
        if (row['startup-policy'] === 'preferred')
          remove([...path, 'startup-policy'])
      } else if (Number.isInteger(pref) && removed.some((j) => j < pref)) {
        set(
          [...path, 'startup-preferred-leg'],
          pref - removed.filter((j) => j < pref).length,
        )
      }
    })
  }
  for (const key of ['proxy-providers', 'rule-providers']) {
    for (const [id, row] of Object.entries(data[key] || {})) {
      detach(row, [key, id])
      if (key === 'proxy-providers')
        detach(row?.override, [key, id, 'override'], ['dialer-proxy'])
    }
  }
  function cleanRules(list, path) {
    if (!Array.isArray(list)) return
    for (let i = list.length - 1; i >= 0; i--) {
      if (typeof list[i] !== 'string') continue
      const parts = list[i].split(',').map((s) => s.trim())
      if (parts.length < 2 || parts[0].toUpperCase() === 'SUB-RULE') continue
      if (
        (parts.at(-1) === 'no-resolve' ? parts.at(-2) : parts.at(-1)) === name
      ) {
        rules.push(path.join('.') + ' 第 ' + (i + 1) + ' 条')
        remove([...path, i])
      }
    }
  }
  cleanRules(data.rules, ['rules'])
  for (const [id, list] of Object.entries(data['sub-rules'] || {}))
    cleanRules(list, ['sub-rules', id])
  function dnsTargets(value, path) {
    if (
      [
        'RULES',
        'h3',
        'skip-cert-verify',
        'disable-ipv4',
        'disable-ipv6',
      ].includes(name) ||
      name.includes('=')
    )
      return
    if (Array.isArray(value))
      return value.forEach((v, i) => dnsTargets(v, [...path, i]))
    if (typeof value !== 'string' || !value.includes('#')) return
    const pos = value.indexOf('#'),
      args = value.slice(pos + 1).split('&')
    const rest = args.filter((v) => v !== name)
    if (rest.length === args.length) return
    set(path, value.slice(0, pos) + (rest.length ? '#' + rest.join('&') : ''))
    detached.push(path.join('.'))
  }
  for (const key of [
    'nameserver',
    'fallback',
    'default-nameserver',
    'proxy-server-nameserver',
    'direct-nameserver',
  ])
    dnsTargets(data.dns?.[key], ['dns', key])
  for (const key of ['nameserver-policy', 'proxy-server-nameserver-policy'])
    for (const [id, value] of Object.entries(data.dns?.[key] || {}))
      dnsTargets(value, ['dns', key, id])
  remove(['proxies', index])
  return { edits, groups, empty, detached, rules, legs, noLegs }
}

export function withoutNode(doc, data, index, plan = nodeRemoval(data, index)) {
  const next = doc.clone()
  for (const { path, value } of plan.edits) {
    // Materialize a shared alias locally instead of modifying unrelated users.
    for (let i = 1; i < path.length; i++) {
      const prefix = path.slice(0, i)
      if (isAlias(next.getIn(prefix)))
        next.setIn(prefix, next.createNode(prefix.reduce((v, k) => v[k], data)))
    }
    if (value === undefined) next.deleteIn(path)
    else next.setIn(path, value)
  }
  return next
}
export function validate(data) {
  for (const n of data.proxies || []) verifyNode(n)
  checkChains(data.proxies || [], data['proxy-groups'])
  const names = new Set([
    'DIRECT',
    'REJECT',
    'REJECT-DROP',
    'PASS',
    'COMPATIBLE',
    'GLOBAL',
  ])
  for (const row of [
    ...(data.proxies || []),
    ...(data['proxy-groups'] || []),
  ]) {
    if (!row.name.trim() || names.has(row.name))
      throw Error('节点或策略组名称为空或重复 ' + row.name)
    names.add(row.name)
  }
  for (const r of [...(data.proxies || []), ...(data.listeners || [])]) {
    if (
      r.port != null &&
      (!Number.isInteger(r.port) || r.port < 1 || r.port > 65535)
    )
      throw Error(r.name + ' 端口超出范围')
  }
  for (const g of data['proxy-groups'] || []) {
    if (g.proxies?.length === 0 && !dynamicMembers(g))
      throw Error('策略组「' + g.name + '」为空，请添加成员或删除该组后再发布')
    for (const n of g.proxies || [])
      if (!names.has(n))
        throw Error(g.name + ' 引用了不存在的节点或策略组 ' + n)
  }
  for (const [i, r] of (data.rules || []).entries()) {
    const parts = r.split(',')
    if (parts.length < 2 || !parts.at(-1).trim())
      throw Error('第 ' + (i + 1) + ' 条规则不完整')
    if (
      /^(DOMAIN(-SUFFIX|-KEYWORD)?|IP-CIDR6?|GEOIP|MATCH|DST-PORT),/.test(r)
    ) {
      const target = parts.at(-1) === 'no-resolve' ? parts.at(-2) : parts.at(-1)
      if (!names.has(target.trim()))
        throw Error('第 ' + (i + 1) + ' 条规则的策略不存在 ' + target)
    }
  }
}
