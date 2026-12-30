import './st-patricks.css'

/** The name along the top of the rainbow, once for a wide screen and once for a phone. The scene draws the rainbow below it: its feet are at the bottom of the picture that is shown, `a` to both sides of its middle and `b` high, in parts of its width. */
export const ARCHES = {
  wide: { w: 1000, h: 450, a: 440, b: 318, thick: 46, size: 134, gap: 14 },
  tall: { w: 390, h: 252, a: 152, b: 168, thick: 21, size: 66, gap: 8 },
}
export const arched = (name: string) => Object.entries(ARCHES).map(([shape, { w, h, a, b, size, gap }]) =>
  `<svg class="${shape}" viewBox="0 0 ${w} ${h}"><path id="arch-${shape}" d="M${w / 2 - a - gap} ${h}A${a + gap} ${b + gap} 0 0 1 ${w / 2 + a + gap} ${h}"/><text font-size="${size}"><textPath href="#arch-${shape}" startOffset="50%">${name}</textPath></text></svg>`).join('')
