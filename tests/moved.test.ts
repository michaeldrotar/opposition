import { afterEach, describe, expect, it, vi } from 'vitest'
import { blank, whole, type Saved } from '../src/core/saved'
import { collect, FIRST, pack, SECOND, take } from '../src/moved'
import { deviceOf, keepDevice } from '../src/play/device'
import { Keeper } from '../src/play/keeper'

function box(start: Record<string, string> = {}) {
  const all = new Map(Object.entries(start))
  return {
    get length() { return all.size },
    key: (i: number) => [...all.keys()][i] ?? null,
    getItem: (k: string) => all.get(k) ?? null,
    setItem: (k: string, v: string) => void all.set(k, v),
    removeItem: (k: string) => void all.delete(k),
    all: () => Object.fromEntries(all),
  } as unknown as Storage & { all(): Record<string, string> }
}
const save = (s: string) => ({ opposition: s })
const never = (q: string) => { throw new Error(`Asked: ${q}`) }

/** Three addresses in one browser. An old link opens the one it names, and goes on from there. */
function browser(first: Record<string, string>, second: Record<string, string>, third: Record<string, string> = {}) {
  const [michael, studio, now] = [box(first), box(second), box(third)]
  const fromStudio = (ask: (q: string) => boolean = never, hash = '', from = 'https://example.com/') =>
    take(SECOND, pack(studio, take(FIRST, hash, from, studio, ask)), `${SECOND.from}/`, now, ask)
  return { studio, now, fromStudio, fromMichael: (ask?: (q: string) => boolean, hash = '') => fromStudio(ask, pack(michael, hash), `${FIRST.from}/`) }
}

it('brings the newer progress of a player who moved long ago', () => {
  const b = browser(save('old'), { ...save('newer'), 'opposition.moved': '1' })
  b.fromMichael()
  expect(b.now.getItem('opposition')).toBe('newer')
})

it('brings the save of a player who never moved', () => {
  const b = browser(save('{"name":"Zoë"}'), {})
  b.fromMichael()
  expect(b.now.getItem('opposition')).toBe('{"name":"Zoë"}')
})

/** Every setting used to be in the save. */
const MUTED = { sound: false } as Partial<Saved>
const guest = (more: Partial<Saved>) => save(JSON.stringify({ ...blank(), ...more }))
const guestAt = (b: ReturnType<typeof browser>): Saved => JSON.parse(b.now.getItem('opposition')!)

it('combines what a guest has at every address, without asking', () => {
  const b = browser(
    guest({ name: 'Red Falcon', won: [1, 0, 0], taught: ['curl'], cosmetics: { leaves: true } }),
    guest({ name: 'Green Otter', won: [2, 1, 0], lost: [4, 0, 0], ...MUTED }),
    guest({ name: 'Blue Cheetah', won: [0, 5, 0], taught: ['burst'], level: 1 }),
  )
  b.fromMichael()
  const once = guestAt(b)
  expect(once).toMatchObject({ name: 'Blue Cheetah', level: 1, cosmetics: { leaves: true } })
  expect(deviceOf(b.now).sound).toBe(false)
  expect([once.won.slice(0, 2), once.lost[0], once.taught.sort()]).toEqual([[3, 6], 4, ['burst', 'curl']])
  b.fromMichael()
  expect(guestAt(b).won).toEqual(once.won)
})

it('counts the same save at both addresses once', () => {
  const same = guest({ won: [2, 0, 0] })
  const b = browser({}, same, same)
  b.fromStudio()
  expect(guestAt(b).won[0]).toBe(2)
})

it('keeps the save that can be read when the other is broken', () => {
  const good = guest({ won: [2, 0, 0] })
  for (const [old, here] of [[good, save('broken')], [save('broken'), good]]) {
    const b = browser({}, old, here)
    b.fromStudio()
    expect(b.now.getItem('opposition')).toBe(good.opposition)
  }
})

it('takes saves only once', () => {
  const b = browser(save('old'), {})
  b.fromMichael()
  b.now.setItem('opposition', 'played on')
  b.fromMichael()
  b.fromStudio()
  expect(b.now.getItem('opposition')).toBe('played on')
})

