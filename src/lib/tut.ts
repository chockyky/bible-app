// Tiny event bus for the tutorial: parts of the app announce what the user just did.
export type TutEvent = 'hl:paint' | 'menu:open' | 'dict:open' | 'hl:color' | 'hl:memo' | 'hl:delete' | 'font:change' | 'mode:listen' | 'mode:pilsa' | 'mode:recite' | 'read:check' | 'page:group'
export const tut = (e: TutEvent) => dispatchEvent(new CustomEvent('md-tut', { detail: e }))
