import { expect, it } from 'vitest'
import { LEAGUES, starColor } from '../src/core/rank'
import { ANIMALS, COLORS, colorOf } from '../src/net/names'
import { paddles } from '../src/play/paddles'
import { chart } from '../src/site/sky'

const names = Object.keys(COLORS).flatMap((color) => ANIMALS.map((animal) => `${color} ${animal}`))
const players = (count: number) => Array.from({ length: count }, (_, i) => ({ name: names[(i * 59) % names.length] }))

for (const width of [288, 358, 700, 1100])
  it(`draws a hundred stars ${width} pixels wide, each lower and smaller than the one before, with names that can be read`, () => {
    const { stars, height } = chart(players(100), width, 8108)
    expect(stars).toHaveLength(100)
    const boxes = stars.map(({ name, x, y, r }) => ({ left: x - name.length * 3.8, right: x + name.length * 3.8, top: y - r, bottom: y + r + 22 }))
    stars.slice(1).forEach((s, i) => {
      expect(s.y).toBeGreaterThan(stars[i].y)
      expect(s.r).toBeLessThan(stars[i].r)
    })
    boxes.forEach((a, i) => {
      expect(Math.min(a.left, a.top, width - a.right, height - a.bottom)).toBeGreaterThanOrEqual(-1)
      for (const b of boxes.slice(i + 1)) expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top).toBe(true)
    })
  })

it('gives a placed player the colour of their star and anybody else that of their name', () => {
  expect(paddles({ name: 'Red Otter', league: 'Vega' }, { name: 'Blue Panda' })).toEqual([starColor('Vega'), colorOf('Blue Panda')])
  for (const { name, color } of LEAGUES) expect(paddles({ name: 'Red Otter', league: name }, { name: 'Red Panda', league: name })).toEqual([color, color])
  expect(paddles({ name: 'Red Otter' }, { name: 'Red Panda' })).toEqual([colorOf('Red Otter'), '#ffffff'])
})
