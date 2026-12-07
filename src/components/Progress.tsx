// 진도: 전체 → 구약·신약 → 책별 (내 기록 · 관리자의 성도 진도에서 같이 써요)
import { useState } from 'react'
import { BOOKS } from '../data/books'
import { ALL_CH, NT_CH, OT, OT_CH, pct, sum, type Progress } from '../lib/church'

export function ProgressView({ p, verb = '읽었어요' }: { p: Progress; verb?: string }) {
  const [open, setOpen] = useState<'ot' | 'nt' | null>(null)
  const all = sum(p.books), P = pct(all, ALL_CH), C = 2 * Math.PI * 42
  const parts = [['ot', '구약', sum(p.books, 0, OT), OT_CH, 0, OT], ['nt', '신약', sum(p.books, OT), NT_CH, OT, 66]] as const
  return (<div className="prog2">
    <div className="ring2">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" className="rt" /><circle cx="50" cy="50" r="42" className="rf" strokeDasharray={`${C * P / 100} ${C}`} transform="rotate(-90 50 50)" /><text x="50" y="58" textAnchor="middle">{P}%</text></svg>
      <div><b>성경 전체</b><span>{ALL_CH.toLocaleString()}장 중 {all.toLocaleString()}장 {verb}</span></div>
    </div>
    {parts.map(([k, t, n, d, a, b]) => <div key={k}>
      <button className="pbar" aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
        <span className="pl"><b>{t} {open === k ? '⌃' : '›'}</b><span>{pct(n, d)}% <small>{n}/{d}장</small></span></span>
        <span className="pt"><i style={{ width: pct(n, d) + '%' }} /></span>
      </button>
      {open === k && <div className="pbooks">{BOOKS.slice(a, b).map(bk => { const r = p.books[bk.no - 1], q = pct(r, bk.chapters)
        return <div key={bk.no} className="pbook"><span className="pbn">{bk.name}</span><span className="pt"><i style={{ width: q + '%' }} /></span><span className="pv">{q}%</span></div> })}</div>}
    </div>)}
  </div>)
}

