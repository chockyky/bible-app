// 처음 들어올 때: 휴대폰은 먼저 앱 설치(홈 화면에 추가) → 설치한 앱에서 로그인 · 회원가입
import { useEffect, useState } from 'react'
import { AuthForms } from './Cloud'

const ua = navigator.userAgent
export const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua))
export const isAndroid = /Android/i.test(ua)
export const isMobile = isIOS || isAndroid
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|BAND\//i.test(ua)
const isKakao = /KAKAOTALK/i.test(ua)
const iosChrome = isIOS && /CriOS/i.test(ua)
const iosOther = isIOS && /FxiOS|EdgiOS|Whale/i.test(ua)
const isSamsung = /SamsungBrowser/i.test(ua)

const Share = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>
const More = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
const Dots = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
const Plus = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></svg>

/** 앱 설치 안내 (휴대폰 브라우저로 들어왔을 때) */
export function InstallScreen({ onBrowse, toast }: { onBrowse: () => void; toast: (m: string) => void }) {
  const [bip, setBip] = useState<any>((window as any).__bip || null)
  const [installed, setInstalled] = useState(false)
  useEffect(() => {
    const f = (e: Event) => { e.preventDefault(); (window as any).__bip = e; setBip(e) }
    const g = () => setInstalled(true)
    addEventListener('beforeinstallprompt', f); addEventListener('appinstalled', g)
    return () => { removeEventListener('beforeinstallprompt', f); removeEventListener('appinstalled', g) }
  }, [])
  const url = location.origin
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast('주소를 복사했어요'), () => toast(url))
  const openOutside = () => {
    if (isKakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
    else if (isAndroid) location.href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`
  }
  let body: React.ReactNode
  if (installed) body = <div className="steps"><p className="big">설치됐어요! 🎉</p><p>휴대폰 홈 화면에 생긴 <b>말씀동행</b> 아이콘을 눌러 열어 주세요. 거기서 회원가입하면 돼요.</p></div>
  else if (inApp) body = (<div className="steps">
    <p className="big">다른 브라우저로 열어 주세요</p>
    <p>{isKakao ? '카카오톡' : '지금 이 앱'} 안의 브라우저에서는 홈 화면에 추가가 안 돼요. Safari나 크롬으로 열면 돼요.</p>
    {(isKakao || isAndroid) && <button className="btn wide" onClick={openOutside}>다른 브라우저로 열기</button>}
    <p className="small">버튼이 안 되면 화면의 <b>⋯ / 공유</b> 메뉴에서 <b>다른 브라우저로 열기</b>(또는 Safari로 열기)를 눌러요. 그래도 없으면 <button className="linkbtn" onClick={copy}>주소 복사</button> 후 브라우저에 붙여 넣어 주세요.</p>
  </div>)
  else if (isIOS) body = (<div className="steps">
    <p className="big">홈 화면에 추가해 주세요</p>
    {iosChrome ? <ol>
      <li>주소창 오른쪽의 <span className="ic"><Share /></span> <b>공유</b> 버튼을 눌러요</li>
      <li>공유 창 아래쪽 <span className="ic"><More /></span> <b>더 보기</b>를 눌러요</li>
      <li><span className="ic"><Plus /></span> <b>홈 화면에 추가</b>를 눌러요</li>
      <li>오른쪽 위 <b>추가</b>를 눌러요</li>
    </ol> : iosOther ? <ol>
      <li>브라우저의 <span className="ic"><Share /></span> <b>공유</b> 메뉴를 열어요</li>
      <li><span className="ic"><Plus /></span> <b>홈 화면에 추가</b>를 눌러요 (안 보이면 <b>더 보기</b>)</li>
      <li>오른쪽 위 <b>추가</b>를 눌러요</li>
    </ol> : <ol>
      <li>주소창 옆 <span className="ic"><Dots /></span> <b>메뉴</b>를 누르고 <span className="ic"><Share /></span> <b>공유</b>를 눌러요 <span className="small">(공유 버튼이 바로 보이면 그걸 눌러요)</span></li>
      <li>공유 창 아래쪽 <span className="ic"><More /></span> <b>더 보기</b>를 눌러요</li>
      <li><span className="ic"><Plus /></span> <b>홈 화면에 추가</b>를 눌러요</li>
      <li>오른쪽 위 <b>추가</b>를 눌러요</li>
    </ol>}
    <p>홈 화면에 생긴 <b>말씀동행</b> 아이콘으로 열면 돼요.</p>
  </div>)
  else if (bip) body = (<div className="steps">
    <p className="big">앱을 설치해 주세요</p>
    <p>버튼 하나로 홈 화면에 말씀동행이 생겨요.</p>
    <button className="btn wide" onClick={async () => { bip.prompt(); const r = await bip.userChoice; if (r?.outcome === 'accepted') setInstalled(true) }}>앱 설치하기</button>
  </div>)
  else body = (<div className="steps">
    <p className="big">앱을 설치해 주세요</p>
    <ol>
      <li>오른쪽 위(삼성 인터넷은 아래) <b>⋮ 메뉴</b>를 눌러요</li>
      <li><b>{isSamsung ? '현재 페이지 추가 → 홈 화면' : '앱 설치'}</b> 또는 <b>홈 화면에 추가</b>를 눌러요</li>
      <li>홈 화면의 <b>말씀동행</b> 아이콘으로 열어요</li>
    </ol>
  </div>)
  return (<div className="gate">
    <div className="gin">
      <img src="/icon-192.png" alt="" width="72" height="72" className="glogo" />
      <h1>말씀동행</h1>
      <p className="gsub">개역한글 성경을 읽고 · 듣고 · 필사하며 함께 걸어요</p>
      <div className="card">{body}</div>
      <button className="linkbtn gskip" onClick={onBrowse}>설치하지 않고 둘러보기</button>
    </div>
  </div>)
}

/** 로그인 · 회원가입 (설치한 앱이나 PC에서 처음 열었을 때) */
export function AuthScreen({ onDone, onBrowse, toast }: { onDone: (joined: boolean) => void; onBrowse: () => void; toast: (m: string) => void }) {
  return (<div className="gate">
    <div className="gin">
      <img src="/icon-192.png" alt="" width="64" height="64" className="glogo" />
      <h1>말씀동행</h1>
      <p className="gsub">가입하면 형광펜·메모·필사·기록이 휴대폰과 PC에 똑같이 맞춰지고, 지인들과 함께 읽을 수 있어요.</p>
      <AuthForms toast={toast} onDone={onDone} start="join" />
      <button className="linkbtn gskip" onClick={onBrowse}>로그인 없이 둘러보기</button>
    </div>
  </div>)
}
