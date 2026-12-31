import { expect, it, vi } from 'vitest'
import { blank, whole, type Saved } from '../src/core/saved'
import { detour, FIRST, pack, SECOND, take } from '../src/moved'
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

const guest = (more: Partial<Saved>) => save(JSON.stringify({ ...blank(), ...more }))
const guestAt = (b: ReturnType<typeof browser>): Saved => JSON.parse(b.now.getItem('opposition')!)

it('combines what a guest has at every address, without asking', () => {
  const b = browser(
    guest({ name: 'Red Falcon', won: [1, 0, 0], taught: ['curl'], cosmetics: { leaves: true } }),
    guest({ name: 'Green Otter', won: [2, 1, 0], lost: [4, 0, 0], sound: false }),
    guest({ name: 'Blue Cheetah', won: [0, 5, 0], taught: ['burst'], level: 1 }),
  )
  b.fromMichael()
  const once = guestAt(b)
  expect(once).toMatchObject({ name: 'Blue Cheetah', sound: false, level: 1, cosmetics: { leaves: true } })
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
  expect(b.now.all()).toEqual({ ...kept, 'opposition.renamed': '1' })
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

it('fetches the save of a player who comes straight to the new address, once', () => {
  const now = box()
  expect(detour('', 'https://www.stayputgames.com/', now)).toBe(true)
  expect(detour('', '', now)).toBe(false)
  take(SECOND, pack(box(save('old'))), `${SECOND.from}/`, now, never)
  expect(now.getItem('opposition')).toBe('old')
  expect(detour('', '', now)).toBe(false)
})

it('fetches nothing for a player who has played here or just came from there', () => {
  expect(detour('', '', box(save('here')))).toBe(false)
  expect(detour('', '', box({ 'opposition-player': 'ada' }))).toBe(false)
  expect(detour('', '', box({ 'opposition.renamed': '1' }))).toBe(false)
  expect(detour('', `${SECOND.from}/`, box())).toBe(false)
  expect(detour('#moved=x', '', box())).toBe(false)
})

it('stays when the browser forgets what it is told', () => {
  expect(detour('', '', { getItem: () => null, setItem: () => {} } as unknown as Storage)).toBe(false)
})
