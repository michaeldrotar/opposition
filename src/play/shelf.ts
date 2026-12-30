import { changesOf, madeOf } from '../core/custom'
import { icons, namesOf } from './tags'

/** Settings of custom games that the browser keeps, as texts. None is in both lists. */
export interface Shelf { favorites: string[]; recent: string[] }
const MOST = 10

/** What was saved, without what no longer exists. `custom` is how the game used to keep the last one. */
export function shelfOf({ favorites, recent, custom }: { favorites?: unknown; recent?: unknown; custom?: unknown }): Shelf {
  const clean = (texts: unknown) => [...new Set((Array.isArray(texts) ? texts : []).filter((text) => typeof text === 'string').map((text) => madeOf(text)))].filter(Boolean)
  const loved = clean(favorites)
  return { favorites: loved, recent: clean([...(Array.isArray(recent) ? recent : []), custom]).filter((text) => !loved.includes(text)).slice(0, MOST) }
}
/** After a game by these rules was made or played. */
export function used({ favorites, recent }: Shelf, custom: string): Shelf {
  const text = madeOf(custom)
  return { favorites, recent: !text || favorites.includes(text) ? recent : [text, ...recent.filter((t) => t !== text)].slice(0, MOST) }
}
/** After a star was put on or taken off. `shown` is what the screen began with, so doing it again undoes it. */
export function starred(shown: Shelf, { favorites }: Shelf, text: string): Shelf {
  const has = (t: string) => favorites.includes(t) !== (t === text)
  return {
    favorites: [...shown.recent.filter(has), ...shown.favorites.filter(has)],
    recent: [...shown.favorites, ...shown.recent].filter((t) => !has(t)).slice(0, MOST),
  }
}

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.700 5.900l6.300.700l-4.700 4.300l1.300 6.300l-5.600-3.200l-5.600 3.200l1.300-6.300L3 9.600l6.300-.700z"/></svg>'
/** A list of settings to pick from: the first `few`, or all once it is `open`. `loved`: with stars, for the favorites among them. `does` is what picking one does, and `on` the one that is in use. */
export function picks(title: string, texts: string[], does: string, on: string, few: number, open: boolean, loved?: string[]) {
  if (!texts.length) return ''
  const id = title.toLowerCase()
  return `
      <div class="picks" role="group" aria-labelledby="of-${id}">
        <div class="title"><h3 id="of-${id}">${title}</h3>${texts.length > few ? `<button data-do="more:${id}" class="link" aria-expanded="${open}">${open ? 'Show fewer' : `Show all ${texts.length}`}</button>` : ''}</div>
        <div class="kept">${texts.slice(0, open ? undefined : few).map((text) => {
          const changes = changesOf(text)
          const strange = changes.filter(({ icon }) => icon.odd).length
          return `<div data-card="${does}:${text}" class="entry${strange > 4 || changes.length - strange > 3 ? ' wide' : ''}"><button data-do="${does}:${text}" aria-pressed="${text === on}" aria-label="${namesOf(changes)}"></button>${icons(changes)}${loved ? `<button data-do="star:${text}" class="fav" aria-pressed="${loved.includes(text)}" aria-label="Favorite: ${namesOf(changes)}" title="Favorite">${STAR}</button>` : ''}</div>`
        }).join('')}</div>
      </div>`
}
