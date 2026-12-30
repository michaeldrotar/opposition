import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import { Bot, LEVELS } from '../src/core/bots'
import { HOLIDAYS, type Cosmetic } from '../src/core/holidays'
import { seedOf, toMoves, VERSION, type Pair, type Solo } from '../src/core/referee'
import { Match, ONLINE, type Input } from '../src/core/sim'
import { Keeper } from '../src/play/keeper'
import { database } from './convex'

const HALLOWEEN = Date.UTC(2027, 9, 31, 12)
const eclipse = HOLIDAYS.find(({ id }) => id === 'halloween')!.custom
let db: ReturnType<typeof database>
beforeEach(() => {
  vi.useFakeTimers({ now: HALLOWEEN, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  db = database()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** A grandmaster in the player's place, or somebody who never moves, against an AI. */
function solo(level: number, { custom = '', good = true, began = Date.now() } = {}): Solo {
  const seed = seedOf(began)
  const match = new Match(seed, { custom })
  const [me, foe] = [new Bot(LEVELS[6], 0, 1), new Bot(LEVELS[level], 1, seed)]
  const inputs: Input[] = []
  while (match.winner === null) {
    const theirs = foe.think(match)
    inputs.push(good ? me.think(match) : { to: 0, boost: false })
    match.step(inputs.at(-1)!, theirs)
  }
  return { version: VERSION, custom, level, began, moves: toMoves(inputs) }
}
function pair(custom: string): Pair {
  const match = new Match(7, { ...ONLINE, custom })
  const bots = [new Bot(LEVELS[3], 0, 1), new Bot(LEVELS[2], 1, 2)]
  const inputs: Input[][] = [[], []]
  while (match.winner === null) {
    const both = bots.map((bot) => bot.think(match))
    both.forEach((input, i) => inputs[i].push(input))
    match.step(both[0], both[1])
  }
  return { version: VERSION, custom, seed: 7, moves: toMoves(inputs[0]), theirs: toMoves(inputs[1]) }
}

/** What one browser keeps. */
function box(): Storage {
  const all = new Map<string, string>()
  return { get length() { return all.size }, key: (i) => [...all.keys()][i] ?? null, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => void all.set(k, v), removeItem: (k) => void all.delete(k), clear: () => all.clear() }
}
/** A page of the game in a browser, whose connection can be cut. */
function open(browser = box()) {
  const net = { up: true, calls: 0 }
  let user = ''
  const reach = <T>(ask: () => Promise<T>) => { net.calls++; return net.up ? ask() : Promise.reject(new Error('Offline')) }
  const keeper = new Keeper(browser, {
    sync: (what) => reach(() => db.withIdentity({ subject: user }).mutation(api.saves.sync, structuredClone(what))),
    vouch: (match) => reach(() => db.mutation(api.saves.vouch, { match })),
  })
  return {
    browser, net, keeper, saved: keeper.saved,
    async signIn(who: string) {
      user = who
      keeper.as(who)
      keeper.ready(true)
      await keeper.sync()
      await settled(keeper)
    },
    signOut() { keeper.as(null); keeper.ready(false) },
    /** Play a match against an AI to its end. */
    async play(level: number, good = true) {
      vi.advanceTimersByTime(300_000)
      const match = solo(level, { good })
      keeper.finished(match, { won: good })
      await settled(keeper)
    },
    async celebrate(match: Solo | Pair = solo(0, { custom: eclipse })) {
      keeper.finished(match, { reward: 'corona' })
      await settled(keeper)
    },
    async sync() { await settled(keeper); await keeper.sync(); await settled(keeper) },
  }
}
/** Wait until it has nothing left to send or can't. */
const settled = (keeper: Keeper) => vi.waitFor(() => { if ((keeper as unknown as { busy: boolean }).busy) throw new Error('Busy') }, { timeout: 5000, interval: 5 })
const wins = (level: number, n = 1) => LEVELS.map((_, i) => (i === level ? n : 0))
const stored = () => db.run((ctx) => ctx.db.query('saves').collect())

describe('the database', () => {
  const sync = (user: string, match: Solo | Pair, as = user) => db.withIdentity({ subject: as }).mutation(api.saves.sync, { user, match })

  it('counts a match against an AI once, for whoever won it', async () => {
    const won = solo(1)
    expect(await sync('ada', won)).toMatchObject({ match: 'counted', saved: { won: wins(1), lost: wins(-1) } })
    expect(await sync('ada', won)).toMatchObject({ saved: { won: wins(1) } })
    // Nor does another one that says it began at the same moment.
    expect(await sync('ada', solo(4, { good: false }))).toMatchObject({ saved: { won: wins(1), lost: wins(-1) } })
    expect(await sync('ada', solo(4, { good: false, began: HALLOWEEN + 1 }))).toMatchObject({ match: 'counted', saved: { won: wins(1), lost: wins(4) } })
  })
  it.each([
    ['won against a weaker AI than it says', (m: Solo) => ({ ...m, level: 6 })],
    ['with another beginning', (m: Solo) => ({ ...m, began: m.began - 1 })],
    ['that stops before the end', (m: Solo) => ({ ...m, moves: m.moves.slice(0, -1) })],
    ['that goes on after the end', (m: Solo) => ({ ...m, moves: `${m.moves}${m.moves[0]}` })],
    ['with moves that no paddle can make', (m: Solo) => ({ ...m, moves: `a${'\uffff'.repeat(m.moves.length - 1)}` })],
    ['by other rules', (m: Solo) => ({ ...m, custom: 'points:3' })],
    ['of another version', (m: Solo) => ({ ...m, version: '0.0' })],
    ['that is too long to check', (m: Solo) => ({ ...m, moves: m.moves[0].repeat(40_000) })],
    ['from the future', () => solo(0, { began: HALLOWEEN + 3 * 86_400_000 })],
  ])('refuses a match %s', async (_, forge) => {
    expect(await sync('ada', forge(solo(0)))).toMatchObject({ match: 'refused', saved: { won: wins(-1), lost: wins(-1) } })
  })
  it('still refuses to count a match twice after a hundred others', async () => {
    const matches = Array.from({ length: 101 }, (_, i) => solo(6, { good: false, began: HALLOWEEN + i }))
    for (const match of matches) await sync('ada', match)
    expect(await sync('ada', matches[0])).toMatchObject({ match: 'refused', saved: { lost: wins(6, 101) } })
  })
  it('does nothing for somebody else, or for nobody', async () => {
    expect(await sync('ada', solo(0), 'bo')).toBeNull()
    expect(await db.mutation(api.saves.sync, { user: 'ada' })).toBeNull()
    expect(await stored()).toEqual([])
  })

  const reward = async (match: Solo | Pair) => { const { match: verdict, saved } = (await sync('ada', match))!; return [verdict, saved.cosmetics] }
  it('gives a reward for a finished match of its holiday, against anybody and win or lose', async () => {
    expect(await reward(solo(0, { custom: eclipse, good: false }))).toEqual(['counted', { corona: true }])
    expect(await db.withIdentity({ subject: 'bo' }).mutation(api.saves.sync, { user: 'bo', match: pair(eclipse) })).toMatchObject({ saved: { cosmetics: { corona: true }, won: wins(-1) } })
    const short = pair(eclipse)
    expect(await sync('cy', { ...short, moves: short.moves.slice(1), theirs: short.theirs.slice(1) })).toMatchObject({ match: 'refused', saved: { cosmetics: {} } })
  })
  it('gives one for a holiday whose day moves', async () => {
    const eggs = HOLIDAYS.find(({ id }) => id === 'easter')!.custom
    for (const [user, day] of [['ada', Date.UTC(2027, 2, 21)], ['bo', Date.UTC(2028, 3, 17)]] as const) {
      vi.setSystemTime(day)
      expect(await sync(user, solo(0, { custom: eggs }))).toMatchObject({ match: 'counted', saved: { cosmetics: { starling: true } } })
    }
  })
  it('gives no reward that wasn’t earned', async () => {
    const answer = await db.withIdentity({ subject: 'ada' }).mutation(api.saves.sync, { user: 'ada', changes: { cosmetics: { corona: true } }, guest: { id: '1', changes: { cosmetics: { aurora: true } }, won: [], lost: [], codes: ['made up'] } })
    expect(answer!.saved.cosmetics).toEqual({})
  })
  /** The studio's site says that an admin has changed something about the holidays. */
  const changed = (changes: object) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(changes)))
  const later = async () => { vi.advanceTimersByTime(1); await db.finishInProgressScheduledFunctions(); vi.advanceTimersByTime(60_000) }
  it('gives one until a week after the holiday, for matches that couldn’t be sent, and then no more', async () => {
    changed({})
    vi.setSystemTime(Date.UTC(2027, 10, 7))
    expect(await reward(solo(0, { custom: eclipse }))).toEqual(['counted', { corona: true }])
    vi.setSystemTime(Date.UTC(2027, 10, 12))
    const match = solo(0, { custom: HOLIDAYS.find(({ id }) => id === 'christmas')!.custom })
    expect((await reward(match))[0]).toBe('later')
    await later()
    expect(await reward(match)).toEqual(['refused', { corona: true }])
  })
  it('hears from the studio when an admin lets a holiday begin early', async () => {
    changed({ christmas: { before: 50 } })
    vi.setSystemTime(Date.UTC(2027, 10, 12))
    const match = solo(0, { custom: HOLIDAYS.find(({ id }) => id === 'christmas')!.custom })
    expect((await reward(match))[0]).toBe('later')
    await later()
    expect(await reward(match)).toEqual(['counted', { aurora: true }])
  })
  it('on somebody’s own computer has every holiday every day', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'http://127.0.0.1:3413')
    vi.setSystemTime(Date.UTC(2027, 5, 1))
    expect(await reward(solo(0, { custom: eclipse }))).toEqual(['counted', { corona: true }])
  })
})

