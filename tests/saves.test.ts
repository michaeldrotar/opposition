import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from '../convex/_generated/api'
import { LEVELS } from '../src/core/bots'
import { blank, changesFrom, type Changes } from '../src/core/saved'
import { given, Keeper, type Sync } from '../src/play/keeper'
import { database } from './convex'

let db: ReturnType<typeof database>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  db = database()
})
afterEach(() => { vi.useRealTimers() })

/** What one browser keeps. While it is `full`, it takes nothing more. */
function box(had: Record<string, string> = {}): Storage & { full: boolean } {
  const all = new Map(Object.entries(had))
  return {
    full: false,
    get length() { return all.size },
    key: (i) => [...all.keys()][i] ?? null,
    getItem: (key) => all.get(key) ?? null,
    setItem(key, text) {
      if (this.full) throw new Error('Full')
      all.set(key, text)
    },
    removeItem: (key) => void all.delete(key),
    clear: () => all.clear(),
  }
}
/** The game’s page in a browser. `net`: how well it reaches the database. While it is `deaf`, whatever it sends arrives but no answer does. */
function open(browser = box()) {
  const net = { up: true, deaf: false, calls: 0 }
  let user = ''
  const keeper = new Keeper(browser, async (what) => {
    net.calls++
    if (!net.up) throw new Error('Offline')
    const answer = await db.withIdentity({ subject: user }).mutation(api.saves.sync, structuredClone(what))
    if (net.deaf) throw new Error('No answer')
    return answer
  })
  return {
    browser, net, keeper, saved: keeper.saved,
    async signIn(who: string) {
      user = who
      keeper.as(who)
      keeper.ready(true)
      await settled(keeper)
    },
    signOut() { keeper.as(null); keeper.ready(false) },
    set(what: object) { Object.assign(keeper.saved, what); keeper.save() },
    win(level: number) { keeper.saved.won[level]++; keeper.save() },
    async sync() { await keeper.sync(); await settled(keeper) },
  }
}
/** Wait until it has nothing left to send or can't. */
const settled = (keeper: Keeper) => vi.waitFor(() => { if ((keeper as unknown as { busy: boolean }).busy) throw new Error('Busy') }, { timeout: 5000, interval: 5 })
const wins = (level: number, n = 1) => LEVELS.map((_, i) => (i === level ? n : 0))
const stored = async () => Object.fromEntries((await db.run((ctx) => ctx.db.query('saves').collect())).map(({ user, saved }) => [user, saved]))

describe('the database', () => {
  const send = (changes: Changes, id = 'one') => db.withIdentity({ subject: 'ada' }).mutation(api.saves.sync, { user: 'ada', batch: { id, changes } })
  it('does nothing for somebody else, or for nobody', async () => {
    const what: Parameters<Sync>[0] = { user: 'ada', batch: { id: 'one', changes: { won: wins(1) } } }
    expect(await db.withIdentity({ subject: 'bo' }).mutation(api.saves.sync, what)).toBeNull()
    expect(await db.mutation(api.saves.sync, what)).toBeNull()
    expect(await stored()).toEqual({})
  })
  it('takes the same batch only once', async () => {
    await send({ won: wins(1) })
    await send({ lost: wins(2) }, 'two')
    expect(await send({ won: wins(1) })).toMatchObject({ won: wins(1), lost: wins(2) })
  })
  it('leaves out whatever makes no sense', async () => {
    await send({ name: 'Red Otter', won: wins(1), cosmetics: { corona: true } })
    const odd = { name: 'Somebody rude', level: 99, taught: ['x'.repeat(500)], star: ['nonsense'], won: [-5, NaN, 0.5, 1e300, 0, 0, 0, 7], cosmetics: { crown: true, toString: true } }
    expect(await send(odd as Changes, 'two')).toEqual({ ...blank(), name: 'Red Otter', won: LEVELS.map((_, i) => [0, 1, 0, 100_000][i] ?? 0), cosmetics: { corona: true } })
  })
  it('takes the rest of a batch that has values of the wrong kind', async () => {
    await send({ name: 'Red Otter', won: wins(1) })
    const odd = { sound: 'yes', level: '3', taught: 'all', star: ['ball:60', 7, null], won: [1, null, 'x'], lost: {}, cosmetics: { corona: 'on', rose: true }, crowns: 5 }
    expect(await send(odd as unknown as Changes, 'two')).toEqual({ ...blank(), name: 'Red Otter', favorites: ['ball:60'], won: LEVELS.map((_, i) => [1, 1][i] ?? 0), cosmetics: { rose: true } })
    expect(await send('nothing' as Changes, 'three')).toMatchObject({ won: LEVELS.map((_, i) => [1, 1][i] ?? 0) })
  })
  it('keeps no more than 200 favorites', async () => {
    const many = Array.from({ length: 300 }, (_, i) => `points:${8 + (i % 8)}, ball:${[60, 80, 135, 165, 200][(i >> 3) % 5]}, size:${[60, 80, 130, 160][Math.floor(i / 40) % 4]}, spin:${i < 160 ? 'normal' : 'wild'}`)
    const { favorites } = (await send({ star: many }))!
    expect(favorites.length).toBe(200)
  })
})

