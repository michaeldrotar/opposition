import { expect, it, vi } from 'vitest'
import { blank, whole } from '../src/core/saved'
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

it('asks which to keep when both old addresses have a save', () => {
  for (const yes of [true, false]) {
    const b = browser(save('first'), save('second'))
    const ask = vi.fn(() => yes)
    b.fromMichael(ask)
    expect(ask.mock.calls).toEqual([[FIRST.replace]])
    expect(b.now.getItem('opposition')).toBe(yes ? 'first' : 'second')
  }
})

it('asks before it replaces a save at the new address', () => {
  for (const yes of [true, false]) {
    const b = browser({}, save('old'), save('here'))
    const ask = vi.fn(() => yes)
    b.fromStudio(ask)
    expect(ask.mock.calls).toEqual([[SECOND.replace]])
    expect(b.now.getItem('opposition')).toBe(yes ? 'old' : 'here')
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

it('never counts someone who turned that off, whichever save they keep', () => {
  const b = browser({}, { ...save('old'), uncounted: '1' }, save('here'))
  b.fromStudio(() => false)
  expect(b.now.all()).toMatchObject({ ...save('here'), uncounted: '1' })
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
  expect(saved.won).toEqual([3])
  expect(queue.map(({ changes }: { changes: object }) => changes)).toEqual([{ lost: [1] }, { won: [3] }])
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
