// Line icons (24px grid, 1.8 stroke) used in the menus.
const S = (p: { d: React.ReactNode; size?: number }) => (
  <svg viewBox="0 0 24 24" width={p.size || 22} height={p.size || 22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p.d}</svg>)
export const IcBook = (p: { size?: number }) => <S size={p.size} d={<><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z" /><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5.7 1.5 1.5z" /></>} />
export const IcHistory = (p: { size?: number }) => <S size={p.size} d={<><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" /><path d="M3 4v4h4" /><path d="M12 8v4.5l3 2" /></>} />
export const IcMarker = (p: { size?: number }) => <S size={p.size} d={<><path d="M14.5 4.5l5 5-8 8H6.5v-5z" /><path d="M12.5 6.5l5 5" /><path d="M4 20h7" /></>} />
export const IcUsers = (p: { size?: number }) => <S size={p.size} d={<><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" /><circle cx="16.5" cy="9.5" r="2.6" /><path d="M15.5 14.4c2.6-.3 4.5 1.3 5 4.1" /></>} />
export const IcUser = (p: { size?: number }) => <S size={p.size} d={<><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6" /></>} />
export const IcLeft = (p: { size?: number }) => <S size={p.size || 18} d={<path d="M14.5 6l-6 6 6 6" />} />
export const IcRight = (p: { size?: number }) => <S size={p.size || 18} d={<path d="M9.5 6l6 6-6 6" />} />
export const IcDown = (p: { size?: number }) => <S size={p.size || 16} d={<path d="M6 9.5l6 6 6-6" />} />
export const IcSearch = (p: { size?: number }) => <S size={p.size} d={<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>} />
export const IcMemory = (p: { size?: number }) => <S size={p.size} d={<><path d="M6.5 4h11a1 1 0 0 1 1 1v15.5L12 16l-6.5 4.5V5a1 1 0 0 1 1-1z" /><path d="M9 9.8l2.2 2.2L15.2 8" /></>} />
export const IcCal = (p: { size?: number }) => <S size={p.size} d={<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /><path d="M8.5 14.5l2 2 4-4" /></>} />
