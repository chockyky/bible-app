// Local-first store. Everything the user creates is an "item" (highlight, 필사 verse, record, settings),
// kept in memory, written through to IndexedDB, and marked dirty until the sync layer pushes it.
export type Kind = 'hl' | 'ps' | 'log' | 'set'
export type Item<T = any> = { id: string; kind: Kind; key: string; data: T; updated: number; deleted?: boolean; dirty?: boolean }

const DB = 'malsseum', STORE = 'items'
const mem = new Map<string, Item>()
let version = 0
const listeners = new Set<() => void>()
let dbp: Promise<IDBDatabase | null> | null = null

function db(): Promise<IDBDatabase | null> {
  if (!dbp) dbp = new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
      r.onsuccess = () => res(r.result)
      r.onerror = () => res(null)
    } catch { res(null) }
  })
  return dbp
}
async function write(items: Item[]) {
  const d = await db(); if (!d) return
  try { const tx = d.transaction(STORE, 'readwrite'); const s = tx.objectStore(STORE); items.forEach(i => s.put(i)) } catch { /* storage unavailable */ }
}
export async function loadItems() {
  const d = await db(); if (!d) return
  await new Promise<void>(res => {
    try {
      const r = d.transaction(STORE).objectStore(STORE).getAll()
      r.onsuccess = () => { (r.result as Item[]).forEach(i => mem.set(i.id, i)); res() }
      r.onerror = () => res()
    } catch { res() }
  })
  bump()
}
function bump() { version++; listeners.forEach(l => l()) }
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const getVersion = () => version

const idOf = (kind: Kind, key: string) => kind + '|' + key
export function get<T = any>(kind: Kind, key: string): T | undefined {
  const i = mem.get(idOf(kind, key)); return i && !i.deleted ? i.data as T : undefined
}
export function all<T = any>(kind: Kind): Item<T>[] {
  const out: Item<T>[] = []; mem.forEach(i => { if (i.kind === kind && !i.deleted) out.push(i as Item<T>) }); return out
}
export function put<T>(kind: Kind, key: string, data: T) {
  const i: Item<T> = { id: idOf(kind, key), kind, key, data, updated: Date.now(), dirty: true }
  mem.set(i.id, i); write([i]); bump(); onDirty()
}
export function remove(kind: Kind, key: string) {
  const old = mem.get(idOf(kind, key)); if (!old) return
  const i: Item = { ...old, deleted: true, updated: Date.now(), dirty: true }
  mem.set(i.id, i); write([i]); bump(); onDirty()
}
/** 한꺼번에 지우기 (기록 초기화) */
export function removeMany(list: [Kind, string][]) {
  const out: Item[] = []
  list.forEach(([kind, key]) => { const old = mem.get(idOf(kind, key)); if (!old || old.deleted) return; const i: Item = { ...old, deleted: true, updated: Date.now(), dirty: true }; mem.set(i.id, i); out.push(i) })
  if (!out.length) return
  write(out); bump(); onDirty()
}
export function dirtyItems() { return [...mem.values()].filter(i => i.dirty) }
export function markClean(ids: string[], at: Map<string, number>) {
  const changed: Item[] = []
  ids.forEach(id => { const i = mem.get(id); if (i && i.updated === at.get(id)) { i.dirty = false; changed.push(i) } })
  write(changed)
}
/** Apply rows from the server; the newer edit wins. */
export function applyRemote(rows: Item[]) {
  const changed: Item[] = []
  for (const r of rows) {
    const cur = mem.get(r.id)
    if (!cur || r.updated > cur.updated || (r.updated === cur.updated && !cur.dirty)) { const i = { ...r, dirty: false }; mem.set(r.id, i); changed.push(i) }
  }
  if (changed.length) { write(changed); bump() }
}
export function clearAll() { mem.clear(); db().then(d => { try { d?.transaction(STORE, 'readwrite').objectStore(STORE).clear() } catch { /* */ } }); bump() }

let dirtyHook: () => void = () => {}
export const setDirtyHook = (f: () => void) => { dirtyHook = f }
const onDirty = () => dirtyHook()
