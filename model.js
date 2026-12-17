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

// Work on a clone so a failed YAML edit cannot partially unlink the node.
export function withoutNode(doc, data, index) {
  const next = doc.clone()
  const name = data.proxies[index].name
  for (const [i, group] of (data['proxy-groups'] || []).entries()) {
    if (!group.proxies?.includes(name)) continue
    const path = ['proxy-groups', i, 'proxies']
    if (isAlias(next.getIn(path))) {
      next.setIn(path, next.createNode(group.proxies.filter((n) => n !== name)))
      continue
    }
    for (let j = group.proxies.length - 1; j >= 0; j--) {
      if (group.proxies[j] === name) next.deleteIn([...path, j])
    }
  }
  next.deleteIn(['proxies', index])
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
