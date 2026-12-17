import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { parse, validate } from '../model.js'
import { defaults, policy, decision, clientAddress, mask } from './access.mjs'

const base = process.env.SUBDECK_ROOT || '/state',
  directory = process.env.SUBDECK_FILES || '/subscriptions'
const origin = process.env.SUBDECK_ORIGIN
const socket = process.env.SUBDECK_SOCKET || '/run/subdeck/app.sock'
const publicDir = process.env.SUBDECK_APP || '/app'
const max = 4 * 1024 * 1024,
  ttl = 8 * 3600000
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
const token = () => randomBytes(32).toString('hex')
const secretFile = path.join(base, 'auth.json'),
  manifest = path.join(base, 'index.json')
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const legacyFile = path.join(base, 'legacy.json')
const legacy = fs.existsSync(legacyFile) ? json(legacyFile) : {}
const safeName = (name) =>
  typeof name === 'string' &&
  Buffer.byteLength(name) <= 220 &&
  /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.ya?ml$/iu.test(name) &&
  !name.includes('..')
class Problem extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
function requireThat(ok, code = 400, message = '请求无效') {
  if (!ok) throw new Problem(code, message)
}
function atomic(file, bytes, create = false, mode = 0o600) {
  const tmp = path.join(path.dirname(file), '.subdeck-' + token())
  const fd = fs.openSync(tmp, 'wx', mode)
  try {
    try {
      fs.writeFileSync(fd, bytes)
      fs.fchmodSync(fd, mode)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    if (create) fs.linkSync(tmp, file)
    else fs.renameSync(tmp, file)
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
}
function read(file) {
  const fd = fs.openSync(
    file,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
  )
  try {
    const stat = fs.fstatSync(fd)
    requireThat(
      stat.isFile() && stat.nlink === 1 && stat.size <= max,
      400,
      '只支持 4 MiB 以内的普通文件',
    )
    const buf = fs.readFileSync(fd)
    const source = buf.toString('utf8')
    requireThat(Buffer.from(source).equals(buf), 400, '文件须为 UTF-8 编码')
    return { source, rev: digest(buf), when: Math.floor(stat.mtimeMs) }
  } finally {
    fs.closeSync(fd)
  }
}
function verify(source) {
  requireThat(
    typeof source === 'string' && Buffer.byteLength(source) <= max,
    413,
    '订阅大小限制为 4 MiB',
  )
  try {
    validate(parse(source).data)
  } catch {
    throw new Problem(422, '配置未通过服务端检查，请核对 YAML 和节点引用')
  }
}
function activePath(name) {
  requireThat(safeName(name))
  return path.join(directory, name)
}
const saveIndex = (idx) => atomic(manifest, JSON.stringify(idx))
function inventory() {
  const idx = fs.existsSync(manifest) ? json(manifest) : {}
  let changed = !fs.existsSync(manifest)
  for (const d of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!d.isFile() || !safeName(d.name) || idx[d.name]) continue
    idx[d.name] = { url: '/s/' + token(), history: [] }
    changed = true
  }
  if (changed) saveIndex(idx)
  return idx
}
function current(name, meta) {
  const target = activePath(name)
  const stat = fs.lstatSync(target, { throwIfNoEntry: false })
  if (!stat) return meta.trash ? { ...meta.trash, deleted: true } : null
  requireThat(stat.isFile(), 409, '目录中的文件类型已改变')
  return { ...read(target), deleted: false }
}
function list() {
  const out = []
  for (const [name, meta] of Object.entries(inventory())) {
    const f = current(name, meta)
    if (f) out.push({ name, ...accessInfo(meta), history: meta.history, ...f })
  }
  return out
}
function snapshot(f) {
  const file = path.join(base, f.rev + '.snapshot')
  if (!fs.existsSync(file)) atomic(file, f.source, true)
  return { rev: f.rev, when: f.when }
}
function snapshotContent(rev) {
  requireThat(/^[a-f0-9]{64}$/.test(rev))
  const f = read(path.join(base, rev + '.snapshot'))
  requireThat(f.rev === rev, 409, '历史版本完整性检查失败')
  return f.source
}
function collect(idx, versions) {
  const keep = new Set(
    Object.values(idx).flatMap((m) => [
      m.trash?.rev,
      ...m.history.map((h) => h.rev),
    ]),
  )
  for (const { rev } of versions)
    if (!keep.has(rev) && /^[a-f0-9]{64}$/.test(rev))
      fs.rmSync(path.join(base, rev + '.snapshot'), { force: true })
}
function accessInfo(meta) {
  const access = meta.access ?? defaults
  return {
    url: meta.url,
    access,
    accessRev: digest(JSON.stringify([meta.url, access])),
  }
}
const logPath = (name) => path.join(base, digest(name) + '.access.json')
function records(name) {
  const file = logPath(name)
  return fs.existsSync(file) ? json(file) : []
}
function logDownload(name, ip, method, result) {
  try {
    const entries = records(name)
    entries.unshift({ at: Date.now(), ip: mask(ip), method, result })
    atomic(logPath(name), JSON.stringify(entries.slice(0, 100)))
  } catch {
    console.error('Could not update download history')
  }
}
function mutate(action, { name, rev, source, version, access, accessRev }) {
  const dest = activePath(name)
  const idx = inventory()
  const meta = idx[name]
  if (action === 'create') {
    requireThat(
      !Object.keys(idx).some((n) => n.toLowerCase() === name.toLowerCase()),
      409,
      '文件名已存在或已保留',
    )
    verify(source)
    idx[name] = { url: '/s/' + token(), history: [] }
    saveIndex(idx)
    try {
      atomic(dest, source, true, 0o640)
    } catch (e) {
      delete idx[name]
      saveIndex(idx)
      throw e
    }
  } else {
    requireThat(meta, 404, '找不到订阅')
    if (action === 'records') return { records: records(name) }
    if (action === 'access' || action === 'rotate') {
      requireThat(!meta.trash && fs.existsSync(dest), 404, '订阅已删除')
      requireThat(
        accessRev === accessInfo(meta).accessRev,
        409,
        '链接或安全设置已变化，请刷新页面后重试',
      )
      if (action === 'rotate') meta.url = '/s/' + token()
      else {
        const checked = policy(access)
        requireThat(
          checked,
          400,
          '请检查有效期和白名单，最多 100 条 IPv4、IPv6 或 CIDR 规则',
        )
        meta.access = checked
        if (!checked.audit) fs.rmSync(logPath(name), { force: true })
      }
      saveIndex(idx)
      return accessInfo(meta)
    }
    const f = current(name, meta)
    requireThat(
      f && rev === f.rev,
      409,
      '文件已被修改，请下载草稿并刷新页面后再操作',
    )
    if (action === 'history') {
      requireThat(
        meta.history.some((h) => h.rev === version),
        404,
        '找不到此版本',
      )
      return { source: snapshotContent(version) }
    }
    if (action === 'restore') {
      requireThat(f.deleted, 409, '订阅已经恢复')
      const original = snapshotContent(f.rev)
      atomic(dest, original, true, 0o640)
      delete meta.trash
      saveIndex(idx)
      collect(idx, [f])
    } else {
      requireThat(!f.deleted, 409, '订阅已删除')
      if (action === 'delete') {
        meta.trash = snapshot(f)
        saveIndex(idx)
        fs.unlinkSync(dest)
      } else {
        requireThat(action === 'save')
        verify(source)
        if (digest(source) !== rev) {
          const old = meta.history
          meta.history = [snapshot(f), ...old].slice(0, 3)
          saveIndex(idx)
          try {
            atomic(dest, source, false, 0o640)
          } catch (e) {
            meta.history = old
            saveIndex(idx)
            throw e
          }
          collect(idx, old)
        }
      }
    }
  }
  return { files: list() }
}
const sessions = new Map(),
  attempts = []
const plain = origin?.startsWith('http://')
const cookie = plain
  ? 'subdeck_http_' + (new URL(origin).port || '80')
  : '__Host-subdeck'
const cookiePattern = new RegExp(
  '(?:^|;\\s*)' + cookie + '=([0-9a-f]{64})(?:;|$)',
)
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 256 * 1024 * 1024,
  })
