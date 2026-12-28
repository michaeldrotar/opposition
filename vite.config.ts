import { defineConfig, type Plugin, type ViteDevServer } from 'vite'

/** Serve /play and /privacy without a trailing slash, as the website does. */
const cleanUrls: Plugin = {
  name: 'clean-urls',
  configureServer: (s) => void s.middlewares.use(rewrite),
  configurePreviewServer: (s) => void s.middlewares.use(rewrite),
}
function rewrite(req: { url?: string }, _res: unknown, next: () => void) {
  if (req.url) req.url = req.url.replace(/^\/(play|privacy)(?=$|\?)/, '/$1/')
  next()
}

/** Run the list of open games in the dev server, where it is kept in memory. */
const games: Plugin = {
  name: 'games',
  configureServer(s: ViteDevServer) {
    s.middlewares.use('/api/games', async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const { POST } = await s.ssrLoadModule('/api/games.ts')
      const { host = 'localhost', origin } = req.headers
      const answer: Response = await POST(new Request(`http://${host}/api/games`, { method: 'POST', body: Buffer.concat(chunks), headers: { host, ...(origin && { origin }) } }))
      res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text())
    })
  },
}

export default defineConfig({
  plugins: [cleanUrls, games],
  build: {
    target: 'es2022',
    rollupOptions: { input: ['index.html', 'play/index.html', 'privacy/index.html'] },
  },
})
