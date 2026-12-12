// 아주 작은 엑셀(.xlsx) 만들기: 시트 하나, 글자 칸(일부 글자만 색·굵게 가능), 칸 배경색, 첫 줄 고정·거르기.
// 큰 라이브러리 없이 압축하지 않은 zip으로 묶어요 (형광펜 내보내기 정도는 가벼워요).
// 이 파일은 앱의 다른 코드에 기대지 않아요 (node --test로 바로 시험할 수 있게).

export type Run = { t: string; color?: string; bold?: boolean; underline?: boolean }
/** 칸: 글자, 숫자, 또는 { 글자 조각들 / 글자 + 배경색 } */
export type Cell = string | number | null | { runs?: Run[]; v?: string | number; fill?: string; bold?: boolean }
export type SheetSpec = { name: string; header: string[]; rows: Cell[][]; widths?: number[]; center?: number[] }

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const col = (i: number) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }
const FONT = '맑은 고딕'
const rgb = (hex: string) => 'FF' + hex.replace('#', '').toUpperCase()

export function makeXlsx(sheet: SheetSpec): Uint8Array {
  // 배경색마다 스타일 하나씩 (0: 기본, 1: 첫 줄, 2: 줄바꿈, 3: 가운데, 4~: 줄바꿈 + 배경색)
  const fills: string[] = []
  const fillIdx = (hex: string) => { const k = hex.toUpperCase(); let i = fills.indexOf(k); if (i < 0) { fills.push(k); i = fills.length - 1 } return i }
  const strings: string[] = [], sIdx = new Map<string, number>()
  const addStr = (xml: string) => { let i = sIdx.get(xml); if (i === undefined) { i = strings.length; strings.push(xml); sIdx.set(xml, i) } return i }
  const plain = (t: string) => `<si><t xml:space="preserve">${esc(t)}</t></si>`
  const rich = (runs: Run[]) => `<si>${runs.filter(r => r.t).map(r => {
    const pr = r.color || r.bold || r.underline ? `<rPr>${r.bold ? '<b/>' : ''}${r.underline ? '<u/>' : ''}<sz val="11"/>${r.color ? `<color rgb="${rgb(r.color)}"/>` : ''}<rFont val="${FONT}"/></rPr>` : ''
    return `<r>${pr}<t xml:space="preserve">${esc(r.t)}</t></r>`
  }).join('')}</si>`

  const mid = new Set(sheet.center || [])
  const cellXml = (c: Cell, ref: string, header = false, ci = 0) => {
    if (c === null || c === undefined || c === '') return ''
    if (header) return `<c r="${ref}" t="s" s="1"><v>${addStr(plain(String(c)))}</v></c>`
    const base = mid.has(ci) ? 3 : 2
    if (typeof c === 'number') return `<c r="${ref}" s="${base}"><v>${c}</v></c>`
    if (typeof c === 'string') return `<c r="${ref}" t="s" s="${base}"><v>${addStr(plain(c))}</v></c>`
    const s = c.fill ? 4 + fillIdx(c.fill) : base
    if (c.runs) return `<c r="${ref}" t="s" s="${s}"><v>${addStr(rich(c.runs))}</v></c>`
    if (typeof c.v === 'number') return `<c r="${ref}" s="${s}"><v>${c.v}</v></c>`
    return `<c r="${ref}" t="s" s="${s}"><v>${addStr(plain(String(c.v ?? '')))}</v></c>`
  }
  const n = sheet.header.length, last = col(n - 1) + (sheet.rows.length + 1)
  const rowsXml = [`<row r="1">${sheet.header.map((h, i) => cellXml(h, col(i) + 1, true)).join('')}</row>`,
    ...sheet.rows.map((r, ri) => `<row r="${ri + 2}">${r.map((c, i) => cellXml(c, col(i) + (ri + 2), false, i)).join('')}</row>`)].join('')
  const cols = sheet.widths ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16.5"/>${cols}<sheetData>${rowsXml}</sheetData>${sheet.rows.length ? `<autoFilter ref="A1:${last}"/>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`
  const xf = (fill: number, extra = '') => `<xf numFmtId="0" fontId="${extra === 'h' ? 1 : 0}" fillId="${fill}" borderId="${extra === 'h' ? 1 : 0}" xfId="0"${fill ? ' applyFill="1"' : ''} applyAlignment="1">${extra === 'h' ? '<alignment horizontal="center" vertical="center"/>' : extra === 'c' ? '<alignment horizontal="center" vertical="top"/>' : '<alignment vertical="top" wrapText="1"/>'}</xf>`
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="${FONT}"/><family val="2"/></font><font><b/><sz val="11"/><name val="${FONT}"/><family val="2"/></font></fonts><fills count="${3 + fills.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1EF"/><bgColor indexed="64"/></patternFill></fill>${fills.map(f => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(f)}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF9AA09C"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${4 + fills.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(2, 'h')}${xf(0)}${xf(0, 'c')}${fills.map((_, i) => xf(3 + i)).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  const sstXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.join('')}</sst>`
  const files: [string, string][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheet.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets>${sheet.rows.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${esc(sheet.name.replace(/[\\/?*[\]:']/g, ' ').slice(0, 31))}'!$A$1:$${col(n - 1)}$${sheet.rows.length + 1}</definedName></definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheetXml],
    ['xl/styles.xml', stylesXml],
    ['xl/sharedStrings.xml', sstXml],
  ]
  return zip(files.map(([name, s]) => [name, new TextEncoder().encode(s)]))
}

// ---------- 압축하지 않은 zip ----------
let crcT: Uint32Array | null = null
function crc32(d: Uint8Array) {
  if (!crcT) { crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0 } }
  let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = crcT[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function zip(files: [string, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = []; let off = 0
  const head = (len: number) => { const b = new Uint8Array(len); return { b, v: new DataView(b.buffer) } }
  for (const [name, data] of files) {
    const nm = new TextEncoder().encode(name), crc = crc32(data)
    const l = head(30); l.v.setUint32(0, 0x04034b50, true); l.v.setUint16(4, 20, true); l.v.setUint16(6, 0x0800, true); l.v.setUint16(8, 0, true)
    l.v.setUint16(10, 0, true); l.v.setUint16(12, 0x21, true); l.v.setUint32(14, crc, true); l.v.setUint32(18, data.length, true); l.v.setUint32(22, data.length, true); l.v.setUint16(26, nm.length, true); l.v.setUint16(28, 0, true)
    parts.push(l.b, nm, data)
    const c = head(46); c.v.setUint32(0, 0x02014b50, true); c.v.setUint16(4, 20, true); c.v.setUint16(6, 20, true); c.v.setUint16(8, 0x0800, true); c.v.setUint16(10, 0, true)
    c.v.setUint16(12, 0, true); c.v.setUint16(14, 0x21, true); c.v.setUint32(16, crc, true); c.v.setUint32(20, data.length, true); c.v.setUint32(24, data.length, true); c.v.setUint16(28, nm.length, true)
    c.v.setUint32(42, off, true)
    central.push(c.b, nm)
    off += 30 + nm.length + data.length
  }
  const cdSize = central.reduce((k, b) => k + b.length, 0)
  const e = head(22); e.v.setUint32(0, 0x06054b50, true); e.v.setUint16(8, files.length, true); e.v.setUint16(10, files.length, true); e.v.setUint32(12, cdSize, true); e.v.setUint32(16, off, true)
  const all = [...parts, ...central, e.b], out = new Uint8Array(all.reduce((k, b) => k + b.length, 0)); let p = 0
  for (const b of all) { out.set(b, p); p += b.length }
  return out
}
