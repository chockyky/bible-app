// 말씀동행 사이트 서버: 화면(정적 파일)은 그대로 보여 주고, /api/* 와 정해진 시간 알림만 처리해요.
// - POST /api/notify  : 그룹 멤버에게 알림 보내기 (로그인한 사람만, 같은 그룹 사람에게만)
// - 10분마다(cron)    : '매일 읽을 시간' · '그룹 함께 읽는 시간'이 된 사람에게 알림
// 필요한 비밀 값(Cloudflare 대시보드 → Workers → malsseum → 설정 → 변수와 비밀): VAPID_PRIVATE, PUSH_KEY

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.pathname === '/api/notify') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
      if (req.method === 'POST') return notify(req, env).catch(e => json({ error: String(e?.message || e) }, 500))
      return json({ error: 'method' }, 405)
    }
    return env.ASSETS.fetch(req)
  },
  async scheduled(_ev, env, ctx) { if (env.PUSH_KEY && env.VAPID_PRIVATE) ctx.waitUntil(due(env)) },   // 비밀 값을 넣기 전에는 쉬어요
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...cors } })

/** Supabase 함수(RPC) 부르기. token이 있으면 그 사람 이름으로 */
async function rpc(env, fn, args, token) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON, authorization: `Bearer ${token || env.SUPABASE_ANON}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`)
  return r.status === 204 ? null : r.json()
}

async function notify(req, env) {
  if (!env.VAPID_PRIVATE) return json({ error: 'setup' }, 503)
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'login' }, 401)
  const { group, message } = await req.json().catch(() => ({}))
  const msg = String(message || '').trim().slice(0, 80)
  if (!group || !msg) return json({ error: 'bad' }, 400)
  const list = await rpc(env, 'push_group', { p_group: group }, token)   // 같은 그룹이 아니면 빈 목록
  if (!list?.length) return json({ sent: 0 })
  const sent = await sendAll(env, list.map(s => ({ ...s, payload: { title: s.title, body: s.sender ? `${s.sender}: ${msg}` : msg, url: '/' } })))
  return json({ sent })
}

async function due(env) {
  // 한국 시간 기준 10분 단위 (예: 21:00, 21:10)
  const k = new Date(Date.now() + 9 * 3600e3), hh = String(k.getUTCHours()).padStart(2, '0'), mm = String(Math.floor(k.getUTCMinutes() / 10) * 10).padStart(2, '0')
  const list = await rpc(env, 'push_due', { p_key: env.PUSH_KEY, p_time: `${hh}:${mm}` })
  if (list?.length) await sendAll(env, list.map(s => ({ ...s, payload: { title: s.title, body: s.body, url: '/' } })))
}

async function sendAll(env, subs) {
  let ok = 0
  await Promise.all(subs.map(async s => {
    try {
      const r = await webpush(env, s, JSON.stringify(s.payload))
      if (r.status === 404 || r.status === 410) await rpc(env, 'push_gone', { p_key: env.PUSH_KEY, p_endpoint: s.endpoint }).catch(() => {})
      else if (r.ok) ok++
    } catch { /* 한 사람이 실패해도 나머지는 보내요 */ }
  }))
  return ok
}

// ---------- Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) ----------
const enc = new TextEncoder()
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0))
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o }
const hmac = async (key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data))

async function vapidAuth(env, endpoint) {
  const pub = unb64u(env.VAPID_PUBLIC)
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://malsseum.per100g.workers.dev' })))
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`))
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`
}

async function webpush(env, sub, text) {
  const uaPub = unb64u(sub.p256dh), authSecret = unb64u(sub.auth)
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256))
  const prkKey = await hmac(authSecret, shared)
  const ikm = (await hmac(prkKey, cat(enc.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])))).slice(0, 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc.encode(text), new Uint8Array([2]))))
  const header = new Uint8Array(21); header.set(salt, 0); new DataView(header.buffer).setUint32(16, 4096); header[20] = 65
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: { authorization: await vapidAuth(env, sub.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'normal' },
    body: cat(header, asPub, ct),
  })
}
