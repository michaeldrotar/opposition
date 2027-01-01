/**
 * The states to measure the game in. Each scene opens on a loaded `path`, gets a Playwright page and returns when the
 * state is ready. The dice and the day are the same every time, so that what is drawn can be compared between versions.
 * The site doesn't use this file.
 */

/** A day without a holiday. `?on` and `?dev` work on local copies only. */
const DAY = 'dev&on=2027-06-16'

/** Load the page with dice that always fall the same way. */
async function load(page, path) {
  await page.addInitScript(() => {
    let dice = 2027
    Math.random = () => {
      dice = (dice + 0x6d2b79f5) | 0
      let t = Math.imul(dice ^ (dice >>> 15), 1 | dice)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    // A match is dealt from one number. Longer ones are keys, which have to differ.
    const values = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = (all) => (all.length === 1 ? all.fill(2027) : values(all))
  })
  await page.goto(new URL(path, page.url()).href, { waitUntil: 'load' })
}

/** The main menu, with its music, which starts with the first click. */
async function menu(page) {
  await load(page, `/play?${DAY}`)
  await page.getByRole('heading', { name: /^(Opposition|Parallax Duel)$/ }).click()
}

/**
 * Play until the page closes: go where the ball will land, sway to put spin on it, and boost now and then.
 * `?dev` shows a script the match. Without it the hand just sways.
 */
const play = (page) => page.evaluate(() => {
  const view = document.querySelector('canvas')
  let beats = 0
  setInterval(() => {
    const { match, court, gfx } = window.op ?? {}
    const sway = Math.sin(beats++ / 11)
    let [x, y] = [innerWidth / 2, innerHeight * (0.5 + 0.2 * sway)]
    if (match) {
      const ball = match.balls.filter((b) => b.dir < 0).sort((a, b) => a.x - b.x)[0]
      const to = ball ? match.trace(ball).y + 0.05 * sway : 0
      ;({ x, y } = gfx.toScreen(court.tall ? to : 0, court.tall ? 0 : to))
    }
    const at = { clientX: x, clientY: y, movementY: 1, pointerType: 'mouse', bubbles: true, cancelable: true }
    view.dispatchEvent(new PointerEvent('pointermove', at))
    if (beats % 400 === 0) view.dispatchEvent(new PointerEvent('pointerdown', at))
  }, 16)
})

/** A match by the standard rules against the best AI. */
async function match(page) {
  await menu(page)
  await page.getByRole('button', { name: /^Versus/ }).click()
  // Without online play, the AIs are next.
  await page.getByRole('button', { name: /^Against AI|Grandmaster/ }).first().waitFor()
  const against = page.getByRole('button', { name: /^Against AI/ })
  if (await against.count()) await against.click()
  await page.getByRole('button', { name: /Grandmaster/ }).click()
  await play(page)
  await page.waitForTimeout(8000)
}

/** Everything that moves or shines on the court at once. */
const BUSY = `/play?${DAY}&custom=${encodeURIComponent('points:15, stars:twin, light:ball, zones:slow, twister:on, meteors:on, shields:on')}`

export default {
  Homepage: {
    path: `/?${DAY}`,
    enter: async (page) => {
      await load(page, `/?${DAY}`)
      await page.waitForTimeout(4000)
    },
  },
  'Main menu': {
    path: `/play?${DAY}`,
    enter: async (page) => {
      await menu(page)
      await page.waitForTimeout(4000)
    },
  },
  Match: { path: `/play?${DAY}`, enter: match },
  /** Where `?dev` shows a script nothing, two AIs play by the same rules beside the form. Opening a lobby would bring in real players. */
  'Busiest match': {
    path: BUSY,
    enter: async (page) => {
      await load(page, BUSY)
      await page.getByRole('heading', { name: 'Create a game' }).click()
      const local = await page.waitForFunction(() => window.op, null, { timeout: 5000 }).then(() => true, () => false)
      if (local) {
        await page.evaluate(() => window.op.begin(6))
        await play(page)
      }
      await page.waitForTimeout(10_000)
    },
  },
  Paused: {
    path: `/play?${DAY}`,
    enter: async (page) => {
      await match(page)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Resume' }).first().waitFor()
      await page.waitForTimeout(3000)
    },
  },
}
