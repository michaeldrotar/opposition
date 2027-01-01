import { Glow } from 'stubworks/glow'
import { still } from '../scenes/fx'

export type { RGB } from 'stubworks/glow'

/** What makes a picture look like Parallax: soft film tones and a little grain. */
const FINISH = `vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float grain(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
vec3 finish(vec3 c){
  float l=dot(c,vec3(.25,.6,.15)); vec3 m=mix(aces(c*.8),c*(aces(vec3(l*.8)).x/max(l,1e-4)),.45);
  c=pow(clamp(m,0.,1.),vec3(1./1.95)); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.12);
  return clamp(c,0.,1.) + (grain(uv*917.+fract(time))-.5)/160.;
}`

/** Tiny twinkling background stars. */
const DUST = `float dust(vec2 p, float dens){ vec2 i=floor(p), f=fract(p)-.5; float r=hash(i); if(r>dens) return 0.; vec2 c=(vec2(hash(i+3.1),hash(i+7.7))-.5)*.7; float d=length(f-c); float tw=.65+.35*sin(uT*(.4+r*9.)+r*600.); return smoothstep(.09,0.,d)*tw*(.3+.7*hash(i+1.7)); }
`

/** What a shape needs besides its place, or besides both of its ends. */
type After<Shape, Place extends number[]> = Shape extends (...all: [...Place, ...infer Rest]) => void ? Rest : never
type Spot = [x: number, y: number]
type Ends = [x0: number, y0: number, x1: number, y1: number]

/** Everything in the game is drawn through this. */
export class Gfx extends Glow {
  /** The court stands upright, with player 0 at the bottom. */
  tall = false

  constructor(canvas: HTMLCanvasElement, over: HTMLCanvasElement) {
    super(canvas, over, { finish: FINISH, helpers: DUST, font: '"Outfit Variable", system-ui, sans-serif' })
  }

  /** Where a place on the court is in the picture. */
  at(x: number, y: number): [number, number] { return this.tall ? [y, -x] : [x, y] }

  /** The same shapes, for places on the court. */
  readonly court = {
    disc: (x: number, y: number, ...rest: After<Glow['disc'], Spot>) => this.tall ? this.disc(y, -x, ...rest) : this.disc(x, y, ...rest),
    ring: (x: number, y: number, ...rest: After<Glow['ring'], Spot>) => this.tall ? this.ring(y, -x, ...rest) : this.ring(x, y, ...rest),
    line: (x0: number, y0: number, x1: number, y1: number, ...rest: After<Glow['line'], Ends>) => this.tall ? this.line(y0, -x0, y1, -x1, ...rest) : this.line(x0, y0, x1, y1, ...rest),
    strip: (x0: number, y0: number, x1: number, y1: number, ...rest: After<Glow['strip'], Ends>) => this.tall ? this.strip(y0, -x0, y1, -x1, ...rest) : this.strip(x0, y0, x1, y1, ...rest),
  }

  /** Seconds for what keeps moving by itself. With reduced motion, it doesn’t. */
  get time() { return still() ? 0 : this.t }
}
