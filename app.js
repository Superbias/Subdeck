import { request } from './deploy/client.js'
import { accessLabel, security } from './deploy/security-ui.js'
import { nodeEditor } from './node-editor.js'
import { batchEditor } from './batch-ui.js'
import { titles, checkChains } from './protocols.js'
import {
  createIcons,
  FileCode,
  FilePlus2,
  Layers,
  History,
  Trash2,
  Server,
  Settings2,
  LogOut,
  Folder,
  ChevronRight,
  ChevronLeft,
  Plus,
  CircleCheck,
  Link2,
  Ellipsis,
  CloudUpload,
  Network,
  Workflow,
  ListFilter,
  Radio,
  SlidersHorizontal,
  PanelsTopLeft,
  CodeXml,
  Search,
  ChevronDown,
  Pencil,
  Copy,
  X,
  Check,
  Menu,
  Download,
  RotateCcw,
  Eye,
  EyeOff,
  Globe,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ShieldCheck,
  PanelLeftClose,
  CircleHelp,
  KeyRound,
  TriangleAlert,
  FileText,
  FlaskConical,
  GitBranch,
  ArrowRight,
  Save,
  LockKeyhole,
  Unplug,
  SquarePen,
  Boxes,
  CircleDot,
} from 'lucide'
import { isSeq, stringify } from 'yaml'
import {
  keys,
  blank,
  samples,
  parse,
  validate,
  dynamicMembers,
  withoutNode,
  nodeRemoval,
} from './model.js'
const icons = {
  FileCode,
  FilePlus2,
  Layers,
  History,
  Trash2,
  Server,
  Settings2,
  LogOut,
  Folder,
  ChevronRight,
  ChevronLeft,
  Plus,
  CircleCheck,
  Link2,
  Ellipsis,
  CloudUpload,
  Network,
  Workflow,
  ListFilter,
  Radio,
  SlidersHorizontal,
  PanelsTopLeft,
  CodeXml,
  Search,
  ChevronDown,
  Pencil,
  Copy,
  X,
  Check,
  Menu,
  Download,
  RotateCcw,
  Eye,
  EyeOff,
  Globe,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ShieldCheck,
  PanelLeftClose,
  CircleHelp,
  KeyRound,
  TriangleAlert,
  FileText,
  FlaskConical,
  GitBranch,
  ArrowRight,
  Save,
  LockKeyhole,
  Unplug,
  SquarePen,
  Boxes,
  CircleDot,
}
const $ = (s) => document.querySelector(s),
  root = $('#app'),
  dialog = $('dialog')
const ic = (i, size = 17) =>
  i
    ? '<i data-lucide="' +
      i +
      '" width="' +
      size +
      '" height="' +
      size +
      '"></i>'
    : ''
const paint = () => createIcons({ icons, attrs: { 'stroke-width': 1.8 } })
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const b = (a, i, label = '', kind = '', title = label) =>
  `<button type="button" class="${kind} ${label ? '' : 'icon'}" data-act="${a}" title="${esc(title)}" aria-label="${esc(title)}">${ic(i)}${label}</button>`
const logo = `<div class="brand"><svg width="34" height="34" viewBox="0 0 36 36"><path fill="#3173ff" d="M1 22 18 12 35 22 18 32Z"/><path fill="#85d7ff" d="M1 15 18 5 35 15 18 25Z"/><path fill="#478dff" d="M1 15 18 18 35 15 18 25Z"/><path fill="#dff4ff" d="M18 5 35 15 18 18Z"/></svg>Subdeck</div>`
const wave = `<svg class="wave" viewBox="0 0 660 150" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="t"><stop stop-color="#658dff" stop-opacity="0"/><stop offset=".46" stop-color="#508cff" stop-opacity=".44"/><stop offset="1" stop-color="#91beff" stop-opacity=".4"/></linearGradient></defs>${Array.from({ length: 31 }, (_, i) => `<path d="M0 ${60 + 3 * i} C 130 ${180 - i * 3} 207 ${-50 + 6 * i} 331 ${75 + i * 2} S 526 ${136 - i * 5} 680 ${54 + i * 3}" stroke="url(#t)" stroke-width=".85" fill="none"/>`).join('')}</svg>`
const fmt = (n) => n.toLocaleString('en-US')
const stamp = (t) =>
  new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
const storage = 'subdeck-demo-1'
const drafts = new Map()
let files = []
if (!LIVE) {
  files = undefined
  try {
    files = JSON.parse(localStorage.getItem(storage))
  } catch {}
  files ??= samples()
}
let file,
  source = '',
  doc,
  data,
  problem = '',
  section = 0,
  raw = false,
  q = '',
  filter = '',
  page = 1,
  toastTimer,
  submit
const live = () => files.filter((f) => !f.deleted)
const dirty = () => file && source !== file.source
const sourceForDraft = (f) => drafts.get(f.name)?.source ?? f.source
const sourceFor = (f) => f === file ? source : sourceForDraft(f)
const unpublished = () => live().filter((f) => sourceFor(f) !== f.source)
function rememberDraft() {
  if (!file) return
  if (dirty()) drafts.set(file.name, { source, rev: drafts.get(file.name)?.rev ?? file.rev })
  else drafts.delete(file.name)
}
const options = (list, val) =>
  list
    .map(
      (v) =>
        `<option ${v === val ? 'selected' : ''} value="${esc(v)}">${esc(v)}</option>`,
    )
    .join('')
function toast(msg) {
  clearTimeout(toastTimer)
  $('#toast').textContent = msg
  $('#toast').className = 'visible'
  toastTimer = setTimeout(() => ($('#toast').className = ''), 3000)
}
function persist() {
  try {
    localStorage.setItem(storage, JSON.stringify(files))
    return true
  } catch {
    toast('浏览器存储空间不足，操作未保存')
    return false
  }
}
function parsed() {
  try {
    ;({ doc, data } = parse(source))
    problem = ''
    return true
  } catch (e) {
    problem = e.message
    return false
  }
}
function selectFile(f) {
  file = f
  source = f ? sourceForDraft(f) : ''
  section = 0
  raw = !!file && !parsed()
  reset()
  render()
}
function reset() {
  q = filter = ''
  page = 1
}
const tabs = ['节点', '策略组', '分流规则', '监听器', '基础配置']
const actions = ['节点', '策略组', '规则', '监听器']
const list = () => data[keys[section]] || []
const link = (f) =>
  LIVE
    ? location.origin + f.url
    : 'https://sub.example.com/' +
      (f.legacy ? f.token + '.yml' : 's/' + f.token)