describe('earlier versions', () => {
  const HOUR = 60 * 60_000
  const earlier = (user = 'ada') => db.query(internal.saves.earlier, { user })
  it('are the last 10 and 3 from different days', async () => {
    const page = open()
    await page.signIn('ada')
    for (let i = 0; i < 20; i++) {
      vi.setSystemTime(Date.now() + 6 * HOUR)
      page.win(0)
      await page.sync()
    }
    const copies = await earlier()
    const of = (kind: string) => copies.filter((copy) => copy.kind === kind)
    expect(of('last').map(({ saved }) => saved.won[0])).toEqual([19, 18, 17, 16, 15, 14, 13, 12, 11, 10])
    expect(of('daily').map(({ saved }) => saved.won[0])).toEqual([16, 12, 8])
    await page.sync()
    expect(await earlier()).toHaveLength(13)
  })
  it('can be restored, with what a device hasn’t sent on top', async () => {
    const page = open()
    await page.signIn('ada')
    page.set({ name: 'Red Otter', won: wins(1, 5), favorites: ['ball:60'] })
    await page.sync()
    page.set({ name: 'Blue Panda', favorites: [] })
    await page.sync()
    page.win(2)
    const [{ copy }] = await earlier()
    await db.mutation(internal.saves.restore, { copy })
    await page.sync()
    for (const saved of [page.saved, (await stored()).ada]) expect(saved).toMatchObject({ name: 'Red Otter', favorites: ['ball:60'], won: [0, 5, 1, 0, 0, 0, 0] })
    // The one that it replaced is there too.
    expect((await earlier()).map(({ saved }) => saved.name)).toContain('Blue Panda')
  })
  it('go when the account is deleted', async () => {
    for (const who of ['ada', 'bo']) {
      const page = open()
      await page.signIn(who)
      page.win(0)
      await page.sync()
    }
    await db.mutation(internal.accounts.erase, { user: 'ada', again: true })
    expect(await earlier()).toEqual([])
    expect(Object.keys(await stored())).toEqual(['bo'])
    expect(await earlier('bo')).not.toEqual([])
  })
})

