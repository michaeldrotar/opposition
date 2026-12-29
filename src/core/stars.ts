/** Real stars, from the coolest to the hottest. AIs and ranks are both named after them. */
export interface Star { name: string; kind: string; color: string }
export const STARS: Star[] = [
  { name: 'Proxima', kind: 'Red dwarf', color: '#ff5a3c' },
  { name: 'Arcturus', kind: 'Orange', color: '#ff9a4d' },
  { name: 'Sol', kind: 'Yellow', color: '#ffd766' },
  { name: 'Procyon', kind: 'Pale yellow', color: '#fff3d0' },
  { name: 'Vega', kind: 'White', color: '#dfe8ff' },
  { name: 'Rigel', kind: 'Blue-white', color: '#a6c4ff' },
  { name: 'Alnitak', kind: 'Blue giant', color: '#6f9bff' },
]