function render() {
  root.innerHTML = `<aside>${logo}
    <div class="navLabel">订阅文件 <span>${live().length}</span><div class="nav-actions">
      ${live().length ? b('batch', 'layers', '', '', '批量编辑订阅') : ''}
      ${b('new', 'plus', '', '', '新建订阅')}
    </div></div>
    <nav>${live()
      .map((f) =>
        b(
          'open:' + files.indexOf(f),
          'file-code',
          esc(f.name) + (sourceFor(f) !== f.source ? '<em title="未发布"></em>' : ''),
          file === f ? 'selected' : '',
          f.name,
        ),
      )
      .join('')}</nav>
    ${b('new', 'plus', '新建订阅', 'newfile')}
    ${live().length > 1 ? `<div id="batch-publish" hidden>${b('batchPublish', 'cloud-upload', '批量发布草稿', 'nav')}</div>` : ''}
    <div class="divider"></div>
    ${b('trash', 'trash-2', '回收站', 'nav')}${b('settings', 'settings-2', '发布设置', 'nav')}
    <div class="spacer"></div>
    <div class="user"><div class="avatar">A</div><div>Admin<small>管理员</small></div>${b('logout', 'log-out', '', '', '退出登录')}</div></aside>
    <main><header>${b('mobile', 'menu', '', 'mobile', '菜单')}${ic('server')} <strong>${LIVE ? esc(location.host) : 'Demo Server'}</strong> ${ic('chevron-right', 15)} <span class="path">${ic('folder')}${LIVE ? '订阅目录' : '/demo/subscriptions'}</span>
      <span class="spacer"></span><button class="demo" data-act="help">${LIVE ? ic('shield-check', 15) + ' 账号设置' : ic('flask-conical', 15) + ' 本地演示'}</button></header>
    ${
      file
        ? `<div class="hero">${wave}<div class="title"><h1>${esc(file.name)}</h1><span id="status"></span>
    <span class="spacer"></span><div class="tools">${b('copy', 'link-2', '复制链接')}${b('history', 'history', '', '', '历史版本')}${b('more', 'ellipsis', '', '', '更多操作')}${b('save', 'cloud-upload', '保存并发布', 'primary')}</div></div>
    <div class="metadata"><span>Mihomo</span><i></i>上次发布 ${stamp(file.when)}<i></i>${(new Blob([file.source]).size / 1024).toFixed(1)} KB${b('security', 'shield-check', accessLabel(file), 'access-btn', '订阅安全')}</div></div>
    <div class="workspace"><div class="bar"><div class="tabs">${tabs.map((n, i) => `<button data-act="section:${i}" class="${section === i && !raw ? 'active' : ''}">${n} ${i === 4 ? '' : '<small>' + fmt((data?.[keys[i]] || []).length) + '</small>'}</button>`).join('')}</div>
    <div class="seg">${b('visual', 'panels-top-left', '可视化', !raw ? 'chosen' : '')}${b('yaml', 'code-xml', 'YAML', raw ? 'chosen' : '')}</div></div>
    <div id="panel"></div></div>`
        : `<div class="empty">还没有订阅文件${b('new', 'plus', '新建订阅', 'primary')}</div>`
    }</main><div id="shade" data-act="mobile"></div>`
  if (file) {
    status()
    panel()
  }
  paint()
}
function status() {
  const batchPublish = $('#batch-publish')
  if (batchPublish) batchPublish.hidden = unpublished().length < 2
  $('#status').innerHTML = dirty()
    ? '<span class="pill warn">未发布</span>'
    : '<span class="pill">已发布</span>'
}
function panel() {
  if (raw) {
    $('#panel').innerHTML =
      `<section class="editor"><div class="editorbar">${ic('file-code')} ${esc(file.name)}<span class="spacer"></span>${b('check', 'circle-check', '检查配置')}</div><div class="code"><pre id="lines"></pre><textarea spellcheck="false" aria-label="YAML 源码" wrap="off" id="source"></textarea></div><div id="issues"></div></section>`
    const area = $('#source')
    area.value = source
    function lines() {
      const n = area.value.split('\n').length
      $('#lines').textContent = Array.from({ length: n }, (_, i) => i + 1).join(
        '\n',
      )
      $('#lines').scrollTop = area.scrollTop
    }
    lines()
    area.onscroll = () => ($('#lines').scrollTop = area.scrollTop)
    area.oninput = () => {
      source = area.value
      status()
      lines()
      $('#issues').textContent = '切换视图或发布时检查配置'
    }
    area.onkeydown = (e) => {
      if (e.key === 'Tab') {
        e.preventDefault()
        area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end')
        area.oninput()
      }
    }
    $('#issues').textContent =
      problem ||
      (LIVE
        ? '修改将保留在当前页面，确认发布后写入服务器'
        : '本地演示 · 请勿粘贴真实密钥或订阅内容')
    return
  }
  if (section === 4) {
    basic()
    return
  }
  const types = [
    ...new Set(list().map((r) => (section === 2 ? r.split(',')[0] : r.type))),
  ]
  $('#panel').innerHTML =
    `<section class="card"><div class="toolbar"><div class="search">${ic('search', 18)}<input id="search" value="${esc(q)}" placeholder="${['搜索节点名称或地址', '搜索策略组或成员', '搜索规则或策略', '搜索监听器或端口'][section]}"></div>
    <div class="select"><select aria-label="类型筛选" id="filter"><option value="">全部${section === 0 ? '协议' : '类型'}</option>${section === 0 ? types.map((t) => `<option value="${esc(t)}" ${t === filter ? 'selected' : ''}>${esc(titles[t] || t)}</option>`).join('') : options(types, filter)}</select>${ic('chevron-down', 15)}</div>
    <span class="spacer"></span>${section === 0 ? b('importNode', 'link-2', '导入', 'importBtn') : ''}${section === 1 ? b('batchGroups', 'layers', '批量编辑', 'outline') : ''}${b('add', 'plus', '新增' + actions[section], 'outline')}</div>
    <div id="results"></div></section>`
  $('#search').oninput = (e) => {
    q = e.target.value
    page = 1
    rows()
  }
  $('#filter').onchange = (e) => {
    filter = e.target.value
    page = 1
    rows()
  }
  rows()
}
const names = {
  ...titles,
  select: '手动选择',
  'url-test': '自动测速',
  fallback: '故障转移',
  'load-balance': '负载均衡',
}
function badge(t) {
  return `<span class="badge ${['vless', 'hysteria2', 'ss', 'snell', 'mieru', 'smp3', 'socks5'].includes(t) ? t : ''}">${esc(Object.hasOwn(names, t) ? names[t] : t)}</span>`
}
function flag(name) {
  const c = Object.entries({
    香港: 'hk',
    东京: 'jp',
    日本: 'jp',
    新加坡: 'sg',
    洛杉矶: 'us',
    美国: 'us',
    首尔: 'kr',
    伦敦: 'gb',
    悉尼: 'au',
    法兰克福: 'de',
  }).find(([p]) => name.includes(p))
  return c ? `<img class="flag" src="${FLAGS[c[1]]}" alt="">` : ic('globe')
}
function cells(r, i) {
  if (section === 0) {
    const udp = typeof r.udp === 'object' ? r.udp?.enabled : r.udp
    const n = (data['proxy-groups'] || []).filter((g) =>
      g.proxies?.includes(r.name),
    ).length
    return [
      `<div class="node">${flag(r.name)}${esc(r.name)}</div>`,
      badge(r.type),
      `<code>${esc(r.server || '—')}${r.port ? '<span>:' + esc(r.port) + '</span>' : ''}</code>`,
      `<span class="udp ${udp ? 'on' : ''}">${udp ? '开启' : udp === false ? '关闭' : '默认'}</span>`,
      n + ' 个组',
    ]
  }
  if (section === 1)
    return [
      `<div class="node">${ic('workflow')}${esc(r.name)}</div>`,
      badge(r.type),
      esc((r.proxies || []).slice(0, 3).join('、')) +
        ((r.proxies || []).length > 3 ? ' …' : ''),
      (r.proxies || []).length,
    ]
  if (section === 2) {
    const a = r.split(',')
    return [
      i + 1,
      badge(a[0]),
      esc(
        a.slice(1, a.at(-1) === 'no-resolve' ? -2 : -1).join(',') || '其余流量',
      ),
      esc(a.at(-1) === 'no-resolve' ? a.at(-2) : a.at(-1)),
    ]
  }
  return [
    esc(r.name),
    badge(r.type),
    esc(r.listen || '*'),
    esc(r.port),
    esc(r.proxy || '默认'),
  ]
}
function rows() {
  const headers = [
    ['节点名称', '协议', '服务器地址', 'UDP', '策略组'],
    ['名称', '类型', '成员预览', '成员数'],
    ['顺序', '类型', '匹配内容', '目标策略'],
    ['名称', '类型', '监听地址', '端口', '代理'],
  ][section]
  const text = q.trim().toLowerCase()
  const matches = []
  list().forEach((r, i) => {
    const s =
      section === 2
        ? r
        : [
            r.name,
            r.server,
            r.port,
            r.listen,
            r.proxies,
            r.type,
            Object.hasOwn(names, r.type) ? names[r.type] : '',
          ].join(' ')
    if (
      (!filter || filter === (section === 2 ? r.split(',')[0] : r.type)) &&
      (!text || s.toLowerCase().includes(text))
    )
      matches.push(i)
  })
  const pages = Math.max(1, Math.ceil(matches.length / 10))
  page = Math.min(Math.max(page, 1), pages)
  $('#results').innerHTML =
    `<div class="scroll"><table><thead><tr>${[...headers, '操作'].map((t) => '<th>' + t + '</th>').join('')}</tr></thead><tbody>${matches
      .slice((page - 1) * 10, page * 10)
      .map(
        (i) =>
          `<tr>${cells(list()[i], i)
            .map((c) => '<td>' + c + '</td>')
            .join(
              '',
            )}<td><div class="ops">${b('edit:' + i, 'pencil', '', '', '编辑' + actions[section])}${section === 0 ? b('duplicate:' + i, 'copy', '', '', '复制节点') : ''}${b('remove:' + i, 'trash-2', '', 'danger', '删除' + actions[section])}</div></td></tr>`,
      )
      .join('')}</tbody></table></div>
  ${matches.length ? '' : '<div class="empty">暂无匹配内容</div>'}
  <footer>共 ${fmt(matches.length)} 条<span class="spacer"></span>${b('prev', 'chevron-left', '', '', '上一页')}<input id="page" value="${page}" aria-label="页码" inputmode="numeric"> / ${pages}${b('next', 'chevron-right', '', '', '下一页')}</footer>`
  $('#page').onchange = (e) => {
    page = Math.floor(Number(e.target.value)) || 1
    rows()
  }
  $('[data-act="prev"]').disabled = page === 1
  $('[data-act="next"]').disabled = page === pages
  paint()
}
function modal(title, html, ok, fn, wide = false) {
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML = `<form method="dialog"><div class="modalTitle">${esc(title)}${b('close', 'x', '', '', '关闭')}</div><div class="body">${html}</div><div id="error" role="alert"></div>${ok ? `<div class="foot">${b('close', '', '取消')}<button class="${ok.startsWith('删除') ? 'red' : 'primary'}">${ok}</button></div>` : ''}</form>`
  submit = fn
  paint()
  if (!dialog.open) dialog.showModal()
  $('.body').scrollTop = 0
}
dialog.onsubmit = async (e) => {
  e.preventDefault()
  try {
    await submit?.(new FormData(e.target))
  } catch (error) {
    inform(error)
  }
}
const field = (label, key, val = '', type = 'text', extra = '') =>
  `<label>${esc(label)}<input name="${esc(key)}" type="${type}" value="${esc(val)}" ${extra}></label>`