it('brings what players would miss, and nothing else', () => {
  const kept = { ...save('a'), 'opposition:ada': '{}', 'opposition-device': '{"limit":true}', uncounted: '1' }
  const rest = { 'opposition.moved': '1', 'opposition-player': 'ada', 'opposition-weeks': '[]', 'opposition-feast': '{"html":"<b>"}', other: 'x' }
  const b = browser({}, { ...kept, ...rest })
  b.fromStudio()
  expect(b.now.all()).toEqual({ ...kept, 'opposition-settings': JSON.stringify(deviceOf(b.now)), 'opposition.renamed': '1' })
  expect(deviceOf(b.now).limit).toBe(true)
  expect(b.studio.getItem('opposition')).toBe('a')
  // Not even if the old address sends more, as michaeldrotar.com does.
  const now = box()
  take(SECOND, `#moved=${btoa(JSON.stringify(rest))}`, `${SECOND.from}/`, now, never)
  expect(now.all()).toEqual({ 'opposition.renamed': '1' })
})

it('never counts someone who turned that off, at whichever address', () => {
  const b = browser({}, { ...save('old'), uncounted: '1' }, save('here'))
  b.fromStudio()
  expect(b.now.getItem('uncounted')).toBe('1')
})

it('keeps the end of the link', () => {
  expect(browser(save('a'), {}).fromMichael(never, '#weekly')).toBe('#weekly')
  expect(browser({}, {}).fromStudio(never, '#weekly')).toBe('#weekly')
})

it('takes saves from the old address only', () => {
  const link = pack(box(save('theirs')))
  for (const from of ['https://example.com/', 'https://www.michaeldrotar.com/', 'https://opposition.stayputgames.com.example.com/']) {
    const now = box()
    expect(take(SECOND, link, from, now, never)).toBe('')
    expect(now.all()).toEqual({})
  }
  // The old address doesn't pass on what somebody else sent, however it is wrapped.
  for (const hash of [link, `#moved=x${link}`]) {
    const b = browser({}, {})
    b.fromStudio(never, hash)
    expect(b.now.all()).toEqual({})
  }
})

it('asks the player when the browser hides where a link came from', () => {
  for (const yes of [true, false]) {
    const now = box()
    const ask = vi.fn(() => yes)
    take(SECOND, pack(box(save('a'))), '', now, ask)
    expect(ask.mock.calls).toEqual([[SECOND.trust]])
    expect(now.getItem('opposition')).toBe(yes ? 'a' : null)
  }
})

it('ignores a broken link', () => {
  const now = box()
  expect(take(SECOND, '#moved=broken#weekly', `${SECOND.from}/`, now, never)).toBe('#weekly')
  expect(now.all()).toEqual({})
})

it('keeps what an account has at both addresses, without asking', () => {
  const at = (won: number, queue: object[] = []) => {
    const base = { ...blank(), won: [2] }
    return JSON.stringify({ saved: whole({ ...base, won: [won] }), base, queue })
  }
  const b = browser({}, { 'opposition:ada': at(5, [{ id: 'one', changes: { lost: [1] } }]) }, { 'opposition:ada': at(3) })
  b.fromStudio()
  const { saved, queue } = JSON.parse(b.now.getItem('opposition:ada')!)
  expect(saved.won[0]).toBe(3)
  expect(queue).toMatchObject([{ changes: { lost: { 0: 1 } } }, { changes: { won: { 0: 3 } } }])
})

it('gives what somebody had as a guest to the account that is signed in here', () => {
  const b = browser({}, save(JSON.stringify({ ...blank(), taught: ['curl'] })), { 'opposition-player': 'ada', 'opposition:ada': JSON.stringify({ saved: blank(), base: blank(), queue: [] }) })
  b.fromStudio()
  new Keeper(b.now, async () => null).as('ada')
  const { queue } = JSON.parse(b.now.getItem('opposition:ada')!)
  expect(queue).toMatchObject([{ guest: true, changes: { taught: ['curl'] } }])
})

it('takes everything or nothing when the browser is full, so that nothing counts twice', () => {
  const here = { ...guest({ won: [1, 0, 0] }), 'opposition:bo': JSON.stringify({ saved: blank(), base: blank(), queue: [] }) }
  const link = pack(box({ ...guest({ won: [2, 0, 0] }), 'opposition:ada': '{}', 'opposition-device': '{}' }))
  for (let room = 0; room < 4; room++) {
    const now = box(here)
    const { setItem } = now
    let left = room
    now.setItem = (key, value) => { if (left-- <= 0) throw new Error('Full'); setItem(key, value) }
    // Putting back what was there takes no more room than it had.
    const { removeItem } = now
    now.removeItem = (key) => { left = Infinity; removeItem(key) }
    expect(() => take(SECOND, link, `${SECOND.from}/`, now, never)).toThrow()
    expect(now.all()).toEqual(here)
    now.setItem = setItem
    take(SECOND, link, `${SECOND.from}/`, now, never)
    expect(JSON.parse(now.getItem('opposition')!).won[0]).toBe(3)
  }
})