describe('somebody without an account', () => {
  it('keeps everything in the browser and asks for nothing', async () => {
    const guest = open()
    await guest.play(2)
    guest.saved.sound = false
    guest.keeper.save()
    vi.advanceTimersByTime(60_000)
    expect(guest.net.calls).toBe(0)
    expect(open(guest.browser).saved).toMatchObject({ sound: false, won: wins(2) })
  })
  it('takes everything along to a new account', async () => {
    const guest = open()
    await guest.play(2)
    await guest.celebrate()
    Object.assign(guest.saved, { name: 'Red Otter', sound: false, level: 2, taught: ['move'], favorites: ['ball:60'], recent: ['ball:80'], cosmetics: { corona: false } })
    guest.keeper.save()
    const all = structuredClone(guest.saved)
    await guest.signIn('ada')
    const other = open()
    await other.signIn('ada')
    for (const page of [guest, other]) expect(page.saved).toEqual(all)
  })
  it('adds to an account that has its own settings', async () => {
    const [first, second] = [open(), open()]
    Object.assign(first.saved, { name: 'Red Otter', sound: false, favorites: ['ball:60'] })
    await first.play(2)
    await first.signIn('ada')
    Object.assign(second.saved, { name: 'Blue Panda', favorites: ['ball:80'], taught: ['spin'] })
    await second.play(2)
    await second.signIn('ada')
    expect(second.saved).toMatchObject({ name: 'Red Otter', sound: false, taught: ['spin'], won: wins(2, 2) })
    expect([...second.saved.favorites].sort()).toEqual(['ball:60', 'ball:80'])
  })
  it('has a reward checked while its holiday is on, and can sign in long after', async () => {
    const guest = open()
    await guest.celebrate()
    vi.setSystemTime(Date.UTC(2028, 2, 1))
    await guest.signIn('ada')
    expect(guest.saved.cosmetics).toEqual({ corona: true })
    expect(await db.run((ctx) => ctx.db.query('vouchers').collect())).toEqual([])
  })
  it('can’t bring a reward from an edited browser', async () => {
    const { browser } = open()
    browser.setItem('opposition', JSON.stringify({ name: 'Red Otter', cosmetics: { aurora: true } }))
    const guest = open(browser)
    expect(guest.saved.cosmetics).toEqual({ aurora: true })
    await guest.signIn('ada')
    expect(guest.saved.cosmetics).toEqual({})
  })
})

