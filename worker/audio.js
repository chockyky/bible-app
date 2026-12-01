// 말씀동행 음성 전달 Worker.
// R2 버킷(비공개)의 <책번호>/<장 3자리>.mp3 만 내보낸다. 무료 Workers 요금제의 하루 요청 한도가
// 그대로 상한이 되어, 한도를 넘으면 요청이 막힐 뿐 요금은 생기지 않는다.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
}
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: CORS })
    const m = new URL(req.url).pathname.match(/^\/(\d{1,2})\/(\d{3})\.mp3$/)
    if (!m) return new Response('Not found', { status: 404, headers: CORS })
    const key = `${Number(m[1])}/${m[2]}.mp3`
    const ranged = req.headers.has('range')
    const obj = req.method === 'HEAD' ? await env.AUDIO.head(key) : await env.AUDIO.get(key, { range: req.headers, onlyIf: req.headers })
    if (!obj) return new Response('Not found', { status: 404, headers: CORS })
    const h = new Headers(CORS)
    obj.writeHttpMetadata(h)
    h.set('ETag', obj.httpEtag); h.set('Accept-Ranges', 'bytes'); h.set('Content-Type', 'audio/mpeg')
    h.set('Cache-Control', 'public, max-age=31536000, immutable')
    if (req.method === 'HEAD') { h.set('Content-Length', String(obj.size)); return new Response(null, { headers: h }) }
    if (!('body' in obj)) return new Response(null, { status: 304, headers: h })
    if (ranged && obj.range) {
      const r = obj.range
      const offset = 'suffix' in r ? obj.size - r.suffix : (r.offset ?? 0)
      const length = 'suffix' in r ? r.suffix : (r.length ?? obj.size - offset)
      h.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`)
      h.set('Content-Length', String(length))
      return new Response(obj.body, { status: 206, headers: h })
    }
    h.set('Content-Length', String(obj.size))
    return new Response(obj.body, { headers: h })
  },
}
