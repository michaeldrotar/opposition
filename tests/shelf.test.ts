import { describe, expect, it } from 'vitest'
import { shelfOf, starred, used } from '../src/play/shelf'

const ten = Array.from({ length: 10 }, (_, i) => `points:${i < 4 ? i + 3 : i + 4}`)

describe('the settings that the browser keeps', () => {
  it('begin with the last one that the game used to keep', () => {
    expect(shelfOf({ custom: 'ball:135' })).toEqual({ favorites: [], recent: ['ball:135'] })
    expect(shelfOf({})).toEqual({ favorites: [], recent: [] })
  })
  it('lose what no longer exists, and are each there once', () => {
    expect(shelfOf({ favorites: ['stars:twin, veil:off', 'paddle:300', 7], recent: ['stars:twin', 'ball:60, event:snow', 'ball:60'] })).toEqual({ favorites: ['stars:twin'], recent: ['ball:60'] })
    expect(shelfOf({ favorites: 'x', recent: null })).toEqual({ favorites: [], recent: [] })
  })
  it('have the last ten that were used, the newest first', () => {
    const shelf = ten.reduce(used, { favorites: [], recent: [] })
    expect(shelf.recent).toEqual([...ten].reverse())
    expect(used(shelf, ten[4]).recent).toEqual([ten[4], ...[...ten].reverse().filter((t) => t !== ten[4])])
    expect(used(shelf, 'ball:60').recent).toEqual(['ball:60', ...[...ten].reverse().slice(0, 9)])
  })
  it('leave out the standard game, and favorites from the recent ones', () => {
    const shelf = { favorites: ['ball:60'], recent: ['ball:80'] }
    expect(used(shelf, '')).toEqual(shelf)
    expect(used(shelf, 'ball:60')).toEqual(shelf)
  })
  it('become favorites with a star, and the newest recent one without it', () => {
    const shelf = { favorites: ['ball:60', 'ball:80'], recent: ten }
    expect(starred(shelf, shelf, ten[2])).toEqual({ favorites: [ten[2], 'ball:60', 'ball:80'], recent: ten.filter((t) => t !== ten[2]) })
    const without = starred(shelf, shelf, 'ball:80')
    expect(without).toEqual({ favorites: ['ball:60'], recent: ['ball:80', ...ten.slice(0, 9)] })
    expect(starred(shelf, without, 'ball:80')).toEqual(shelf)
  })
})
