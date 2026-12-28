import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TZ, previewTextSize, saveTextSize, useTextSize } from '../lib/textsize'

/** 글씨 크기 고르기 창. 처음 한 번은 꼭 골라야 닫혀요 (first) */
export function TextSizeAsk({ first, onClose }: { first?: boolean; onClose?: () => void }) {
  const saved = useTextSize(), [z, setZ] = useState<number | null>(first ? null : saved ?? 0), box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus() }, [])
  return createPortal(<><div className="tdscrim tzscrim" />
    <div className="tdmodal tzask" role="dialog" aria-modal="true" aria-label="글씨 크기" tabIndex={-1} ref={box}>
      <b>글씨 크기를 골라 주세요</b>
      <p>내 정보에서 언제든 바꿀 수 있어요.</p>
      <div className="tzlist" role="radiogroup" aria-label="글씨 크기">
        {TZ.map((t, i) => <button key={t} role="radio" aria-checked={z === i} style={{ fontSize: 15 + i * 2 }} onClick={() => { setZ(i); previewTextSize(i) }}><span>{t}{i === 0 && ' (기존)'}</span><i aria-hidden="true">{z === i ? '✓' : ''}</i></button>)}
      </div>
      <button className="btn wide" disabled={z === null} onClick={() => { saveTextSize(z!); onClose?.() }}>이 크기로 하기</button>
    </div></>, document.body)
}

/** 내 정보 → 글씨 크기 */
export function TextSizeCard() {
  const z = useTextSize() ?? 0, [open, setOpen] = useState(false)
  return (<><div className="card thcard"><span><b>글씨 크기</b></span><button className="chip big" onClick={() => setOpen(true)}>{TZ[z]}</button></div>
    {open && <TextSizeAsk onClose={() => setOpen(false)} />}</>)
}
