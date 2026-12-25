import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const base = mode === 'pages' ? '/WhyNote/' : '/'
  return {
    base,
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**', '**/supabase/**'] },
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        manifest: {
          name: 'WhyBook',
          short_name: 'WhyBook',
          start_url: base,
          scope: base,
          id: base,
          display: 'standalone',
          theme_color: '#4F6EF7',
          background_color: '#F6F8FC',
          icons: [
            ...[192, 512].map((n) => ({
              src: base + 'icon-' + n + '.png?wb=w',
              sizes: n + 'x' + n,
              type: 'image/png',
            })),
            { src: base + 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          navigateFallback: base + 'index.html',
          skipWaiting: true,
          clientsClaim: true,
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^wb$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,woff,ttf,webmanifest}'],
          navigateFallbackDenylist: [/\/(downloads|api)\//, /\.zip$/],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    build: {
      outDir: mode === 'pages' ? 'dist-pages' : 'dist',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/katex/')) return 'math'
            if (id.includes('/@supabase/')) return 'supabase'
            if (id.includes('/react-dom/')) return 'react'
          },
        },
      },
    },
  }
})
