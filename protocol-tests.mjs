import assert from 'node:assert/strict'
import test from 'node:test'
import { fromLink } from './share.js'
import { checkChains, verifyNode, titles, groups, fresh } from './protocols.js'
import { samples, parse, validate, withoutNode } from './model.js'

test('Deleting a node unlinks exact matches across groups without editing the original', () => {
  const { doc, data } = parse(`proxies:
  - {name: HK, type: direct}
  - {name: HK2, type: direct}
proxy-groups:
  - {name: A, type: select, proxies: &members [HK, HK2, HK, DIRECT]}
  - {name: B, type: fallback, proxies: *members}
  - name: C
    type: select
    proxies:
      - HK
      - A # keep this comment
  - {name: D, type: select, proxies: [HK], use: [remote]}
rules: [ 'MATCH,C' ]
`)
  const updated = withoutNode(doc, data, 0).toString()
  assert.match(updated, /keep this comment/)
  const result = parse(updated).data
  assert.deepEqual(
    result['proxy-groups'].map((g) => g.proxies),
    [['HK2', 'DIRECT'], ['HK2', 'DIRECT'], ['A'], []],
  )
  assert.deepEqual(result.rules, data.rules)
  assert.equal(result.proxies[0].name, 'HK2')
  assert.equal(doc.get('proxies').items.length, 2)
  validate(result)
  delete result['proxy-groups'][3].use
  assert.throws(() => validate(result), /为空/)
})

test('Deletion cleans named dependencies and keeps unrelated targets and DNS parameters', () => {
  const { data, doc } = parse(`proxies:
  - {name: HK, type: direct}
  - {name: US, type: direct, dialer-proxy: HK}
  - {name: Multi, type: smp3, legs: [{proxy: HK}, {proxy: US}], bandwidth-mbps: [4, 9], startup-preferred-leg: 1, leg1-fallback: Other}
  - {name: Single, type: smp3, legs: [{proxy: HK}], startup-policy: preferred, startup-preferred-leg: 0}
  - {name: Backup, type: smp3, leg1-fallback: HK}
listeners: [{name: Entry, type: socks, proxy: HK, port: 7890}]
proxy-providers: {A: {proxy: HK, override: {dialer-proxy: HK}}}
rule-providers: {B: {proxy: HK}}
tunnels: ['tcp,127.0.0.1:1000,example.org:443,HK', {proxy: HK, target: 'example.org:443'}]
dns:
  nameserver: ['https://dns.test/query#HK&ecs=192.0.2.0/24']
  nameserver-policy: {example: 'tls://dns.test#HK'}
rules: ['DOMAIN,HK,US','IP-CIDR,192.0.2.0/24,HK,no-resolve','SUB-RULE,(NETWORK,tcp),HK','MATCH,HK']
sub-rules: {HK: ['MATCH,HK', 'MATCH,US']}
`)
  const r = parse(withoutNode(doc, data, 0).toString()).data
  assert.deepEqual(r.rules, ['DOMAIN,HK,US', 'SUB-RULE,(NETWORK,tcp),HK'])
  assert.deepEqual(r['sub-rules'].HK, ['MATCH,US'])
  assert.deepEqual(r.proxies[0], { name: 'US', type: 'direct' })
  assert.deepEqual(r.proxies[1], {
    name: 'Multi',
    type: 'smp3',
    legs: [{ proxy: 'US' }],
    'bandwidth-mbps': [9],
    'startup-preferred-leg': 0,
  })
  assert.deepEqual(r.proxies[2], { name: 'Single', type: 'smp3', legs: [] })
  assert.equal(r.proxies[3]['leg1-fallback'], undefined)
  assert.deepEqual(r.listeners, [{ name: 'Entry', type: 'socks', port: 7890 }])
  assert.deepEqual(r['proxy-providers'].A, { override: {} })
  assert.deepEqual(r['rule-providers'].B, {})
  assert.deepEqual(r.tunnels, [
    'tcp,127.0.0.1:1000,example.org:443',
    { target: 'example.org:443' },
  ])
  assert.deepEqual(r.dns.nameserver, [
    'https://dns.test/query#ecs=192.0.2.0/24',
  ])
  assert.equal(r.dns['nameserver-policy'].example, 'tls://dns.test')
})
test('27 entries have unique fields', () => {
  assert.equal(Object.keys(titles).length, 27)
  for (const t of Object.keys(titles)) {
    const keys = groups(fresh(t)).flatMap((g) => g.fields.map((f) => f.key))
    assert.equal(keys.length, new Set(keys).size, t)
    assert.ok(keys.includes('name'))
  }
})
test('Both examples pass basic validation', () => {
  for (const f of samples()) validate(parse(f.source).data)
})
test('Leg, fallback, dialer and policy loops', () => {
  const a = { name: 'a', legs: [{ proxy: 'b' }] },
    b = { name: 'b' }
  checkChains([a, b])
  assert.throws(() => checkChains([a]), /不存在/)
  assert.throws(() => checkChains([a, { ...b, 'leg1-fallback': 'a' }]), /循环/)
  assert.throws(
    () =>
      checkChains(
        [a, { ...b, 'dialer-proxy': 'g' }],
        [{ name: 'g', proxies: ['a'] }],
      ),
    /循环/,
  )
  assert.throws(
    () =>
      verifyNode({
        ...fresh('smp3'),
        name: 'a',
        server: 'demo.org',
        password: 'demo',
      }),
    /链路/,
  )
  assert.throws(
    () =>
      verifyNode({
        ...fresh('http'),
        name: 'a',
        server: 'demo.org',
        port: 70000,
      }),
    /端口/,
  )
})
test('Local share parsers', () => {
  const b64 = (s) => Buffer.from(s).toString('base64url')
  const id = '00000000-0000-4000-8000-000000000001'
  const cases = [
    ['ss://' + b64('aes-256-gcm:test') + '@example.org:443#ss', 'ss'],
    [
      'vmess://' +
        b64(
          JSON.stringify({
            id,
            add: 'example.org',
            net: 'grpc',
            port: 443,
            ps: 'VM',
          }),
        ),
      'vmess',
    ],
    [
      'vless://' +
        id +
        '@example.org:443?type=ws&security=reality&pbk=test&sid=0001&path=%2Fproxy#Foo',
      'vless',
    ],
    ['http://user:secret@example.org:8080', 'http'],
    ['https://example.org', 'http'],
    ['socks5://example.org:1080', 'socks5'],
    ['anytls://test@example.org:443', 'anytls'],
    ['tuic://' + id + ':test@example.org:443', 'tuic'],
    ['trojan://test@example.org:443?sni=example.org', 'trojan'],
    ['hy2://test@example.org:443', 'hysteria2'],
  ]
  for (const [uri, t] of cases) {
    const m = fromLink(uri)
    assert.equal(m.type, t)
    verifyNode(m)
  }
  assert.equal(fromLink(cases[2][0])['reality-opts']['short-id'], '0001')
  assert.throws(() => fromLink('https://example.org?unsupported=true'))
})

