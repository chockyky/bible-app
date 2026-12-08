// 본문 글씨체: 고른 것만 그때 받아요 (한 번 받으면 앱 저장소에 남아서 인터넷 없이도 보여요)
const G = (q: string) => `https://fonts.googleapis.com/css2?family=${q}&display=swap`
const SERIF = '"Noto Serif KR",serif', SANS = '"Noto Sans KR",system-ui,sans-serif'
export type ReadFont = { k: string; n: string; stack: string; css?: string }
export const FONTS: ReadFont[] = [
  { k: 'gowun', n: '고운바탕', stack: `"Gowun Batang",${SERIF}` },   // 기본 (처음부터 받아 둬요)
  { k: 'myeongjo', n: '나눔명조', stack: `"Nanum Myeongjo",${SERIF}`, css: G('Nanum+Myeongjo:wght@400;700') },
  { k: 'maru', n: '마루부리', stack: `"MaruBuri",${SERIF}`, css: 'https://hangeul.pstatic.net/hangeul_static/css/maru-buri.css' },
  { k: 'serif', n: '본명조', stack: `"Noto Serif KR",serif`, css: G('Noto+Serif+KR:wght@400;700') },
  { k: 'dodum', n: '고운돋움', stack: `"Gowun Dodum",${SANS}`, css: G('Gowun+Dodum') },
  { k: 'noto', n: '노토산스', stack: SANS },
  { k: 'ibm', n: 'IBM 플렉스', stack: `"IBM Plex Sans KR",${SANS}`, css: G('IBM+Plex+Sans+KR:wght@400;700') },
  { k: 'sunflower', n: '해바라기', stack: `"Sunflower",${SANS}`, css: G('Sunflower:wght@300;500;700') },
  { k: 'pretendard', n: '프리텐다드', stack: `"Pretendard Variable",Pretendard,${SANS}`, css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' },
  { k: 'square', n: '나눔스퀘어 네오', stack: `"NanumSquareNeo",${SANS}`, css: 'https://hangeul.pstatic.net/hangeul_static/css/nanum-square-neo.css' },
]
export const fontOf = (k?: string) => FONTS.find(f => f.k === k) ?? FONTS[0]
const loaded = new Set<string>()
/** 본문 글씨체 적용 (필요하면 글꼴 파일을 받아요) */
export function applyFont(k?: string) {
  const f = fontOf(k)
  if (f.css && !loaded.has(f.css)) {
    loaded.add(f.css)
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css; l.crossOrigin = 'anonymous'
    document.head.appendChild(l)
  }
  document.documentElement.style.setProperty('--read', f.stack)
}
