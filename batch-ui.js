import { planBatch, readBatchNodes } from './batch.js'
import { parse } from './model.js'

export function batchEditor({ files, current, sourceFor, esc, hint, modal, save, single }) {
  const title = single ? '批量编辑策略组' : '批量编辑订阅'
  const checkbox = (field, value, label, checked = false) =>
    `<label class="batch-check"><input type="checkbox" name="${field}" value="${esc(value)}" ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>`
  const picker = (label, items) =>
    `<fieldset class="batch-picker"><legend>${esc(label)}</legend>${items.join('') || hint('没有可选项')}</fieldset>`
  const selected = (fd, field) => fd.getAll(field)

  function targets(previous) {
    modal(
      title,
      picker('订阅文件', files.map((file) =>
        checkbox('file', file.name, file.name, previous.includes(file.name)),
      )),
      '下一步',
      (fd) => {
        const names = selected(fd, 'file')
        if (!names.length) throw Error('请至少选择一份订阅')
        configure(files.filter((file) => names.includes(file.name)))
      },
      true,
    )
  }

  function configure(chosen, previous) {
    const entries = chosen.map((file) => {
      const source = sourceFor(file)
      try {
        return { file, source, data: parse(source).data }
      } catch {
        return { file, source, error: 'YAML 格式有误，请先打开这份订阅修正' }
      }
    })
    const valid = entries.filter((entry) => !entry.error)
    const nodes = [...new Set(valid.flatMap(({ data }) =>
      (data.proxies || []).map((node) => node.name),
    ))]
    const operation = previous?.get('operation') || (single ? 'add' : 'import')
    const back = (label) => `<button type="button" id="batch-back">${label}</button>`
    modal(
      title,
      `${!single ? back('返回选择订阅') : ''}<label>操作<select name="operation">
        ${!single ? '<option value="import">批量新增节点</option>' : ''}
        <option value="add">加入策略组</option>
        <option value="remove">从策略组移除</option>
      </select></label>
      <label class="batch-import">节点分享链接或 YAML<textarea name="nodes" rows="6" placeholder="每行一条分享链接，或粘贴 YAML 节点列表">${esc(previous?.get('nodes'))}</textarea></label>
      <div class="batch-nodes">${picker('节点', nodes.map((name) =>
        checkbox('node', name, name, previous?.getAll('node').includes(name)),
      ))}</div>
      <p class="hint batch-group-hint"></p>
      ${entries.map(({ file, data, error }, i) => data
        ? picker(single ? '策略组' : file.name + ' · 策略组', (data['proxy-groups'] || []).map((group, j) =>
          checkbox('group-' + i, j, group.name, previous?.getAll('group-' + i).includes(String(j))),
        ))
        : hint(file.name + ' · ' + error),
      ).join('')}`,
      '预览变更',
      (fd) => {
        const mode = fd.get('operation')
        const imports = mode === 'import' ? readBatchNodes(fd.get('nodes')) : []
        const names = selected(fd, 'node')
        const groups = entries.map((_, i) => selected(fd, 'group-' + i).map(Number))
        if (mode !== 'import' && (!names.length || !groups.some((list) => list.length)))
          throw Error('请至少选择一个节点和一个策略组')
        const results = entries.map((entry, i) => {
          if (entry.error) return entry
          try {
            const { source: updated, ...details } = planBatch(entry.source, {
              imports, names, groups: groups[i], remove: mode === 'remove',
            })
            return { file: entry.file, updated, ...details }
          } catch (error) {
            return { file: entry.file, error: error.message }
          }
        })
        preview(results, fd, chosen, mode)
      },
      true,
    )
    const form = document.querySelector('dialog form')
    const select = form.elements.operation
    select.value = operation
    select.onchange = () => {
      const importing = select.value === 'import'
      form.querySelector('.batch-import').hidden = !importing
      form.querySelector('.batch-nodes').hidden = importing
      form.querySelector('.batch-group-hint').textContent = importing
        ? '可勾选策略组，将本次新增的节点加入所选组。'
        : select.value === 'remove'
          ? '移除组内显式成员。通过提供者或自动包含加入的节点仍按组配置加载。'
          : '请选择要调整的策略组。'
    }
    select.onchange()
    if (!single) form.querySelector('#batch-back').onclick =
      () => targets(chosen.map((file) => file.name))
  }

  function preview(results, fd, chosen, mode) {
    const changed = results.filter((result) => result.updated)
    const verb = mode === 'remove' ? '移除' : '加入'
    modal(
      '预览批量变更',
      '<button type="button" id="batch-back">返回修改</button>' +
        results.map(({ file, added, skipped, edits, missing, empty, issue, error, updated }) =>
          `<section class="batch-result"><h4>${esc(file.name)}</h4>${
            error ? hint('无法编辑 · ' + error) :
              [
                !updated && hint('无变更'),
                added.length && hint('新增节点 · ' + added.join('、')),
                skipped.length && hint('同名已跳过 · ' + skipped.join('、')),
                missing.length && hint('该订阅没有这些节点 · ' + missing.join('、')),
                ...edits.map((edit) => hint(edit.group + ' · ' + verb + ' ' + edit.names.join('、'))),
                empty.length && hint('发布前请处理空组 · ' + empty.join('、')),
                issue && !empty.length && hint('发布检查 · ' + issue),
              ].filter(Boolean).join('')
          }</section>`,
        ).join(''),
      changed.length ? '写入草稿' : '',
      () => save(changed),
      true,
    )
    document.querySelector('#batch-back').onclick = () => configure(chosen, fd)
  }

  if (single) configure([current])
  else targets(current ? [current.name] : [])
}
