import type { Event } from '../core/holidays'
import { calm, film, nearby } from './moving'
import { shift, sheet, type Box, type Scene, type View } from './scenes/pen'

/**
 * The first screen while a holiday is on, drawn behind its words: a court from edge to edge,
 * on which a rally goes on by the rules of the holiday, with its reward on. Each frame depends
 * only on the time, so that any of them can also stand still, as it does until it is told to `play`.
 */
export function draw(root: HTMLElement, canvas: HTMLCanvasElement, event: Event, scene: Scene) {
  const g = canvas.getContext('2d')!
  const back = sheet(0, 0)
  let view: View | undefined
  let near = true
  const { still, start = still, top = '4, 4, 14' } = scene
  let t = calm.matches ? still : start
  let waiting = start !== still
  function size() {
    const { width: w, height: h, left, top } = root.getBoundingClientRect()
    if (!w || !h) return
    const sharp = Math.min(w < 700 ? 2 : 1.5, devicePixelRatio || 1)
    Object.assign(back, { width: Math.round(w * sharp), height: Math.round(h * sharp) })
    const boxes: Record<string, Box> = {}
    const measure = (of: string) => {
      const at = root.querySelector(of)?.getBoundingClientRect()
      return at ? { x: at.left - left, y: at.top - top, w: at.width, h: at.height } : { x: 0, y: h, w, h: 0 }
    }
    view = { w, h, tall: w < 700 && h > w, box: (of) => (boxes[of] ??= measure(of)), event }
    const b = back.getContext('2d')!
    b.scale(sharp, sharp)
    scene.back(b, view)
    paint()
  }
  function paint() {
    if (!view || !near) return
    if (canvas.width !== back.width || canvas.height !== back.height) Object.assign(canvas, { width: back.width, height: back.height })
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.drawImage(back, 0, 0)
    g.setTransform(canvas.width / view.w, 0, 0, canvas.width / view.w, 0, 0)
    scene.front(g, view, t)
    // The line at the top stays easy to read.
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = shift(g, [0, 0], [0, 110], [[0, `rgba(${top}, 0.7)`], [0.6, `rgba(${top}, 0.62)`], [1, `rgba(${top}, 0)`]])
    g.fillRect(0, 0, view.w, 110)
  }
  const play = film((_, dt) => {
    // A beginning waits for whoever is still further down.
    if (waiting) { t = start; waiting = root.getBoundingClientRect().top < root.clientHeight / -4 }
    else t += Math.min(0.05, dt)
    paint()
  })
  const sizes = new ResizeObserver(size)
  sizes.observe(root)
  // This one gets the room that the words leave.
  const field = root.querySelector('.field')
  if (field) sizes.observe(field)
  // The still part stays, because it takes long to draw.
  const sight = nearby((is) => {
    near = is
    if (near) paint()
    else canvas.width = canvas.height = 0
  })
  size()
  void document.fonts.ready.then(() => { size(); sight.observe(root) })
  return { play, stop: () => { play(false); sizes.disconnect(); sight.disconnect() } }
}