const choice = (label, key, vals, val) =>
  `<label>${esc(label)}<select name="${esc(key)}">${options([...new Set([...(val != null ? [val] : []), ...vals])], val)}</select></label>`
const hint = (t) => '<p class="hint">' + esc(t) + '</p>'
function close() {
  dialog.close()
}
function confirm(title, desc, ok, fn) {
  modal(title, hint(desc), ok, () => {
    close()
    fn()
  })
}
function guard(fn) {
  if (dirty())
    confirm('有未发布的修改', '离开后，这些修改将丢失。', '放弃修改', fn)
  else fn()
}
function guardDrafts(fn) {
  const count = unpublished().length
  if (count)
    confirm('有未发布的修改', count + ' 份订阅的草稿将丢失。', '放弃修改', fn)
  else fn()
}
function commit(msg) {
  const before = source
  try {
    source = doc.toString({ lineWidth: 0 })
    if (!parsed()) throw Error(problem)
    close()
    render()
    toast(msg + '，保存并发布后生效')
  } catch (e) {
    source = before
    parsed()
    throw e
  }
}
function patch(path, val) {
  const old = doc.getIn(path)
  if (
    Array.isArray(val) &&
    Array.isArray(data[path[0]]) &&
    old?.items &&
    JSON.stringify(old.toJSON()) === JSON.stringify(val)
  )
    return
  if (old !== val) doc.setIn(path, doc.createNode(val))
}
function references(name) {
  const refs = []
  for (const k of ['proxies', 'proxy-groups', 'listeners']) {
    ;(data[k] || []).forEach((r, i) => {
      for (const key of ['proxy', 'dialer-proxy', 'leg1-fallback'])
        if (r[key] === name) refs.push([k, i, key])
      for (const key of ['proxies', 'legs'])
        if (Array.isArray(r[key]))
          r[key].forEach((v, j) => {
            if (v === name) refs.push([k, i, key, j])
            else if (key === 'legs' && v?.proxy === name)
              refs.push([k, i, key, j, 'proxy'])
          })
    })
  }
  ;(data.rules || []).forEach((v, i) => {
    const a = v.split(',')
    if ((a.at(-1) === 'no-resolve' ? a.at(-2) : a.at(-1)).trim() === name)
      refs.push(['rules', i])
  })
  return refs
}
const labels = {
  name: '名称',
  port: '端口',

  type: '类型',
  listen: '监听地址',
  proxy: '代理',
  interval: '测试间隔 (秒)',
  proxies: '成员',
  url: '测试地址',
}
const policies = () => [
  'DIRECT',
  'REJECT',
  ...(data['proxy-groups'] || []).map((r) => r.name),
  ...(data.proxies || []).map((r) => r.name),
]
function renameRefs(oldName, name) {
  for (const path of references(oldName)) {
    if (path[0] === 'rules') {
      const parts = data.rules[path[1]].split(',')
      parts[parts.length - (parts.at(-1) === 'no-resolve' ? 2 : 1)] = name
      patch(path, parts.join(','))
    } else patch(path, name)
  }
}
function openNode(index, duplicate = false, importing = false) {
  const nodes = data.proxies || []
  const existing = index == null ? null : doc.getIn(['proxies', index])
  const editing = existing && !duplicate
  const old = editing ? nodes[index] : null
  nodeEditor({
    existing,
    duplicate,
    importing,
    nodes,
    policies: policies(),
    esc,
    modal,
    ic,
    paint,
    save: (ast, m) => {
      if (m.name !== old?.name && policies().includes(m.name))
        throw Error('名称已被占用')
      const before = doc
      doc = doc.clone()
      try {
        if (!data.proxies) doc.set('proxies', doc.createNode([]))
        if (editing) {
          if (old.name !== m.name) renameRefs(old.name, m.name)
          doc.setIn(['proxies', index], ast)
        } else doc.addIn(['proxies'], ast)
        const updated = doc.get('proxies').toJSON()
        checkChains(updated, data['proxy-groups'])
        if (!editing) {
          reset()
          page = Math.ceil(updated.length / 10)
        }
        commit(editing ? '已更新节点' : '已新增节点')
      } catch (e) {
        doc = before
        throw e
      }
    },
  })
}
function memberEditor(selected, excluded) {
  const area = $('.member-editor')
  const rows = area.querySelector('ol')
  const choices = area.querySelector('.members')
  const search = area.querySelector('input')
  const candidates = [
    ...new Set([...selected.map((x) => x.name), ...policies()]),
  ].filter((n) => n !== excluded)
  function options() {
    const picked = new Set(selected.map((x) => x.name))
    const query = search.value.trim().toLowerCase()
    choices.innerHTML =
      candidates
        .map((n, i) =>
          picked.has(n) || !n.toLowerCase().includes(query)
            ? ''
            : `<button type="button" data-add="${i}">＋ ${esc(n)}</button>`,
        )
        .join('') || '<small>没有可添加的成员</small>'
  }
  function renderOrder() {
    area.querySelector('output').textContent = selected.length
    rows.innerHTML = selected
      .map(({ name }, i) => {
        const control = (action, label, icon, disabled = false) =>
          `<button type="button" class="icon" data-move="${action}" aria-label="${label} ${esc(name)}" title="${label}" ${disabled ? 'disabled' : ''}>${ic(icon, 16)}</button>`
        return `<li data-row="${i}"><span class="grip" draggable="true" title="拖动排序">${ic('grip-vertical')}</span><small>${i + 1}</small><strong>${esc(name)}</strong>${control('up', '上移', 'arrow-up', i === 0)}${control('down', '下移', 'arrow-down', i === selected.length - 1)}${control('remove', '移除', 'x')}</li>`
      })
      .join('')
    paint()
  }
  function move(from, to) {
    if (from === to || to < 0 || to >= selected.length) return
    const [item] = selected.splice(from, 1)
    selected.splice(to, 0, item)
    const row = rows.children[from]
    const target = rows.children[to]
    if (to < from) target.before(row)
    else target.after(row)
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
      const entry = rows.children[i]
      entry.dataset.row = i
      entry.querySelector('small').textContent = i + 1
      entry.querySelector('[data-move=up]').disabled = i === 0
      entry.querySelector('[data-move=down]').disabled =
        i === selected.length - 1
    }
    row
      .querySelector(
        '[data-move="' + (to < from ? 'up' : 'down') + '"]:enabled',
      )
      ?.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'nearest' })
  }
  rows.onclick = (e) => {
    const action = e.target.closest('button')?.dataset.move
    if (!action) return
    const i = Number(e.target.closest('li').dataset.row)
    if (action === 'remove') {
      selected.splice(i, 1)
      renderOrder()
      options()
    } else move(i, i + (action === 'up' ? -1 : 1))
  }
  let drag = null
  rows.ondragstart = (e) => {
    if (!e.target.closest('.grip')) return e.preventDefault()
    drag = Number(e.target.closest('li').dataset.row)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(drag))
  }
  function clearDrag() {
    rows
      .querySelector('.drop-before,.drop-after')
      ?.classList.remove('drop-before', 'drop-after')
  }
  rows.ondragover = (e) => {
    const row = e.target.closest('li')
    if (drag === null || !row) return
    e.preventDefault()
    clearDrag()
    const to = Number(row.dataset.row)
    if (to !== drag) row.classList.add(to < drag ? 'drop-before' : 'drop-after')
  }
  rows.ondragend = () => {
    drag = null
    clearDrag()
  }
  rows.ondrop = (e) => {
    e.preventDefault()
    const row = e.target.closest('li')
    clearDrag()
    if (drag !== null && row) move(drag, Number(row.dataset.row))
    drag = null
  }
  search.oninput = options
  search.onkeydown = (e) => {
    if (e.key === 'Enter') e.preventDefault()
  }
  choices.onclick = (e) => {
    const button = e.target.closest('button[data-add]')
    if (!button) return
    selected.push({ name: candidates[button.dataset.add] })
    renderOrder()
    rows.scrollTop = rows.scrollHeight
    options()
  }
  renderOrder()
  options()
}
function entry(index) {
  if (section === 0) return openNode(index)
  if (section === 2) return editRule(index)
  const adding = index == null,
    k = keys[section],
    old = list()[index]
  let model =
    old ||
    [
      null,
      { name: '', type: 'select', proxies: [] },
      null,
      {
        name: '',
        type: 'socks',
        listen: '127.0.0.1',
        port: 1080,
        proxy: 'DIRECT',
      },
    ][section]
  const selected =
    section === 1
      ? (model.proxies || []).map((name, original) => ({ name, original }))
      : []
  let fields
  function form() {
    fields = []
    const specs =
      section === 1
        ? ['select', 'url-test', 'fallback', 'load-balance']
        : ['socks', 'http', 'mixed']
    const parts = [
      adding
        ? choice('类型', 'type', specs, model.type)
        : `<label>类型<input disabled value="${esc(model.type)}"></label>`,
    ]
    function add(obj, path = []) {
      for (const [key, v] of Object.entries(obj)) {
        if (
          !path.length &&
          (key === 'type' || (key === 'proxies' && section === 1))
        )
          continue
        const p = [...path, key]
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          add(v, p)
          continue
        }
        if (
          v == null ||
          (Array.isArray(v) && v.some((item) => typeof item !== 'string'))
        )
          continue
        const id = 'v' + fields.length,
          title =
            p.length === 1 && Object.hasOwn(labels, key)
              ? labels[key]
              : p.join('.')
        fields.push({ id, p, v })
        const secret = /password|passphrase|psk|uuid|private-key|token/i.test(
          key,
        )
        parts.push(
          typeof v === 'boolean'
            ? choice(title, id, ['开启', '关闭'], v ? '开启' : '关闭')
            : key === 'proxy'
              ? choice(title, id, policies(), v)
              : field(
                  title + (Array.isArray(v) ? '（逗号分隔）' : ''),
                  id,
                  Array.isArray(v) ? v.join(', ') : v,
                  secret
                    ? 'password'
                    : typeof v === 'number'
                      ? 'number'
                      : 'text',
                  ([
                    'name',
                    'server',
                    'port',
                    'uuid',
                    'psk',
                    'password',
                  ].includes(key)
                    ? 'required '
                    : '') +
                    (key === 'port' ? 'min="1" max="65535" ' : '') +
                    'autocomplete="off"',
                ),
        )
      }
    }
    add(model)
    const members =
      section === 1
        ? `<section class="member-editor"><h4>组内成员 <output></output></h4>
          <p>拖动左侧手柄或点击上下箭头排序，新增成员排在末尾。</p>
          <ol aria-label="成员顺序"></ol>
          <input type="search" placeholder="搜索可添加的节点或策略组" aria-label="搜索可添加成员">
          <div class="members"></div></section>`
        : ''
    return (
      `<div class="grid">${parts.join('')}</div>${members}` +
      hint(
        LIVE
          ? '其他字段可在 YAML 中编辑。'
          : '其他字段可在 YAML 中编辑。演示使用模拟数据，请勿填写真实凭据。',
      )
    )
  }
  function apply(fd) {
    const updates = fields.map(({ id, p, v }) => {
      const x = fd.get(id)
      const value =
        typeof v === 'boolean'
          ? x === '开启'
          : typeof v === 'number'
            ? Number(x)
            : Array.isArray(v)
              ? x
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : p[0] === 'name'
                ? x.trim()
                : x
      return { p, value }
    })
    const name = updates.find((v) => v.p[0] === 'name').value
    if (
      !name ||
      name.includes(',') ||
      name.length > 96 ||
      (section === 3
        ? list().some((r, i) => i !== index && r.name === name)
        : policies().includes(name) && name !== old?.name)
    )
      throw Error('名称不能为空、重复或包含逗号')
    if (section === 1) {
      const members = selected.map((item) => item.name)
      if (!members.length && !dynamicMembers(model))
        throw Error('请选择至少一个成员')
      if (adding) model.proxies = members
      else if (JSON.stringify(members) !== JSON.stringify(old.proxies || [])) {
        const path = [k, index, 'proxies']
        const seq = doc.getIn(path)
        if (isSeq(seq)) {
          // Move existing YAML nodes with their comments and quoting intact.
          seq.items = selected.map(({ name, original }) =>
            original === undefined ? doc.createNode(name) : seq.items[original],
          )
        } else doc.setIn(path, doc.createNode(members))
      }
    }
    if (adding) {
      for (const { p, value } of updates) {
        if (p.length === 1) model[p[0]] = value
      }
      if (!data[k]) doc.set(k, doc.createNode([]))
      doc.addIn([k], doc.createNode(model))
      reset()
      page = Math.ceil((list().length + 1) / 10)
    } else {
      if (section !== 3 && old.name !== name) {
        renameRefs(old.name, name)
      }
      for (const { p, value } of updates) patch([k, index, ...p], value)
    }
    commit(adding ? '已新增' : '已更新')
  }
  modal(
    (adding ? '新增' : '编辑') + actions[section],
    form(),
    '应用修改',
    apply,
    true,
  )
  if (section === 1) memberEditor(selected, old?.name)
  if (adding)
    $('dialog form').onchange = (e) => {
      if (e.target.name !== 'type') return
      const t = e.target.value,
        name = $('[name=v0]').value
      if (section === 1)
        model = {
          name,
          type: t,
          proxies: [],
          ...(t === 'select'
            ? {}
            : { url: 'https://www.example.com/', interval: 300 }),
        }
      else model.type = t
      model.name = name
      $('.body').innerHTML = form()
      if (section === 1) memberEditor(selected)
    }
}
function editRule(index) {
  const adding = index == null,
    arr = list(),
    parts = (arr[index] || 'DOMAIN-SUFFIX,,DIRECT').split(',')
  const no = parts.at(-1) === 'no-resolve'
  if (no) parts.pop()
  const type = parts.shift(),
    target = parts.pop(),
    val = parts.join(',')
  const types = [
    'DOMAIN',
    'DOMAIN-SUFFIX',
    'DOMAIN-KEYWORD',
    'IP-CIDR',
    'IP-CIDR6',
    'GEOIP',
    'DST-PORT',
    'MATCH',
  ]
  if (!types.includes(type)) return showYaml()
  const order = adding
    ? arr.at(-1)?.startsWith('MATCH,')
      ? arr.length
      : arr.length + 1
    : index + 1
  modal(
    adding ? '新增规则' : '编辑规则',
    choice('规则类型', 'kind', types, type) +
      field('匹配内容（MATCH 留空）', 'value', val) +
      choice('目标策略', 'target', policies(), target) +
      field(
        '顺序',
        'pos',
        order,
        'number',
        'min="1" max="' + (arr.length + Number(adding)) + '" required',
      ) +
      `<label class="inline"><input type="checkbox" name="no" ${no ? 'checked' : ''}>no-resolve</label>` +
      hint('按顺序匹配。建议将 MATCH 放在最后。'),
    '应用修改',
    (fd) => {
      const t = fd.get('kind'),
        v = fd.get('value').trim(),
        pos = Number(fd.get('pos')) - 1
      if (t !== 'MATCH' && (!v || v.includes(',')))
        throw Error('请填写正确的匹配内容')
      const rule = [
        t,
        ...(t === 'MATCH' ? [] : [v]),
        fd.get('target'),
        ...(fd.has('no') && /^(IP-CIDR6?|GEOIP)$/.test(t)
          ? ['no-resolve']
          : []),
      ].join(',')
      if (!data.rules) doc.set('rules', doc.createNode([]))
      const seq = doc.get('rules').items
      const item = adding ? doc.createNode(rule) : seq.splice(index, 1)[0]
      item.value = rule
      seq.splice(pos, 0, item)
      reset()
      page = 1 + Math.floor(pos / 10)
      commit('规则已更新')
    },
  )
}
function basic() {
  const bool = (label, name, v) =>
    choice(label, name, ['开启', '关闭'], v ? '开启' : '关闭')
  $('#panel').innerHTML =
    `<form id="basic" class="card"><h3>常规设置</h3><div class="grid">${choice('运行模式', 'mode', ['rule', 'global', 'direct'], data.mode || 'rule')}${choice('日志级别', 'log-level', ['info', 'warning', 'error', 'debug', 'silent'], data['log-level'] || 'info')}${['port', 'socks-port', 'mixed-port'].map((k, i) => field(['HTTP 端口', 'SOCKS 端口', '混合端口'][i], k, data[k], 'number', 'min="0" max="65535"')).join('')}${bool('允许局域网访问', 'allow-lan', data['allow-lan'])}${bool('统一延迟', 'unified-delay', data['unified-delay'])}${bool('启用 DNS', 'dns', data.dns?.enable)}</div><button class="primary">应用修改</button></form>`
  $('#basic').oninput = () => {
    $('#status').innerHTML = '<span class="pill warn">请应用修改</span>'
    $('#basic').dataset.edit = '1'
  }
  $('#basic').onsubmit = (e) => {
    e.preventDefault()
    for (const [k, v] of new FormData(e.target)) {
      const path = k === 'dns' ? ['dns', 'enable'] : [k]
      if (k.endsWith('port') && !v) {
        if (doc.has(k)) doc.delete(k)
        continue
      }
      patch(
        path,
        k.endsWith('port')
          ? Number(v)
          : v === '开启'
            ? true
            : v === '关闭'
              ? false
              : v,
      )
    }
    commit('已应用基础设置')
  }
}