describe('somebody with an account', () => {
  it('has the same on two devices, whichever changes what', async () => {
    const [phone, desk] = [open(), open()]
    await phone.signIn('ada')
    await desk.signIn('ada')
    phone.saved.name = 'Red Otter'
    phone.saved.favorites = ['ball:60']
    phone.keeper.save()
    desk.saved.rumble = false
    desk.saved.favorites = ['ball:80']
    desk.keeper.save()
    await phone.sync()
    await desk.sync()
    await phone.play(3)
    await desk.sync()
    expect(desk.saved).toEqual(phone.saved)
    expect(desk.saved).toMatchObject({ name: 'Red Otter', rumble: false, won: wins(3) })
    expect([...desk.saved.favorites].sort()).toEqual(['ball:60', 'ball:80'])
  })
  it('sends settings together after a pause, and a match once', async () => {
    const page = open()
    await page.signIn('ada')
    const { calls } = page.net
    for (const sound of [false, true, false]) { page.saved.sound = sound; page.keeper.save(); vi.advanceTimersByTime(3000) }
    vi.advanceTimersByTime(10_000)
    await settled(page.keeper)
    expect(page.net.calls - calls).toBe(1)
    await page.play(0)
    expect(page.net.calls - calls).toBe(2)
  })
  it('plays on without a connection, and catches up on another day', async () => {
    const page = open()
    await page.signIn('ada')
    page.net.up = false
    await page.play(0)
    await page.play(1, false)
    page.saved.name = 'Red Otter'
    page.keeper.save()
    expect(page.saved).toMatchObject({ won: wins(0), lost: wins(1) })
    const back = open(page.browser)
    expect(back.saved).toEqual(page.saved)
    await back.signIn('ada')
    expect((await stored())[0].saved).toMatchObject({ name: 'Red Otter', won: wins(0), lost: wins(1) })
    expect(back.saved).toMatchObject({ name: 'Red Otter', won: wins(0), lost: wins(1) })
  })
  it('gets rid of results and rewards that were written into the browser', async () => {
    const page = open()
    await page.signIn('ada')
    page.saved.won[6] = 99
    page.saved.cosmetics = { meteor: true } satisfies Partial<Record<Cosmetic, boolean>>
    page.keeper.save()
    await page.sync()
    expect(page.saved).toMatchObject({ won: wins(-1), cosmetics: {} })
  })
  it('leaves nothing in the browser after signing out', async () => {
    const page = open()
    await page.signIn('ada')
    Object.assign(page.saved, { name: 'Red Otter', favorites: ['ball:60'] })
    page.keeper.save()
    await page.play(0)
    page.signOut()
    expect(page.saved).toMatchObject({ favorites: [], won: wins(-1) })
    expect(Array.from({ length: page.browser.length }, (_, i) => page.browser.getItem(page.browser.key(i)!)).join()).not.toMatch(/ada|ball:60/)
    await page.signIn('ada')
    expect(page.saved).toMatchObject({ name: 'Red Otter', favorites: ['ball:60'], won: wins(0) })
  })
  it('loses nothing if the connection fails before signing out, and never mixes with whoever comes next', async () => {
    const page = open()
    await page.signIn('ada')
    page.net.up = false
    await page.play(0)
    Object.assign(page.saved, { name: 'Red Otter', favorites: ['ball:60'] })
    page.keeper.save()
    page.signOut()
    expect(page.saved).toMatchObject({ favorites: [], won: wins(-1) })
    page.net.up = true
    await page.signIn('bo')
    page.saved.name = 'Blue Panda'
    page.keeper.save()
    await page.sync()
    expect(page.saved).toMatchObject({ favorites: [], won: wins(-1) })
    // Without signing out in between.
    await page.signIn('ada')
    expect(page.saved).toMatchObject({ name: 'Red Otter', favorites: ['ball:60'], won: wins(0) })
    const saves = Object.fromEntries((await stored()).map(({ user, saved }) => [user, saved]))
    expect(saves.bo).toMatchObject({ name: 'Blue Panda', favorites: [], won: wins(-1) })
    expect(saves.ada).toMatchObject({ name: 'Red Otter', favorites: ['ball:60'], won: wins(0) })
  })
  it('keeps what they change while an answer is on its way', async () => {
    const page = open()
    await page.signIn('ada')
    page.saved.sound = false
    const sent = page.keeper.sync()
    page.saved.rumble = false
    page.keeper.save()
    await sent
    expect(page.saved).toMatchObject({ sound: false, rumble: false })
    await page.sync()
    expect((await stored())[0].saved).toMatchObject({ sound: false, rumble: false })
  })
  it('signs out on every open page', async () => {
    const page = open()
    await page.signIn('ada')
    Object.assign(page.saved, { favorites: ['ball:60'] })
    page.keeper.save()
    await page.sync()
    const second = open(page.browser)
    expect(second.saved.favorites).toEqual(['ball:60'])
    page.signOut()
    second.keeper.changed('opposition-player')
    expect(second.saved.favorites).toEqual([])
  })
})