const smp = (n, extra = {}) => ({
  ...fresh('smp3'),
  name: 'multi',
  server: 'example.com',
  password: 'demo',
  legs: Array.from({ length: n }, (_, i) => ({ proxy: 'child' + i })),
  ...extra,
})
test('Native SMP3 stream and UDP leg limits', () => {
  for (const n of [1, 2, 3, 16, 256])
    verifyNode(smp(n, { 'max-active-legs': n }))
  verifyNode(smp(2, { udp: { enabled: true, mode: 'stripe' } }))
  verifyNode(smp(3, { 'bandwidth-mbps': [15, 0], 'startup-preferred-leg': 2 }))
  for (const n of [0, 17, 257]) assert.throws(() => verifyNode(smp(n)))
  assert.throws(() => verifyNode(smp(3, { udp: { enabled: true } })), /UDP/)
  assert.throws(() => verifyNode(smp(3, { 'max-active-legs': 2 })), /上限/)
  assert.throws(
    () => verifyNode(smp(2, { 'startup-preferred-leg': 2 })),
    /startup-preferred-leg/,
  )
  assert.throws(
    () => verifyNode(smp(2, { 'leg1-fallback': 'child0' })),
    /备用代理/,
  )
  assert.throws(() => verifyNode(smp(1, { 'leg1-fallback': 'b' })), /单链路/)
  assert.throws(
    () => verifyNode(smp(1, { legs: [{ proxy: 'multi' }] })),
    /自身/,
  )
  assert.throws(
    () => verifyNode(smp(2, { legs: [{ proxy: 'x' }, { proxy: 'x' }] })),
    /重复/,
  )
  assert.throws(() => checkChains([smp(1)], [{ name: 'child0' }]), /子代理/)
})
test('Scheduler dependencies, rescue and duration boundaries', () => {
  verifyNode(
    smp(2, {
      'startup-policy': 'preferred',
      'startup-grace': '10s',
      'redial-interval': '100ms',
      'bounded-rescue-budget-basis-points': 909,
      udp: {
        enabled: true,
        'idle-timeout': '1m30s',
        'max-datagram-size': 16384,
      },
    }),
  )
  for (const options of [
    { 'capacity-mode': 'dynamic', 'scheduler-mode': 'adaptive' },
    { 'activation-mode': 'dynamic', 'scheduler-mode': 'static' },
    { 'hol-mode': 'completion', 'scheduler-mode': 'static' },
    { 'path-aware-mode': 'disabled', 'experimental-path-aware': true },
    { 'bounded-rescue-budget-basis-points': 101 },
    { 'bounded-rescue-burst-bytes': 4097, 'chunk-size': 4096 },
    { 'startup-grace': '10.01s' },
    { 'redial-interval': '99ms' },
    { 'ack-interval': '20' },
    { 'bandwidth-mbps': [1.2] },
    { udp: true },
    { udp: { mode: 'bad' } },
    { udp: { 'max-datagram-size': 16385 } },
    { udp: { 'idle-timeout': '2s' } },
    { udp: { 'max-datagram-size': 512, 'adaptive-duplicate-threshold': 513 } },
  ])
    assert.throws(() => verifyNode(smp(2, options)), JSON.stringify(options))
})