it('leaves the settings of somebody who is signed in here as they are', () => {
  const b = browser({}, guest(MUTED), { 'opposition-player': 'ada', 'opposition:ada': JSON.stringify({ saved: { ...blank(), rumble: false }, base: blank(), queue: [] }) })
  b.fromStudio()
  expect(deviceOf(b.now)).toMatchObject({ sound: true, rumble: false })
})
it('leaves somebody signed in who had played as a guest at the old address', () => {
  const b = browser({}, guest({ won: [2, 0, 0] }), { 'opposition-player': 'ada', 'opposition:ada': JSON.stringify({ saved: whole({ won: [5] }), base: whole({ won: [5] }), queue: [] }) })
  b.fromStudio()
  const { user, saved } = new Keeper(b.now, async () => null)
  expect([user, saved.won[0], b.now.getItem('opposition')]).toEqual(['ada', 5, null])
})

describe('a player who comes straight to the new address', () => {
  afterEach(() => { vi.useRealTimers() })
  const old = (more: Partial<Saved> = {}) => pack(box(guest({ name: 'Red Falcon', won: [2, 0, 0], ...MUTED, ...more })))
  const says = (text: string | null) => async () => text
  const savedIn = (now: Storage): Saved => { const saved = JSON.parse(now.getItem('opposition')!); return { ...saved, won: saved.won.slice(0, 3) } }
  /** Somebody plays a little by what is there. */
  function play(now: Storage, more: Partial<Saved> = {}) {
    const keeper = new Keeper(now, async () => null)
    keeper.saved.won[0]++
    Object.assign(keeper.saved, more)
    keeper.save()
  }

  it('has the save from the old address before the first game, and is never asked for it again', async () => {
    const now = box()
    await collect(now, true, says(old()))
    expect(savedIn(now)).toMatchObject({ name: 'Red Falcon', won: [2, 0, 0] })
    play(now)
    const ask = vi.fn(says(old()))
    await collect(now, true, ask)
    expect(ask).not.toHaveBeenCalled()
    expect(savedIn(now).won[0]).toBe(3)
  })
  it('is never asked again either if the old address keeps nothing', async () => {
    const now = box()
    await collect(now, true, says(''))
    const ask = vi.fn(says(old()))
    await collect(now, true, ask)
    expect(ask).not.toHaveBeenCalled()
  })
  it.each([['can’t be reached', true], ['isn’t asked, without a connection', false]])('plays at once if the old address %s, and has both together on a later visit', async (_, online) => {
    const now = box()
    await collect(now, online, says(null))
    play(now)
    await collect(now, online, says(null))
    play(now)
    keepDevice(now, { ...deviceOf(now), rumble: false })
    await collect(now, true, says(old()))
    expect(savedIn(now)).toMatchObject({ name: 'Red Falcon', won: [4, 0, 0] })
    expect(deviceOf(now)).toMatchObject({ sound: false, rumble: false })
  })
  it('keeps a name that they picked here in the meantime', async () => {
    const now = box()
    await collect(now, true, says(null))
    play(now, { name: 'Blue Cheetah' })
    await collect(now, true, says(old()))
    expect(savedIn(now).name).toBe('Blue Cheetah')
  })
  it('plays after a moment if the old address is slow, and has what it said on the next visit with a connection', async () => {
    vi.useFakeTimers()
    const now = box()
    let answer = (_: string) => {}
    const opened = collect(now, true, () => new Promise((done) => { answer = done }))
    await vi.advanceTimersByTimeAsync(2500)
    await opened
    play(now)
    answer(old())
    await vi.advanceTimersByTimeAsync(0)
    // What the game keeps is left alone while it is open.
    expect(savedIn(now).won[0]).toBe(1)
    play(now)
    const ask = vi.fn(says(null))
    await collect(now, false, ask)
    expect(savedIn(now).won[0]).toBe(2)
    await collect(now, true, ask)
    await collect(now, true, ask)
    expect(savedIn(now)).toMatchObject({ name: 'Red Falcon', won: [4, 0, 0] })
    expect(ask).not.toHaveBeenCalled()
  })
  it.each([['as a guest', save('{"won":[1]}')], ['with an account', { 'opposition-player': 'ada' }]])('who has played here %s doesn’t wait for it', async (_, kept) => {
    const now = box(kept)
    await collect(now, true, () => new Promise(() => {}))
    expect(now.all()).toEqual(kept)
  })
  it('isn’t asked for it after coming by an old link', async () => {
    const now = box({ 'opposition.renamed': '1' })
    const ask = vi.fn(says(old()))
    await collect(now, true, ask)
    expect(ask).not.toHaveBeenCalled()
  })
})