describe('somebody without an account', () => {
  it('keeps everything in the browser and asks for nothing', () => {
    const guest = open()
    guest.win(2)
    guest.set({ sound: false, cosmetics: { corona: true } })
    vi.advanceTimersByTime(60_000)
    expect(guest.net.calls).toBe(0)
    expect(open(guest.browser).saved).toMatchObject({ sound: false, won: wins(2), cosmetics: { corona: true } })
  })
  it('takes everything along to a new account', async () => {
    const guest = open()
    guest.win(2)
    guest.set({ name: 'Red Otter', sound: false, level: 2, lost: wins(3, 4), taught: ['move'], favorites: ['ball:60'], recent: ['ball:80'], cosmetics: { corona: false } })
    const all = structuredClone(guest.saved)
    await guest.signIn('ada')
    const other = open()
    await other.signIn('ada')
    for (const page of [guest, other]) expect(page.saved).toEqual(all)
  })
  it('adds to an account, which wins where only one can stay', async () => {
    const [first, second] = [open(), open()]
    const recent = (...points: number[]) => points.map((n) => `points:${n}`)
    first.set({ name: 'Red Otter', sound: false, favorites: ['ball:60'], recent: recent(3, 4, 5, 6, 8, 9), won: wins(2), cosmetics: { corona: false } })
    await first.signIn('ada')
    second.set({ name: 'Blue Panda', rumble: false, favorites: ['ball:80'], recent: recent(10, 11, 12, 13, 14, 15), taught: ['spin'], won: wins(2), cosmetics: { corona: true, aurora: true } })
    await second.signIn('ada')
    expect(second.saved).toMatchObject({ name: 'Red Otter', sound: false, rumble: true, favorites: ['ball:60', 'ball:80'], taught: ['spin'], won: wins(2, 2), cosmetics: { corona: false, aurora: true } })
    expect(second.saved.recent.slice(0, 6)).toEqual(first.saved.recent.slice(0, 6))
    expect(second.saved.recent).toHaveLength(10)
  })
  it('takes everything along from before the game had some AI, or with something of the wrong kind', async () => {
    const guest = open()
    guest.browser.setItem('opposition', JSON.stringify({ ...blank(), sound: 'yes', rumble: false, won: [0, 3] }))
    const back = open(guest.browser)
    back.win(6)
    await back.signIn('ada')
    expect((await stored()).ada).toMatchObject({ sound: true, rumble: false, won: [0, 3, 0, 0, 0, 0, 1] })
  })
  it('loses nothing if the browser is full when they sign in', async () => {
    const guest = open()
    guest.win(2)
    guest.browser.full = true
    guest.net.up = false
    await guest.signIn('ada')
    expect(guest.saved.won).toEqual(wins(2))
    // Neither the browser nor the database has it as theirs, so it is still the guest's.
    const back = open(guest.browser)
    expect(back.saved.won).toEqual(wins(2))
    await back.signIn('ada')
    expect((await stored()).ada.won).toEqual(wins(2))
    const again = open(guest.browser)
    await again.signIn('ada')
    expect(again.saved.won).toEqual(wins(2))
    expect((await stored()).ada.won).toEqual(wins(2))
  })
  it('has what they bring counted once, even if no answer comes at first', async () => {
    const guest = open()
    guest.win(2)
    guest.net.deaf = true
    await guest.signIn('ada')
    expect(guest.saved.won).toEqual(wins(2))
    const back = open(guest.browser)
    await back.signIn('ada')
    expect(back.saved.won).toEqual(wins(2))
    expect((await stored()).ada.won).toEqual(wins(2))
  })
})