function showYaml() {
  raw = true
  render()
}
function check() {
  if (!parsed()) {
    if (raw) {
      $('#issues').textContent = problem
    } else showYaml()
    return false
  }
  try {
    validate(data)
    return true
  } catch (e) {
    toast(e.message)
    return false
  }
}
function editBatch(single) {
  batchEditor({
    files: live(), current: file, sourceFor, esc, hint, modal, single,
    save(results) {
      rememberDraft()
      for (const { file: target, updated } of results) {
        drafts.set(target.name, {
          source: updated,
          rev: drafts.get(target.name)?.rev ?? target.rev,
        })
        if (target === file) {
          source = updated
          parsed()
        }
      }
      close()
      render()
      toast('已写入 ' + results.length + ' 份草稿，发布后生效')
    },
  })
}
function saveLocal(entries) {
  const backups = entries.map(({ target }) => ({ ...target }))
  for (const { target, content } of entries) {
    target.history = [{ source: target.source, when: target.when }, ...target.history].slice(0, 3)
    target.source = content
    target.when = Date.now()
  }
  if (!persist()) {
    entries.forEach(({ target }, i) => Object.assign(target, backups[i]))
    return false
  }
  entries.forEach(({ target }) => drafts.delete(target.name))
  close()
  render()
  toast('模拟发布成功 · 链接未改变')
  return true
}
function publishBatch() {
  const candidates = unpublished()
  modal(
    '批量发布草稿',
    hint('所选草稿将更新到各自的原订阅链接，旧内容保留在历史版本中。') +
      candidates.map((target, i) =>
        `<label class="batch-check"><input type="checkbox" name="publish" value="${i}" checked><span>${esc(target.name)}</span></label>`,
      ).join(''),
    '确认发布',
    async (fd) => {
      const entries = fd.getAll('publish').map((i) => {
        const target = candidates[i]
        return { target, content: sourceFor(target) }
      })
      if (!entries.length) throw Error('请至少选择一份草稿')
      for (const { target, content } of entries) {
        try {
          validate(parse(content).data)
        } catch (error) {
          throw Error(target.name + ' · ' + error.message)
        }
      }
      if (!LIVE) return saveLocal(entries)
      rememberDraft()
      const active = file.name
      const reports = []
      for (const { target, content } of entries) {
        try {
          const result = await request('save', {
            name: target.name,
            rev: drafts.get(target.name)?.rev ?? target.rev,
            source: content,
          })
          files = result.files
          drafts.delete(target.name)
          reports.push(hint(target.name + ' · 已发布'))
        } catch (error) {
          if (!file) return
          reports.push(hint(target.name + ' · 发布失败，草稿已保留 · ' + error.message))
        }
      }
      reloadSelection(active)
      modal('批量发布结果', reports.join(''))
    },
    true,
  )
}
function publish() {
  if (!check()) return
  if (!dirty()) return toast('配置检查通过，当前没有修改')
  confirm(
    '保存并发布',
    file.name +
      ' 将更新到原订阅链接。旧内容会保留为历史版本。' +
      (LIVE ? '' : '此操作仅在本地模拟。'),
    '确认发布',
    () => {
      if (LIVE) return saveLive('save', file, source)
      saveLocal([{ target: file, content: source }])
    },
  )
}
function create() {
  modal(
    '新建订阅',
    field(
      '文件名',
      'name',
      '',
      'text',
      'required placeholder="例如 work.yml" maxlength="80"',
    ) +
      choice(
        '初始内容',
        'base',
        ['空白配置', ...live().map((f) => '复制 ' + f.name)],
        '空白配置',
      ) +
      hint(
        LIVE
          ? '确认后将生成独立下载链接。持有链接即可下载，请妥善保管。'
          : '保存后将模拟生成独立的订阅链接。新文件不会改变已有链接。',
      ),
    '创建并发布',
    (fd) => {
      let name = fd.get('name').trim()
      if (!/\.ya?ml$/i.test(name)) name += '.yml'
      if (
        !/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.ya?ml$/iu.test(name) ||
        name.includes('..')
      )
        throw Error('请使用中英文、数字、短横线或下划线命名')
      if (files.some((f) => f.name.toLowerCase() === name.toLowerCase()))
        throw Error('文件名已存在，请同时检查回收站')
      const source =
        live().find((f) => '复制 ' + f.name === fd.get('base'))?.source ||
        stringify(blank)
      if (LIVE) return saveLive('create', { name }, source)
      const f = {
        name,
        source,
        history: [],
        when: Date.now(),
        token: crypto.randomUUID().replaceAll('-', ''),
      }
      files.push(f)
      if (!persist()) {
        files.pop()
        throw Error('浏览器存储已满，请在本地演示中重置示例数据')
      }
      close()
      rememberDraft()
      selectFile(f)
      toast('已模拟发布，可复制示例链接')
    },
  )
}
function inform(error) {
  if (dialog.open) $('#error').textContent = error.message
  else toast(error.message)
}
async function saveLive(action, target, content) {
  rememberDraft()
  try {
    const result = await request(action, {
      name: target.name,
      rev: action === 'save' ? drafts.get(target.name)?.rev ?? target.rev : target.rev,
      source: content,
    })
    const previous = file?.name
    files = result.files
    close()
    if (action === 'save' || action === 'delete') drafts.delete(target.name)
    if (action === 'save' || (action === 'restore' && previous)) reloadSelection(previous)
    else selectFile(live().find((f) => f.name === target.name) || live()[0])
    toast(
      {
        create: '已创建订阅，可复制链接',
        save: '发布成功，订阅链接未改变',
        delete: '已移至回收站，下载已停止',
        restore: '订阅已恢复',
      }[action],
    )
  } catch (e) {
    inform(e)
  }
}
function reloadSelection(name) {
  const next = live().find((f) => f.name === name)
  if (!next) return selectFile(live()[0])
  file = next
  source = sourceForDraft(file)
  if (!parsed()) raw = true
  render()
}
function signOut() {
  close()
  drafts.clear()
  files = []
  file = doc = data = submit = undefined
  source = problem = ''
  reset()
  dialog.innerHTML = ''
  login()
}
function account() {
  modal(
    '修改管理员密码',
    field(
      '当前密码',
      'password',
      '',
      'password',
      'required autocomplete="current-password"',
    ) +
      field(
        '新密码（至少 16 个字符）',
        'next',
        '',
        'password',
        'required minlength="16" maxlength="128" autocomplete="new-password"',
      ) +
      field(
        '再次输入新密码',
        'again',
        '',
        'password',
        'required autocomplete="new-password"',
      ) +
      hint('修改后所有会话将退出。'),
    '确认修改',
    async (fd) => {
      if (fd.get('next') !== fd.get('again'))
        throw Error('两次输入的密码不一致')
      await request('password', Object.fromEntries(fd))
      signOut()
      toast('密码已更新，请重新登录')
    },
  )
}
function login() {
  if (LIVE) {
    root.innerHTML = `<div class="login">${wave}<form id="login" method="post">${logo}<h2>登录管理台</h2>${field('账号', 'username', 'admin', 'text', 'required autocomplete="username"')}${field('密码', 'password', '', 'password', 'required autocomplete="current-password"')}<button class="primary">登录</button>${hint(location.protocol === 'http:' ? 'HTTP 明文连接 · 请仅在可信网络登录' : '仅限授权管理员 · 登录有效期 8 小时')}</form></div>`
    $('#login').onsubmit = async (e) => {
      e.preventDefault()
      try {
        const result = await request(
          'login',
          Object.fromEntries(new FormData(e.target)),
        )
        files = result.files
        selectFile(live()[0])
      } catch (e) {
        inform(e)
      }
    }
    return
  }

  root.innerHTML = `<div class="login">${wave}<form id="login">${logo}<h2>登录管理台</h2>${field('账号', 'username', 'admin', 'text', 'required')}${field('密码', 'password', 'subdeck', 'password', 'required autocomplete="off"')}<button class="primary">登录</button>${hint('本地体验账号 admin / subdeck · 模拟登录')}</form></div>`
  $('#login').onsubmit = (e) => {
    e.preventDefault()
    const f = new FormData(e.target)
    if (f.get('username') !== 'admin' || f.get('password') !== 'subdeck')
      return toast('演示账号或密码错误')
    sessionStorage.removeItem('loggedOut')
    selectFile(live()[0])
  }
}
function act(a, i) {
  if (a === 'mobile') {
    root.classList.toggle('expanded')
    return
  }
  root.classList.remove('expanded')
  if (
    $('#basic')?.dataset.edit &&
    ['save', 'section', 'visual', 'yaml', 'open', 'logout', 'new', 'batch', 'batchPublish'].includes(a)
  ) {
    if (!$('#basic').reportValidity()) return
    $('#basic').requestSubmit()
  }
  switch (a) {
    case 'close':
      close()
      break

    case 'help':
      if (LIVE) return guard(account)
      modal(
        '本地演示',
        hint(
          '当前使用内置示例，节点、地址和凭据均为虚构。登录、发布和回收站只在此浏览器内模拟，任何操作都不会写入服务器。',
        ) +
          hint('请勿使用真实订阅或密码。退出登录后可体验登录界面。') +
          b('reset', 'rotate-ccw', '重置示例数据'),
      )
      break
    case 'reset':
      if (LIVE) return
      confirm('重置示例', '本地修改和历史版本将清空。', '确认重置', () => {
        localStorage.removeItem(storage)
        drafts.clear()
        files = samples()
        selectFile(files[0])
      })
      break
    case 'settings':
      if (LIVE)
        return modal(
          '发布设置',
          hint('保存后原链接继续有效。新文件通过独立的随机链接下载。') +
            '<dl><dt>订阅站点</dt><dd>' +
            esc(location.host) +
            '</dd><dt>历史版本</dt><dd>保留最近 3 个版本</dd><dt>删除订阅</dt><dd>文件移入回收站，原链接停止下载。</dd></dl>' +
            hint('任何持有订阅链接的人均可下载订阅内容。'),
        )

      modal(
        '发布设置',
        hint('以下为拟上线方案，当前仅预览。') +
          '<dl><dt>目标服务器</dt><dd>Demo Server</dd><dt>订阅目录</dt><dd>/demo/subscriptions</dd><dt>原有订阅</dt><dd>保留已有链接</dd><dt>新增订阅</dt><dd>/s/随机令牌</dd><dt>历史版本</dt><dd>演示保留最近 3 份</dd></dl>' +
          hint(
            '新增链接由 Nginx 统一转发给下载服务。只提供已发布内容，删除后链接失效。后台单独登录。',
          ),
      )
      break
    case 'logout':
      if (LIVE)
        return guardDrafts(() => request('logout').then(signOut).catch(inform))
      guardDrafts(() => {
        drafts.clear()
        sessionStorage.setItem('loggedOut', '1')
        login()
      })
      break
    case 'open':
      if (files[i] !== file) {
        rememberDraft()
        selectFile(files[i])
      }
      break
    case 'new':
      create()
      break
    case 'security':
      return security({
        file,
        esc,
        b,
        ic,
        modal,
        close,
        toast,
        request,
        persist,
        update() {
          $('.access-btn').innerHTML = ic('shield-check') + accessLabel(file)
          paint()
        },
      })
    case 'more':
      modal(
        file.name,
        b('security', 'shield-check', '订阅安全', 'widebtn') +
          b('export', 'download', '下载当前 YAML', 'widebtn') +
          b('delete', 'trash-2', '删除订阅', 'widebtn danger'),
      )
      break
    case 'export': {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([source], { type: 'text/yaml' }))
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 3000)
      close()
      break
    }
    case 'delete':
      confirm(
        '删除订阅',
        file.name +
          (LIVE
            ? ' 将移至回收站，现有链接将停止下载，未发布修改将丢失。'
            : ' 将移至回收站，模拟链接失效。未发布的修改将丢失。'),
        '删除订阅',
        () => {
          if (LIVE) return saveLive('delete', file)
          file.deleted = true
          if (!persist()) {
            file.deleted = false
            return
          }
          drafts.delete(file.name)
          selectFile(live()[0])
          toast('已移至回收站')
        },
      )
      break
    case 'trash':
      modal(
        '回收站',
        files
          .map((f, i) =>
            f.deleted
              ? `<div class="item">${esc(f.name)}${b('restore:' + i, 'rotate-ccw', '恢复')}</div>`
              : '',
          )
          .join('') || hint('回收站为空'),
      )
      break
    case 'restore':
      if (LIVE) return saveLive('restore', files[i])
      files[i].deleted = false
      if (!persist()) {
        files[i].deleted = true
        return
      }
      close()
      if (file) render()
      else selectFile(files[i])
      toast('已恢复')
      break
    case 'history':
      modal(
        '历史版本',
        hint('恢复后可先检查草稿，发布后生效。') +
          [{ when: file.when }, ...file.history]
            .map(
              (v, i) =>
                `<div class="item">${stamp(v.when)} ${i ? b('revert:' + (i - 1), 'rotate-ccw', '恢复为草稿') : '当前发布版'}</div>`,
            )
            .join('') +
          (dirty() ? b('discard', 'rotate-ccw', '撤销未发布的修改') : ''),
      )
      break
    case 'revert':
      if (LIVE)
        return guard(async () => {
          try {
            const item = await request('history', {
              name: file.name,
              rev: file.rev,
              version: file.history[i].rev,
            })
            close()
            source = item.source
            raw = !parsed()
            reset()
            render()
            toast('已恢复为草稿，发布后生效')
          } catch (e) {
            inform(e)
          }
        })
      guard(() => {
        close()
        source = file.history[i].source
        raw = !parsed()
        reset()
        render()
        toast('已恢复为草稿')
      })
      break
    case 'discard':
      guard(() => {
        close()
        drafts.delete(file.name)
        selectFile(file)
      })
      break
    case 'copy':
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(link(file)))
        .then(() =>
          toast(
            LIVE ? '已复制订阅链接，请妥善保管' : '已复制示例链接，仅供预览',
          ),
        )
        .catch(() =>
          modal(
            LIVE ? '订阅链接' : '示例链接',
            field('请手动复制', 'url', link(file), 'text', 'readonly'),
          ),
        )
      break
    case 'section':
    case 'visual':
      if (raw && !parsed()) {
        $('#issues').textContent = problem
        return
      }
      raw = false
      section = i ?? section
      reset()
      render()
      break
    case 'yaml':
      if (!raw) showYaml()
      break
    case 'check':
      if (check())
        $('#issues').textContent =
          'YAML 与基础引用检查通过 · 未运行 Mihomo 内核'
      break
    case 'save':
      publish()
      break
    case 'batch':
    case 'batchGroups':
      editBatch(a === 'batchGroups')
      break
    case 'batchPublish':
      publishBatch()
      break
    case 'duplicate':
      openNode(i, true)
      break
    case 'importNode':
      openNode(null, false, true)
      break
    case 'add':
    case 'edit':
      entry(i)
      break
    case 'remove': {
      const obj = list()[i]
      const plan = section === 0 ? nodeRemoval(data, i) : null
      const refs = section === 1 ? references(obj.name) : []
      if (refs.length) {
        modal(
          '暂时无法删除',
          hint(
            obj.name + ' 仍有 ' + refs.length + ' 处引用，请先调整关联项。',
          ) +
            hint(
              [
                ...new Set(
                  refs.map(([k, j]) =>
                    k === 'rules' ? '分流规则 ' + (j + 1) : data[k][j].name,
                  ),
                ),
              ]
                .slice(0, 8)
                .join('、'),
            ),
        )
        break
      }
      const changes = [hint('从草稿移除 ' + (obj.name || obj) + '？')]
      if (plan) {
        const { groups, empty, detached, rules, legs, noLegs } = plan
        if (groups.length)
          changes.push(
            hint(
              '同时从 ' +
                groups.length +
                ' 个策略组中移除该节点：' +
                groups.join('、'),
            ),
          )
        if (rules.length)
          changes.push(
            hint(
              '删除 ' +
                rules.length +
                ' 条指向该节点的规则：' +
                rules.join('、'),
            ),
          )
        if (detached.length)
          changes.push(hint('清除代理引用：' + detached.join('、')))
        if (legs.length)
          changes.push(
            hint('移除关联链路并同步调整带宽和启动配置：' + legs.join('、')),
          )
        if (rules.length || detached.length)
          changes.push(
            hint('相关流量可能改用后续规则、默认出口或直连。请在发布前核对。'),
          )
        if (empty.length)
          changes.push(
            hint(
              '「' +
                empty.join('、') +
                '」将变为空组，发布前请补充成员或删除空组。',
            ),
          )
        if (noLegs.length)
          changes.push(
            hint(
              '「' +
                noLegs.join('、') +
                '」将没有可用链路，发布前请添加链路或删除该节点。',
            ),
          )
      }
      modal('删除' + actions[section], changes.join(''), '删除', () => {
        if (plan) doc = withoutNode(doc, data, i, plan)
        else doc.deleteIn([keys[section], i])
        commit('已删除')
      })
      break
    }
    case 'prev':
    case 'next':
      page += a === 'prev' ? -1 : 1
      rows()
      break
  }
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]')
  if (!btn) return
  const [a, i] = btn.dataset.act.split(':')

  act(a, i == null ? undefined : Number(i))
})
window.onbeforeunload = (e) => {
  if ((unpublished().length || $('#basic')?.dataset.edit) && $('#panel')) {
    e.preventDefault()
    e.returnValue = true
  }
}
if (LIVE) {
  window.addEventListener('subdeck-logout', signOut)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  request('list')
    .then((result) => {
      files = result.files
      selectFile(live()[0])
    })
    .catch((e) => {
      login()
      if (e.message !== '请重新登录') inform(e)
    })
} else if (sessionStorage.getItem('loggedOut')) login()
else selectFile(live()[0])
