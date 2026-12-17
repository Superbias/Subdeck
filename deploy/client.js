let expiry,
  locked = false
export async function request(action, body = {}) {
  if (locked) throw Error('正在处理上一个请求')
  locked = true
  const elements = [
    document.querySelector('#app'),
    document.querySelector('dialog'),
  ]
  try {
    elements.forEach((el) => (el.inert = true))
    const res = await fetch('api/' + action, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-Subdeck': '1' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    })
    const value = await res
      .json()
      .catch(() => ({ error: '服务器返回异常，请刷新后核对发布状态' }))
    if (res.status === 401 && action !== 'login') {
      clearTimeout(expiry)
      window.dispatchEvent(new Event('subdeck-logout'))
    }
    if (!res.ok || value.error) throw Error(value.error || '服务器请求失败')
    if (value.expires) {
      clearTimeout(expiry)
      expiry = setTimeout(
        () => window.dispatchEvent(new Event('subdeck-logout')),
        Math.max(0, value.expires - Date.now()),
      )
    }
    if (action === 'logout' || action === 'password') clearTimeout(expiry)
    return value
  } catch (e) {
    if (e.name === 'TimeoutError' || e instanceof TypeError)
      throw Error('网络异常，请刷新核对服务器状态')
    throw e
  } finally {
    locked = false
    elements.forEach((el) => (el.inert = false))
  }
}