describe('somebody with an account', () => {
  it('has the same on two devices, whichever changes what', async () => {
    const [phone, desk] = [open(), open()]
    await phone.signIn('ada')
    await desk.signIn('ada')
    phone.set({ name: 'Red Otter', favorites: ['ball:60'], cosmetics: { rose: true } })
    phone.win(3)
    desk.set({ rumble: false, favorites: ['ball:80'], cosmetics: { corona: true } })
    desk.win(3)
    await phone.sync()
    await desk.sync()
    await phone.sync()
    expect(desk.saved).toEqual(phone.saved)
    expect(desk.saved).toMatchObject({ name: 'Red Otter', rumble: false, won: wins(3, 2), cosmetics: { corona: true, rose: true } })
    expect([...desk.saved.favorites].sort()).toEqual(['ball:60', 'ball:80'])
    desk.set({ favorites: [], cosmetics: { corona: false, rose: true } })
    await desk.sync()
    await phone.sync()
    expect(phone.saved).toMatchObject({ favorites: [], cosmetics: { corona: false, rose: true } })
  })
  it('keeps what only a newer version of the game knows, because the copy for playing offline may be older', () => {
    const newer = { trail: 'long', cosmetics: { corona: true, kite: true }, won: [1, ...Array(LEVELS.length - 1).fill(0), 4] }
    const guest = open(box({ opposition: JSON.stringify({ ...blank(), ...newer }) }))
    guest.win(0)
    const won = [2, ...newer.won.slice(1)]
    expect(JSON.parse(guest.browser.getItem('opposition')!)).toMatchObject({ ...newer, won })
    // A star on something newer stays too, and the database hears of it from a version that knows it.
    const starred = open(box({ opposition: JSON.stringify({ ...blank(), favorites: ['ball:60', 'gravity:none'] }) }))
    for (let i = 0; i < 2; i++) starred.win(0)
    expect(JSON.parse(starred.browser.getItem('opposition')!)).toMatchObject({ favorites: ['ball:60'], unread: ['gravity:none'] })
    const unsent = { ...blank(), unread: ['ball:80', 'gravity:none'] }
    expect(JSON.parse(given(JSON.stringify({ saved: unsent, base: blank(), queue: [] }), '{}')).saved).toMatchObject({ favorites: ['ball:80'], unread: ['gravity:none'] })
    const saved = { ...blank(), ...newer, favorites: ['gravity:none'] }
    const queue = [{ id: 'one', changes: newer }]
    const player = open(box({ 'opposition-player': 'ada', 'opposition:ada': JSON.stringify({ saved, base: saved, queue }) }))
    player.win(0)
    const kept = JSON.parse(player.browser.getItem('opposition:ada')!)
    expect(kept).toMatchObject({ saved: { ...newer, won }, base: newer, queue })
    expect(changesFrom(kept.base, kept.saved)).toEqual({ won: [1, ...Array(LEVELS.length).fill(0)] })
    expect(kept.saved.unread).toBeUndefined()
    player.signOut()
    expect(player.saved).not.toHaveProperty('trail')
  })
  it('has the usual way of a setting that is newer than what was kept, without undoing it elsewhere', async () => {
    const [old, desk] = [open(), open()]
    await old.signIn('ada')
    const [key, kept] = ['opposition:ada', JSON.parse(old.browser.getItem('opposition:ada')!)]
    for (const saved of [kept.saved, kept.base]) delete saved.followMouse
    old.browser.setItem(key, JSON.stringify(kept))
    await db.run(async (ctx) => { const { _id, saved: { followMouse, ...saved } } = (await ctx.db.query('saves').first())!; await ctx.db.patch(_id, { saved }) })
    await desk.signIn('ada')
    expect(desk.saved.followMouse).toBe(true)
    desk.set({ followMouse: false })
    await desk.sync()
    const back = open(old.browser)
    expect(back.saved.followMouse).toBe(true)
    await back.signIn('ada')
    expect(back.saved.followMouse).toBe(false)
  })
  it('saves everything else if something in the browser is of the wrong kind, and leaves that as it was', async () => {
    const page = open()
    await page.signIn('ada')
    page.set({ name: 'Red Otter', sound: false, favorites: ['ball:60'] })
    page.win(1)
    await page.sync()
    page.net.up = false
    page.win(2)
    await page.sync()
    page.win(2)
    const [key, kept] = ['opposition:ada', JSON.parse(page.browser.getItem('opposition:ada')!)]
    Object.assign(kept.saved, { name: 5, sound: 'yes', favorites: 'all', won: [null, 'x', 2], lost: null, cosmetics: 1 })
    Object.assign(kept.queue[0].changes, { sound: 'yes', level: {} })
    page.browser.setItem(key, JSON.stringify(kept))
    const back = open(page.browser)
    await back.signIn('ada')
    await back.sync()
    for (const saved of [back.saved, (await stored()).ada]) expect(saved).toMatchObject({ name: 'Red Otter', sound: false, favorites: ['ball:60'], won: [0, 1, 2, 0, 0, 0, 0], cosmetics: {} })
  })
  it('sends changes together after a pause', async () => {
    const page = open()
    await page.signIn('ada')
    const { calls } = page.net
    page.win(0)
    for (const sound of [false, true, false]) { page.set({ sound }); vi.advanceTimersByTime(10_000) }
    expect(page.net.calls).toBe(calls)
    vi.advanceTimersByTime(30_000)
    await settled(page.keeper)
    expect((await stored()).ada).toMatchObject({ sound: false, won: wins(0) })
    vi.advanceTimersByTime(600_000)
    await settled(page.keeper)
    expect(page.net.calls - calls).toBe(1)
  })
  it('plays on without a connection, and catches up on another day', async () => {
    const page = open()
    await page.signIn('ada')
    page.net.up = false
    page.win(0)
    await page.sync()
    page.win(0)
    page.set({ name: 'Red Otter', cosmetics: { corona: true } })
    const back = open(page.browser)
    expect(back.saved).toEqual(page.saved)
    await back.signIn('ada')
    await back.sync()
    for (const saved of [back.saved, (await stored()).ada]) expect(saved).toMatchObject({ name: 'Red Otter', won: wins(0, 2), cosmetics: { corona: true } })
  })
  it('sends again what failed, after growing waits, without another change', async () => {
    const page = open()
    await page.signIn('ada')
    page.net.up = false
    page.win(0)
    const { calls } = page.net
    for (let mins = 0; mins < 60; mins += 0.25) { vi.advanceTimersByTime(15_000); await settled(page.keeper) }
    expect(page.net.calls - calls).toBeGreaterThan(10)
    expect(page.net.calls - calls).toBeLessThan(25)
    page.net.up = true
    vi.advanceTimersByTime(5 * 60_000)
    await settled(page.keeper)
    expect((await stored()).ada.won).toEqual(wins(0))
  })
  it.each(['away', 'back'] as const)('sends what waits when the page goes %s', async (goes) => {
    const page = open()
    await page.signIn('ada')
    page.net.up = false
    page.win(0)
    await page.sync()
    page.net.up = true
    page.keeper[goes]()
    await settled(page.keeper)
    expect((await stored()).ada.won).toEqual(wins(0))
  })
  it('has a match counted once if its answer was lost, whatever happened on another device since', async () => {
    const [phone, desk] = [open(), open()]
    await phone.signIn('ada')
    await desk.signIn('ada')
    phone.net.deaf = true
    phone.win(0)
    phone.set({ sound: false })
    await phone.sync()
    await desk.sync()
    desk.win(1)
    desk.set({ sound: true })
    await desk.sync()
    phone.net.deaf = false
    await phone.sync()
    expect(phone.saved).toMatchObject({ sound: true, won: [1, 1, 0, 0, 0, 0, 0] })
    expect(phone.saved).toEqual((await stored()).ada)
  })
  it('is told whether everything is saved', async () => {
    const page = open()
    expect(page.keeper.state).toBe('browser')
    page.browser.full = true
    page.win(0)
    expect(page.keeper.state).toBe('nowhere')
    page.browser.full = false
    await page.signIn('ada')
    expect(page.keeper.state).toBe('account')
    page.win(0)
    expect(page.keeper.state).toBe('soon')
    page.net.up = false
    await page.sync()
    expect(page.keeper.state).toBe('late')
    page.net.up = true
    await page.sync()
    expect(page.keeper.state).toBe('account')
    page.keeper.ready(false)
    page.win(0)
    expect(page.keeper.state).toBe('late')
  })
  it('is told that it isn’t saved if no answer comes', async () => {
    let state = ''
    const keeper: Keeper = new Keeper(box(), () => new Promise(() => {}), () => {}, () => {}, () => { state = keeper.state })
    keeper.as('ada')
    keeper.ready(true)
    expect(state).toBe('soon')
    vi.advanceTimersByTime(15_000)
    expect(state).toBe('late')
  })
  it('leaves nothing in the browser after signing out', async () => {
    const page = open()
    await page.signIn('ada')
    page.win(0)
    page.set({ name: 'Red Otter', favorites: ['ball:60'] })
    await page.sync()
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
    page.win(0)
    page.set({ name: 'Red Otter', favorites: ['ball:60'] })
    page.signOut()
    expect(page.saved).toMatchObject({ favorites: [], won: wins(-1) })
    page.net.up = true
    await page.signIn('bo')
    page.set({ name: 'Blue Panda' })
    await page.sync()
    expect(page.saved).toMatchObject({ favorites: [], won: wins(-1) })
    // Without signing out in between.
    await page.signIn('ada')
    await page.sync()
    expect(page.saved).toMatchObject({ name: 'Red Otter', favorites: ['ball:60'], won: wins(0) })
    expect(await stored()).toMatchObject({ bo: { name: 'Blue Panda', favorites: [], won: wins(-1) }, ada: { name: 'Red Otter', favorites: ['ball:60'], won: wins(0) } })
  })
  it('keeps what they change while an answer is on its way', async () => {
    const page = open()
    await page.signIn('ada')
    page.set({ sound: false })
    page.win(0)
    const sent = page.keeper.sync()
    page.set({ rumble: false })
    page.win(0)
    await sent
    expect(page.saved).toMatchObject({ sound: false, rumble: false, won: wins(0, 2) })
    await page.sync()
    expect((await stored()).ada).toMatchObject({ sound: false, rumble: false, won: wins(0, 2) })
  })
  it('signs out on every open page', async () => {
    const page = open()
    await page.signIn('ada')
    page.set({ favorites: ['ball:60'] })
    await page.sync()
    const second = open(page.browser)
    expect(second.saved.favorites).toEqual(['ball:60'])
    page.signOut()
    second.keeper.changed('opposition-player')
    expect(second.saved.favorites).toEqual([])
  })
})

