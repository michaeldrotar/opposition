import { studio } from 'stay-put-games/local'
import { offline } from 'stubworks/offline'
import { defineConfig, type Plugin } from 'vite'
import { fill } from './src/site/fill'

/** Serve /play, /leaderboard, /privacy, /moved, /admin and what is under it without a trailing slash, as the website does. */
const cleanUrls: Plugin = {
  name: 'clean-urls',
  configureServer: (s) => void s.middlewares.use(rewrite),
  configurePreviewServer: (s) => void s.middlewares.use(rewrite),
}
function rewrite(req: { url?: string }, _res: unknown, next: () => void) {
  if (req.url) req.url = req.url.replace(/^\/(play|leaderboard|privacy|moved|admin(?:\/(?:weeks|holidays))?)(?=$|\?)/, '/$1/')
  next()
}

export default defineConfig({
  plugins: [studio(), cleanUrls, { name: 'fill', transformIndexHtml: fill }, offline({ pages: { '/play': 'play/index.html' } })],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: ['index.html', 'play/index.html', 'leaderboard/index.html', 'privacy/index.html', 'admin/index.html', 'admin/weeks/index.html', 'admin/holidays/index.html', 'moved/index.html'],
      // Scripts that several pages use are in one file, since every file is a request. A style that one of them imports
      // would be on every page, so each page imports those itself.
      output: { strictExecutionOrder: true, codeSplitting: { groups: [{ name: 'shared', test: /\.([jt]s|json)$/, minShareCount: 2 }] } },
    },
  },
})
