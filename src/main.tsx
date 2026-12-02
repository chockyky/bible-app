import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadItems } from './lib/items'
import { applyTheme } from './lib/model'
import { initSync } from './lib/sync'

// remember the install prompt (Android Chrome) until the install screen asks for it
addEventListener('beforeinstallprompt', e => { e.preventDefault(); (window as any).__bip = e })

loadItems().then(() => {
  applyTheme()
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  initSync()
})