describe('two devices without a connection', () => {
  /** What each has done as a guest, or with an account since the connection was lost. */
  const did = {
    phone: (page: ReturnType<typeof open>) => { page.win(3); page.set({ name: 'Red Otter', sound: false, favorites: ['ball:60'], recent: ['ball:135'], cosmetics: { rose: true } }) },
    desk: (page: ReturnType<typeof open>) => { page.win(3); page.win(1); page.set({ name: 'Blue Panda', rumble: false, favorites: ['ball:80'], recent: ['ball:165'], cosmetics: { corona: true } }) },
  }
  const everything = { won: [0, 1, 0, 2, 0, 0, 0], cosmetics: { corona: true, rose: true } }
  const lists = ({ favorites, recent }: { favorites: string[]; recent: string[] }) => [[...favorites].sort(), [...recent].sort()]

  it.each([['phone', 'desk', { name: 'Red Otter', sound: false, rumble: true }], ['desk', 'phone', { name: 'Blue Panda', sound: true, rumble: false }]] as const)('have the results, rewards and games of both guests once they sign in, and the settings of the %s, which was first', async (first, second, settings) => {
    const pages = { phone: open(), desk: open() }
    for (const which of ['phone', 'desk'] as const) did[which](pages[which])
    await pages[first].signIn('ada')
    await pages[second].signIn('ada')
    await pages[first].sync()
    for (const { saved } of Object.values(pages)) {
      expect(saved).toMatchObject({ ...everything, ...settings })
      expect(lists(saved)).toEqual([['ball:60', 'ball:80'], ['ball:135', 'ball:165']])
    }
    expect((await stored()).ada).toEqual(pages.phone.saved)
  })
  it.each([['phone', 'desk', 'Blue Panda'], ['desk', 'phone', 'Red Otter']] as const)('have everything of both once they are back, closed in between, the %s first', async (first, second, name) => {
    const pages = { phone: open(), desk: open() }
    for (const which of ['phone', 'desk'] as const) {
      await pages[which].signIn('ada')
      pages[which].net.up = false
      did[which](pages[which])
      await pages[which].sync()
      pages[which].win(6)
      pages[which] = open(pages[which].browser)
      expect(pages[which].saved.won[6]).toBe(1)
    }
    for (const page of [pages[first], pages[second], pages[first]]) {
      await page.signIn('ada')
      // What came after the save that failed goes on its own.
      await page.sync()
    }
    for (const { saved } of Object.values(pages)) {
      expect(saved).toMatchObject({ ...everything, won: [0, 1, 0, 2, 0, 0, 2], sound: false, rumble: false, name })
      expect(lists(saved)).toEqual([['ball:60', 'ball:80'], ['ball:135', 'ball:165']])
    }
    expect((await stored()).ada).toEqual(pages.phone.saved)
  })
  it('count a match once if the page was closed after it was saved but before the answer', async () => {
    const page = open()
    await page.signIn('ada')
    page.net.deaf = true
    page.win(0)
    await page.sync()
    page.win(0)
    const back = open(page.browser)
    await back.signIn('ada')
    await back.sync()
    for (const saved of [back.saved, (await stored()).ada]) expect(saved.won).toEqual(wins(0, 2))
  })
})
