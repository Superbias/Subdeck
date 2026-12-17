import { DEFAULT_LEGS, MAX_LEGS } from './smp3.js'
import { Document, parseDocument, isMap } from 'yaml'
import {
  families,
  titles,
  fresh,
  groups,
  mandatory,
  verifyNode,
} from './protocols.js'
import { fromLink } from './share.js'
const $ = (s) => document.querySelector(s)
const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj)
function readNode(s) {
  const doc = parseDocument(s, { logLevel: 'silent' })
  if (doc.errors.length || doc.warnings.length)
    throw doc.errors[0] || doc.warnings[0]
  if (!isMap(doc.contents))
    throw Error('请填写单个节点映射，不要包含 proxies 或列表前缀')
  const v = doc.toJS({ maxAliasCount: 50 })
  if (typeof v.type !== 'string' || !v.type.trim())
    throw Error('请填写节点类型 type')
  return doc
}
function put(doc, path, value) {
  if (value === undefined) {
    if (doc.hasIn(path)) doc.deleteIn(path)
    for (let i = path.length - 1; i > 0; i--) {
      const prefix = path.slice(0, i),
        parent = doc.getIn(prefix)
      if (isMap(parent) && !parent.items.length) doc.deleteIn(prefix)
      else break
    }
  } else doc.setIn(path, value)
}
function convert(spec, raw) {
  if (raw === '') return undefined
  switch (spec.kind) {
    case 'boolean':
      return raw === 'true'
    case 'budget':
    case 'legIndex':
    case 'number':
      if (!Number.isFinite(Number(raw))) throw Error('请检查数字')
      return Number(raw)
    case 'list':
      return raw
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean)
    case 'bytes': {
      if (!raw.includes(',')) return raw
      const bytes = raw.split(',').map(Number)
      if (
        bytes.length !== 3 ||
        bytes.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
      )
        throw Error('保留字节需为三个 0–255 的整数')
      return bytes
    }
    default:
      return spec.kind === 'secret' || spec.kind === 'multiline'
        ? raw
        : raw.trim()
  }
}
export function nodeEditor({
  existing,
  duplicate,
  nodes,
  policies,
  save,
  esc,
  modal,
  ic,
  paint,
  importing,
}) {
  const dlg = $('dialog')
  let doc,
    view = 0,
    raw = '',
    model,
    activeSpecs = []
  const err = (msg) => {
    $('#error').textContent = msg || ''
  }
  const action = (a, label, cls = '') =>
    `<button type="button" class="${cls}" data-node="${a}">${label}</button>`
  function bind() {
    const form = $('dialog form')
    form.onclick = (e) => {
      const btn = e.target.closest('[data-node]')
      if (!btn) return
      e.preventDefault()
      try {
        err()
        route(btn.dataset.node)
      } catch (e) {
        err(e.message)
      }
    }
  }
  function picker() {
    const html = `<div class="pick-tools"><div class="search">${ic('search')}<input id="protocol-search" placeholder="查找协议，如 VLESS、SMP3" autocomplete="off"></div>${action('import', ic('link-2') + '导入链接或 YAML')}</div><div id="families"></div>`
    modal('新增节点 · 选择协议', html, '', null, true)
    dlg.classList.add('nodes')
    const show = () => {
      const term = $('#protocol-search').value.toLowerCase().trim()
      $('#families').innerHTML =
        families
          .map(([label, map], i) => {
            const buttons = Object.entries(map)
              .filter(([k, v]) => (k + ' ' + v).toLowerCase().includes(term))
              .map(([k, v]) =>
                action(
                  'choose:' + k,
                  `<span class="tileicon">${ic(['globe', 'network', 'boxes', 'workflow'][i])}</span><span>${v}<small>${k}</small></span>`,
                  'tile family' + i,
                ),
              )
              .join('')
            return buttons
              ? `<h4>${label}</h4><div class="tiles">${buttons}</div>`
              : ''
          })
          .join('') ||
        '<p class="hint">没有匹配结果，可通过 YAML 添加自定义协议。</p>'
      paint()
    }
    $('#protocol-search').oninput = show
    show()
    bind()
  }
  function importer() {
    modal(
      '导入单个节点',
      `<p class="hint">粘贴单个节点的 YAML，或 VLESS、VMess、Trojan、SS、Hysteria2、TUIC、AnyTLS、SOCKS5、HTTP(S) 的常见分享链接。</p><textarea autocomplete="off" id="uri" spellcheck="false" placeholder="vless://… 或单节点 YAML"></textarea><p class="hint">${LIVE ? '仅在本地解析，应用前请核对参数。' : '仅本地解析。请使用虚构数据，解析后核对参数。'}</p>`,
      '预览节点',
      () => {
        const s = $('#uri').value.trim()
        doc = /^[a-z0-9]+:\/\//i.test(s)
          ? new Document(fromLink(s))
          : readNode(s)
        open()
      },
      true,
    )
  }
  function init() {
    if (importing) return importer()
    if (!existing) return picker()
    if (!isMap(existing))
      return modal(
        '该节点使用了 YAML 别名',
        '<p class="hint">请切换到完整 YAML 修改锚点关联的节点。</p>',
        '',
        null,
      )
    doc = new Document()
    doc.contents = existing.clone()
    if (duplicate) {
      const stem = doc.get('name') + ' 副本'
      let name = stem,
        i = 2
      while (policies.includes(name)) name = stem + ' ' + i++
      doc.set('name', name)
    }
    try {
      open()
    } catch {
      modal(
        '无法展开此节点',
        '<p class="hint">该节点可能引用了文件内的锚点。请在完整 YAML 中修改。</p>',
        '',
        null,
      )
    }
  }
  function open() {
    // Older demo files stored plain names instead of leg objects.
    if (doc.get('type') === 'smp3') {
      const seq = doc.get('legs')
      if (Array.isArray(seq?.items))
        seq.items.forEach((item, i) => {
          if (typeof item.value === 'string')
            seq.set(i, doc.createNode({ proxy: item.value }))
        })
    }
    view = 0
    modal(
      existing && !duplicate ? '编辑节点' : duplicate ? '复制节点' : '新增节点',
      '<div id="node-editor"></div>',
      '应用修改',
      () => {
        sync()
        const m = doc.toJS({ maxAliasCount: 50 })
        verifyNode(m)
        save(doc.contents, m)
      },
      true,
    )
    dlg.classList.add('nodes')
    bind()
    draw()
  }
  function sync() {
    if (view === 3) {
      if ($('#node-yaml').value !== raw) doc = readNode($('#node-yaml').value)
      return
    }
    const copy = doc.clone()
    for (const spec of activeSpecs) {
      const el = $('#nf' + spec.idx)
      if (!el || el.value === spec.orig) continue
      put(copy, spec.key.split('.'), convert(spec, el.value))
    }
    if ($('#leg-list')) {
      for (const [i, el] of [...dlg.querySelectorAll('[data-leg]')].entries()) {
        if (el.value !== model.legs[i]?.proxy)
          put(copy, ['legs', i, 'proxy'], el.value)
        const val = $('#mbps' + i).value
        if (val === String(model['bandwidth-mbps']?.[i] ?? '')) continue
        if (!copy.has('bandwidth-mbps'))
          copy.set('bandwidth-mbps', copy.createNode([]))
        const bw = copy.get('bandwidth-mbps')
        while (bw.items.length <= i) bw.add(copy.createNode(0))
        bw.set(i, val === '' ? 0 : Number(val))
      }
    }
    doc = copy
  }
  function route(a) {
    const [key, id] = a.split(':')
    if (key === 'import') return importer()
    if (key === 'choose') {
      doc = new Document(fresh(id))
      return open()
    }
    if (key === 'picker') {
      if (!confirm('返回协议列表会放弃本次节点草稿，继续吗？')) return
      return picker()
    }
    if (key === 'reveal') {
      const el = $('#nf' + id)
      el.type = el.type === 'password' ? 'text' : 'password'
      dlg.querySelector('[data-node="' + a + '"]').innerHTML = ic(
        el.type === 'password' ? 'eye' : 'eye-off',
        15,
      )
      paint()
      return
    }
    sync()
    if (key === 'tab') view = Number(id)
    if (key === 'legAdd' || key === 'legDel') {
      const seq = doc.get('legs'),
        bw = doc.get('bandwidth-mbps')
      if (key === 'legAdd') {
        const limit = doc.get('max-active-legs') ?? DEFAULT_LEGS
        if (seq.items.length >= MAX_LEGS) throw Error('最多配置 256 条链路')
        if (seq.items.length >= limit)
          throw Error('已达最大链路数，请先提高上限')
        if (seq.items.length >= 2 && doc.getIn(['udp', 'enabled']))
          throw Error('启用 UDP 时最多两条链路。要增加链路，请先关闭 UDP。')
        seq.add(doc.createNode({ proxy: '' }))
      } else {
        if (seq.items.length <= 1) return
        seq.delete(+id)
        if (bw?.items?.length > +id) bw.delete(+id)
        const pref = doc.get('startup-preferred-leg')
        if (pref === +id) doc.delete('startup-preferred-leg')
        else if (pref > +id) doc.set('startup-preferred-leg', pref - 1)
        if (seq.items.length === 1) doc.delete('leg1-fallback')
      }
    }
    draw()
  }
  function select(id, vals, val, empty = '默认', extra = '') {
    const entries = Array.isArray(vals)
      ? vals.map((x) => [x, x])
      : Object.entries(vals)
    if (val && !entries.some(([x]) => x === val)) entries.unshift([val, val])
    return `<select id="${id}" ${extra}><option value="">${empty}</option>${entries.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`
  }
  function chain() {
    return policies.filter((p) => p !== model.name)
  }
  function children() {
    return nodes
      .map((n) => n.name)
      .filter(
        (name) =>
          name !== model.name && (duplicate || name !== existing?.get('name')),
      )
  }
  function legRows() {
    if (
      !Array.isArray(model.legs) ||
      !model.legs.every((l) => l && typeof l === 'object')
    )
      return '<p class="hint">请在节点 YAML 中按 legs[].proxy 配置子代理。</p>'
    const opts = children()
    const lines = model.legs
      .map(
        (l, i) =>
          `<div class="leg"><b>${i}</b>${select('leg' + i, opts, l.proxy, '请选择子代理', 'data-leg aria-label="Leg ' + i + '"')}<input id="mbps${i}" type="number" min="0" step="1" max="4294967295" aria-label="带宽 ${i}" placeholder="自动" value="${esc(model['bandwidth-mbps']?.[i])}">${model.legs.length > 1 ? action('legDel:' + i, ic('trash-2'), 'icon danger') : ''}</div>`,
      )
      .join('')
    const note = !opts.length
      ? '请先在当前订阅中创建子代理。'
      : model.udp?.enabled
        ? '已启用 UDP，最多两条链路。'
        : '链路从 0 编号。Leg 1 备用代理只用于第二条链路。'
    return `<div id="leg-list"><div class="leghead"><span>子代理</span><span>带宽 Mbps</span></div>${lines}<div class="legbar">${action('legAdd', ic('plus', 15) + '添加链路', 'legAdd')}<span>${note}</span></div></div>`
  }
  function control(spec) {
    const { key, kind, label, hint } = spec
    if (kind === 'legs') return legRows()
    const v = get(model, key)
    if (
      v !== null &&
      typeof v === 'object' &&
      !(['list', 'bytes'].includes(kind) && Array.isArray(v))
    )
      return ''
    let value = v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v)
    const idx = activeSpecs.length,
      id = 'nf' + idx
    activeSpecs.push({ ...spec, idx, orig: value })
    const attr =
      'name="' + key + '" autocomplete="off" placeholder="' + esc(hint) + '"'
    let field
    if (Array.isArray(kind)) field = select(id, kind, value, '默认', attr)
    else if (kind === 'child')
      field = select(id, children(), value, '无备用代理', attr)
    else if (kind === 'budget')
      field = select(
        id,
        Object.fromEntries(
          spec.values.map((n) => [n, n + ' · ' + n / 100 + '%']),
        ),
        value,
        '默认 300 · 3%',
        attr,
      )
    else if (kind === 'legIndex')
      field = select(
        id,
        Object.fromEntries(
          (Array.isArray(model.legs) ? model.legs : []).map((l, i) => [
            i,
            'Leg ' + i + ' · ' + (l?.proxy || '未选择'),
          ]),
        ),
        value,
        '默认 Leg 0',
        attr,
      )
    else if (kind === 'proxy')
      field = select(id, chain(), value, '未指定', attr)
    else if (kind === 'boolean')
      field = select(id, { true: '开启', false: '关闭' }, value, '默认', attr)
    else if (kind === 'multiline')
      field = `<textarea id="${id}" ${attr}>${esc(value)}</textarea>`
    else
      field = `<input id="${id}" ${attr} type="${kind === 'number' ? 'number' : kind === 'secret' ? 'password' : 'text'}" step="any" value="${esc(value)}">${kind === 'secret' ? action('reveal:' + idx, ic('eye', 15), 'reveal') : ''}`
    const labelKey = key.split('.').at(-1)
    return `<div class="nodefield ${kind === 'multiline' ? 'full' : ''}"><label for="${id}" title="${key}">${label}${mandatory(model, key) ? '<b>*</b>' : ''}<small>${labelKey}</small></label><div class="control">${field}</div></div>`
  }
  function draw() {
    model = doc.toJS({ maxAliasCount: 50 })
    activeSpecs = []
    const g = groups(model)
    if (view !== 3 && !g.some((s) => s.tab === view)) view = 0
    const tabs = [
      '基础参数',
      model.type === 'smp3' ? '链路调度' : '传输与安全',
      '高级配置',
      '节点 YAML',
    ]
    const head = `<div class="nodehead"><strong>${esc(titles[model.type] || model.type)}</strong>${!existing ? action('picker', '更换协议', 'switchproto') : ''}<span class="spacer"></span><small>${LIVE ? '仅保存并发布后生效' : '本地演示 · 请勿输入真实密钥'}</small></div><div class="nodetabs">${tabs.map((t, i) => (i === 3 || g.some((s) => s.tab === i) ? action('tab:' + i, t, i === view ? 'active' : '') : '')).join('')}</div>`
    const content =
      view === 3
        ? '<textarea id="node-yaml" aria-label="节点 YAML" spellcheck="false"></textarea>'
        : g
            .filter((s) => s.tab === view)
            .map(
              (s) =>
                `<h4>${s.title}</h4><div class="grid">${s.fields.map(control).join('')}</div>`,
            )
            .join('')
    $('#node-editor').innerHTML =
      head +
      '<div id="node-fields">' +
      content +
      (model.type === 'smp3' && view === 2
        ? '<p class="hint">到达反馈仅用于诊断，连接旧端时保持关闭。传输错误回退需要同时开启两个 V4 选项。</p>'
        : '') +
      (!titles[model.type]
        ? '<p class="hint">自定义类型的扩展字段可在节点 YAML 中修改。</p>'
        : '') +
      '</div>'
    if (view === 3) {
      raw = doc.toString({ lineWidth: 0 })
      $('#node-yaml').value = raw
    }
    $('#node-fields').onchange = (e) => {
      if (
        !['tls', 'network', 'smux.enabled', 'udp.enabled'].includes(
          e.target.name,
        )
      )
        return
      try {
        err()
        sync()
        draw()
      } catch (e) {
        err(e.message)
      }
    }
    dlg.querySelector('.body').scrollTop = 0
    paint()
  }
  init()
}