async function initialize() {
  const password = randomBytes(24).toString('base64url'),
    salt = token()
  const key = await derive(password, salt)
  atomic(secretFile, JSON.stringify({ salt, hash: key.toString('hex') }), true)
  process.stdout.write(password + '\n')
}
let busy = false
async function authenticate(password) {
  requireThat(typeof password === 'string' && password.length <= 256)
  requireThat(!busy, 429, '登录请求处理中，请稍后重试')
  busy = true
  try {
    const { salt, hash } = json(secretFile)
    const key = await derive(password, salt)
    return timingSafeEqual(key, Buffer.from(hash, 'hex'))
  } finally {
    busy = false
  }
}
function setSession(res, key = '') {
  const flags = plain ? 'Path=/subdeck/' : 'Path=/; Secure'
  res.setHeader(
    'Set-Cookie',
    `${cookie}=${key}; ${flags}; Max-Age=${key ? ttl / 1000 : 0}; HttpOnly; SameSite=Strict`,
  )
}
function session(req) {
  const id = req.headers.cookie?.match(cookiePattern)?.[1]
  for (const [k, time] of sessions) if (time <= Date.now()) sessions.delete(k)
  return sessions.has(id) ? id : null
}
async function api(req, res, action) {
  requireThat(
    req.method === 'POST' &&
      req.headers.origin === origin &&
      req.headers['x-subdeck'] === '1' &&
      req.headers['content-type'] === 'application/json',
    403,
    '请求来源不匹配',
  )
  const id = session(req)
  if (action !== 'login' && action !== 'logout')
    requireThat(id, 401, '请重新登录')
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    requireThat(
      size <= (action === 'login' ? 2048 : 6 * 1024 * 1024),
      413,
      '请求过大',
    )
    chunks.push(c)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks))
  } catch {
    throw new Problem(400, '请求格式有误')
  }
  requireThat(body && typeof body === 'object')
  if (action === 'login') {
    const now = Date.now()
    while (attempts.length && attempts[0] < now - 60000) attempts.shift()
    requireThat(attempts.length < 8, 429, '登录尝试过多，请一分钟后重试')
    attempts.push(now)
    const ok = await authenticate(body.password)
    requireThat(ok && body.username === 'admin', 401, '账号或密码错误')
    attempts.length = 0
    const key = token()
    if (id) sessions.delete(id)
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value)
    sessions.set(key, now + ttl)
    setSession(res, key)
    return { files: list(), expires: now + ttl }
  }
  if (action === 'logout') {
    sessions.delete(id)
    setSession(res)
    return {}
  }
  if (action === 'password') {
    requireThat(
      typeof body.next === 'string' &&
        body.next.length >= 16 &&
        body.next.length <= 128,
      400,
      '新密码长度为 16–128 个字符',
    )
    requireThat(await authenticate(body.password), 400, '原密码不正确')
    const salt = token(),
      hash = (await derive(body.next, salt)).toString('hex')
    requireThat(session(req), 401, '请重新登录')
    atomic(secretFile, JSON.stringify({ salt, hash }))
    sessions.clear()
    setSession(res)
    return {}
  }
  if (action === 'list') return { files: list(), expires: sessions.get(id) }
  return mutate(action, body)
}
function start() {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8')
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1]
  const hash = createHash('sha256').update(script).digest('base64')
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-" +
        hash +
        "'",
    )
    try {
      if (req.url === '/subdeck/' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        return res.end(html)
      }
      const routePath = req.url.split('?')[0]
      if (
        (/^\/s\/[0-9a-f]{64}$/.test(routePath) ||
          Object.values(legacy).includes(routePath)) &&
        ['GET', 'HEAD'].includes(req.method)
      ) {
        const idx = json(manifest)
        const hit = Object.entries(idx).find(([, m]) => m.url === routePath)
        requireThat(hit && !hit[1].trash, 404, 'Not found')
        const [name, meta] = hit
        const rules = meta.access ?? defaults
        const ip = clientAddress(req.headers['x-subdeck-ip'])
        const result = decision(rules, ip, Date.now())
        if (result !== 'allowed') {
          if (rules.audit) logDownload(name, ip, req.method, result)
          throw new Problem(404, 'Not found')
        }
        const f = current(...hit)
        requireThat(f && !f.deleted, 404, 'Not found')
        if (rules.audit) logDownload(name, ip, req.method, result)
        res.setHeader('Content-Type', 'application/yaml; charset=utf-8')
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="subscription.yml"',
        )
        res.setHeader('Content-Length', Buffer.byteLength(f.source))
        return res.end(f.source)
      }
      const route = req.url.match(/^\/subdeck\/api\/([a-z]+)$/)
      requireThat(route, 404, 'Not found')
      const result = await api(req, res, route[1])
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(result))
    } catch (e) {
      if (!(e instanceof Problem))
        console.error('storage or request failure', e.code || e.name)
      res.writeHead(e instanceof Problem ? e.code : 500, {
        'Content-Type': 'application/json; charset=utf-8',
      })
      res.end(
        JSON.stringify({
          error: e instanceof Problem ? e.message : '操作失败，请刷新后重试',
        }),
      )
    }
  })
  const url = new URL(origin)
  const allowPlain =
    plain && process.env.SUBDECK_ALLOW_HTTP === '1' && isIPv4(url.hostname)
  if (url.origin !== origin || (url.protocol !== 'https:' && !allowPlain))
    throw Error('Expected HTTPS origin or explicitly enabled HTTP on IPv4')
  json(secretFile)
  const files = list()
  if (process.argv.includes('--check')) {
    for (const f of files)
      if (!f.deleted) {
        try {
          verify(f.source)
        } catch {
          try {
            validate(parse(f.source).data)
          } catch (e) {
            console.error(
              'validation',
              e.name,
              e.code || 'constraint',
              e.message.replace(/[^\u4e00-\u9fa5]/g, '').slice(0, 22),
            )
          }
          process.exitCode = 1
        }
      }
    console.log('checked', files.length)
  } else {
    if (fs.lstatSync(socket, { throwIfNoEntry: false })?.isSocket())
      fs.unlinkSync(socket)
    server.listen(socket, () => fs.chmodSync(socket, 0o660))
  }
}
if (process.argv.includes('--init')) {
  initialize().catch(() => {
    console.error(
      'Cannot initialize account. Check permissions or existing auth.json.',
    )
    process.exitCode = 1
  })
} else start()
