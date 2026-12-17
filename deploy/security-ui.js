export function accessLabel(file) {
  const a = file.access
  if (a?.paused) return '已暂停'
  if (a?.until && a.until <= Date.now()) return '已过期'
  if (a?.allow?.length) return '限 IP 下载'
  if (a?.until) return '限时下载'
  return '订阅安全'
}

function localTime(ms) {
  if (!ms) return ''
  const date = new Date(ms)
  return new Date(ms - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

export function security({
  file,
  esc,
  b,
  ic,
  modal,
  close,
  toast,
  request,
  persist,
  update,
}) {
  const legacy = LIVE ? !file.url.startsWith('/s/') : file.legacy
  const a = file.access || {
    paused: false,
    until: null,
    allow: [],
    audit: true,
  }
  const rotate = legacy ? '迁移到随机链接' : '重置订阅链接'
  const mark = (v) => (v ? 'checked' : '')
  const meta = { name: file.name, accessRev: file.accessRev }
  const save = async (action, access) => {
    if (LIVE) Object.assign(file, await request(action, { ...meta, access }))
    else {
      const before = { ...file }
      if (action === 'rotate')
        Object.assign(file, {
          legacy: false,
          token: crypto.randomUUID().replaceAll('-', ''),
        })
      else file.access = access
      if (!persist()) {
        delete file.access
        Object.assign(file, before)
        return
      }
    }
    update()
    close()
    toast(
      action === 'rotate'
        ? '旧链接已失效，请复制新链接更新客户端'
        : LIVE
          ? '订阅安全设置已生效'
          : '已保存本地演示设置',
    )
  }
  const draw = () => {
    modal(
      '订阅安全',
      `<section class="access-form">
      <div class="access-name">${ic('shield-check', 21)}<strong>${esc(file.name)}</strong><small>${legacy ? '旧版链接' : '随机链接'}</small></div>
      <label class="access-toggle">允许订阅下载<input type="checkbox" role="switch" name="enabled" ${mark(!a.paused)}></label>
      <label>到期时间（本地时区，留空永久有效）<input type="datetime-local" name="until" value="${localTime(a.until)}" max="9999-12-31T23:59"></label>
      <label>IP 白名单<textarea name="allow" rows="3" spellcheck="false" placeholder="192.0.2.8&#10;2001:db8::/48">${esc(a.allow.join('\n'))}</textarea><small>每行一个 IPv4、IPv6 或 CIDR，最多 100 条。留空不限来源。</small></label>
      <label class="access-toggle">记录下载请求<input type="checkbox" role="switch" name="audit" ${mark(a.audit)}></label>
      <small>保留最近 100 条脱敏记录。关闭并保存会清空记录。</small>
      <details><summary>查看访问记录</summary><div class="access-log"></div></details>
      <div class="access-danger">${b('rotate-link', 'rotate-ccw', rotate, 'widebtn danger')}<small>旧地址将立即失效，所有客户端都需要更新链接。</small></div>
      ${LIVE ? '' : '<small>离线演示仅模拟操作，不会控制真实下载。</small>'}
    </section>`,
      '保存设置',
      async (fd) => {
        const allow = fd
          .get('allow')
          .split(/[\n,，]/)
          .map((s) => s.trim())
          .filter(Boolean)
        const until = fd.get('until')
          ? new Date(fd.get('until')).getTime()
          : null
        if (until !== null && !Number.isFinite(until))
          throw Error('请检查到期时间')
        if (allow.length > 100) throw Error('最多 100 条 IP 规则')
        await save('access', {
          paused: !fd.has('enabled'),
          until,
          allow,
          audit: fd.has('audit'),
        })
      },
    )
    const form = document.querySelector('.access-form')
    const rotateBtn = form.querySelector('[data-act="rotate-link"]')
    form.oninput = () => {
      rotateBtn.disabled = true
      rotateBtn.nextElementSibling.textContent =
        '请先保存或取消当前修改，再更换链接。'
    }
    rotateBtn.onclick = () => {
      modal(
        rotate,
        `<p class="hint">确认更换「${esc(file.name)}」的订阅地址？原链接将立即失效，无法撤销。文件内容和安全设置不变。</p><label class="inline access-confirm"><input type="checkbox" required>我会为所有客户端更新链接</label>`,
        '确认更换',
        () => save('rotate'),
      )
    }
    const details = form.querySelector('details')
    details.ontoggle = async () => {
      if (!details.open) return
      const log = form.querySelector('.access-log')
      log.textContent = '加载中…'
      try {
        const records = LIVE
          ? (await request('records', { name: file.name })).records
          : []
        const labels = {
          allowed: '已允许',
          denied: 'IP 受限',
          unknown: '来源未知',
          paused: '已暂停',
          expired: '已过期',
        }
        log.innerHTML =
          records
            .map(
              (r) =>
                `<div><time title="${esc(new Date(r.at).toLocaleString())}">${esc(new Date(r.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))}</time><span>${esc(r.ip)} · ${esc(r.method)}</span><em class="${r.result === 'allowed' ? 'ok' : ''}">${esc(labels[r.result])}</em></div>`,
            )
            .join('') || '暂无访问记录'
      } catch (e) {
        log.textContent = e.message
      }
    }
  }
  draw()
}
