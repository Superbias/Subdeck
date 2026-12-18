import { isAlias, isMap, isSeq, parseDocument, visit } from 'yaml'
import { dynamicMembers, parse, validate } from './model.js'
import { verifyNode } from './protocols.js'
import { fromLink } from './share.js'

const reserved = new Set([
  'DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL',
])

export function readBatchNodes(input) {
  const lines = input.trim().split(/\r?\n/).filter((line) => line.trim())
  if (!lines.length) throw Error('请粘贴要导入的节点')
  if (lines[0].trim().match(/^[\w+-]+:\/\//)) {
    return lines.map((line, i) => {
      try {
        const node = fromLink(line)
        verifyNode(node)
        return { node }
      } catch {
        throw Error('第 ' + (i + 1) + ' 条分享链接无法导入，请核对格式和必填字段')
      }
    })
  }
  const doc = parseDocument(input, { logLevel: 'silent' })
  if (doc.errors.length || doc.warnings.length)
    throw Error('节点 YAML 格式有误，请检查缩进和字段')
  const sequence = doc.get('proxies', true) ?? doc.contents
  const value = doc.toJS({ maxAliasCount: 80 })
  const nodes = Array.isArray(value) ? value : value?.proxies ?? [value]
  const items = isSeq(sequence) ? sequence.items : [sequence]
  if (!Array.isArray(nodes) || !nodes.length)
    throw Error('请填写节点映射、节点列表或 proxies 列表')
  return nodes.map((node, i) => {
    verifyNode(node)
    if (reserved.has(node.name)) throw Error('不能使用内置策略名称 ' + node.name)
    let ast = isMap(items[i]) ? items[i] : undefined
    // References from the pasted document cannot be copied into another file.
    visit(ast, (_, item) => {
      if (isAlias(item) || item.anchor) ast = undefined
    })
    return { node, ast }
  })
}

export function planBatch(source, { imports = [], names = [], groups = [], remove }) {
  const { doc, data } = parse(source)
  const proxies = data.proxies || []
  const policies = data['proxy-groups'] || []
  const nodeNames = new Set(proxies.map((node) => node.name))
  const groupNames = new Set(policies.map((group) => group.name))
  const added = [], skipped = [], edits = [], empty = []
  const shared = new Set()
  visit(doc, { Alias: (_, alias) => shared.add(alias.resolve(doc)) })
  function editable(path, value) {
    const node = doc.getIn(path, true)
    if (shared.has(node)) throw Error('选中的 YAML 字段使用了共享锚点，请先在 YAML 中拆分引用')
    if (isAlias(node)) {
      const copy = doc.createNode(value, { aliasDuplicateObjects: false })
      doc.setIn(path, copy)
      return copy
    }
    return node
  }
  for (const { node, ast } of imports) {
    if (reserved.has(node.name) || groupNames.has(node.name) || nodeNames.has(node.name)) {
      skipped.push(node.name)
      continue
    }
    if (!doc.has('proxies')) doc.set('proxies', doc.createNode([]))
    editable(['proxies'], proxies)
    doc.addIn(['proxies'], ast?.clone(doc.schema) ??
      doc.createNode(node, { aliasDuplicateObjects: false }))
    nodeNames.add(node.name)
    added.push(node.name)
  }
  const members = [...new Set(imports.length ? added : names)]
  const missing = members.filter((name) => !nodeNames.has(name))
  const available = new Set(members.filter((name) => nodeNames.has(name)))
  for (const i of groups) {
    const group = policies[i]
    const original = group.proxies || []
    const changed = remove
      ? [...new Set(original.filter((name) => available.has(name)))]
      : [...available].filter((name) => !original.includes(name))
    if (!changed.length) continue
    editable(['proxy-groups'], policies)
    editable(['proxy-groups', i], group)
    const path = ['proxy-groups', i, 'proxies']
    let seq = editable(path, original)
    if (!seq) {
      seq = doc.createNode([])
      doc.setIn(path, seq)
    }
    if (remove) {
      seq.items = seq.items.filter((item, j) => {
        if (!available.has(original[j])) return true
        if (shared.has(item)) throw Error('待移除的 YAML 成员使用了共享锚点，请先拆分引用')
        return false
      })
      if (!seq.items.length && !dynamicMembers(group)) empty.push(group.name)
    } else {
      for (const name of changed) seq.add(name)
    }
    edits.push({ group: group.name, names: changed })
  }
  if (!added.length && !edits.length) return { added, skipped, edits, empty, missing }
  const updated = doc.toString({ lineWidth: 0 })
  const result = parse(updated).data
  let issue = ''
  try {
    validate(result)
  } catch (error) {
    issue = error.message
  }
  return { source: updated, added, skipped, edits, empty, missing, issue }
}
