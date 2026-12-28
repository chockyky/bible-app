import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// 앱 버전: 만든 날짜·시각(한국 시간) + 코드 번호
const kst = new Date(Date.now() + 9 * 3600e3).toISOString()
let rev = ''; try { rev = execSync('git rev-parse --short HEAD').toString().trim() } catch { /* */ }
const APP_VERSION = `${kst.slice(0, 10).replace(/-/g, '.')} ${kst.slice(11, 16)}${rev ? ' · ' + rev : ''}`

// 글씨 크기 단계(--tz)에 맞춰 커지게, 모든 px 글씨에 늘어날 만큼을 더해요: 15px → calc(15px + var(--tz) * 2.1px)
// 작은 글씨일수록 (비율로) 더 많이 커지고, 큰 제목은 조금만 커져요. TV 모드와 본문(--fs)은 따로 정해요
const grow = (x: number) => +(x <= 14 ? 2 : x <= 20 ? x * .14 : 2.8).toFixed(2)
const bigText = {
  postcssPlugin: 'big-text',
  Declaration(d: any) {
    if (!/^font(-size)?$/.test(d.prop) || !/\dpx/.test(d.value) || /--tz|--fs/.test(d.value) || /tvmode/.test(d.parent?.selector ?? '')) return
    const one = (px: string) => `calc(${px}px + var(--tz) * ${grow(+px)}px)`
    d.value = /^clamp/.test(d.value) ? `calc(${d.value} + var(--tz) * 2.8px)` : d.value.replace(/([\d.]+)px/g, (_: string, n: string) => one(n))
  },
}

export default defineConfig({
  css: { postcss: { plugins: [bigText] } },
  // 옛 아이폰(사파리 14)에서도 열리게: 그 브라우저가 못 읽는 문법은 빌드할 때 바꾸거나 알려 줘요
  build: { target: ['es2020', 'safari14', 'chrome87', 'firefox78'] },
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'apple-touch-icon.png'],
      manifest: {
        name: '학장교회성경읽기', short_name: '학장교회성경읽기', lang: 'ko',
        description: '학장교회가 함께 개역한글 성경을 읽고, 듣고, 필사해요',
        theme_color: '#fbfbfa', background_color: '#fbfbfa', display: 'standalone', start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        importScripts: ['bg-audio.js'],   // 앱 밖에서 받은 음성 저장 (public/bg-audio.js)
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          { urlPattern: /\/(bible|timings)\/\d+\.json$/, handler: 'CacheFirst', options: { cacheName: 'bible-text', expiration: { maxEntries: 200 } } },
          { urlPattern: /\/(names|names-desc|terms)\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'dict' } },
          { urlPattern: /\/lex\/.+\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'lex', expiration: { maxEntries: 160 } } },
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'fonts' } },
          { urlPattern: /^https:\/\/(hangeul\.pstatic\.net\/hangeul_static|cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard)/, handler: 'CacheFirst', options: { cacheName: 'fonts2', expiration: { maxEntries: 120 }, cacheableResponse: { statuses: [0, 200] } } },
        ],
      },
    }),
  ],
})
