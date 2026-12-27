import {COLOR_IDS, type ColorId, type Outcome} from '../domain/types.ts'

export type Rgb = [number, number, number]

type Shades = {
  label: string
  /** Darkest, main and lightest shade an animation may use, so the text on top stays readable. */
  low: Rgb
  base: Rgb
  high: Rgb
  text: Rgb
}

export const INK: Rgb = [20, 23, 26]
const WHITE: Rgb = [255, 255, 255]

export const SHADES: Record<ColorId, Shades> = {
  yellow: {label: 'Yellow', low: [196, 134, 6], base: [255, 194, 26], high: [255, 232, 140], text: INK},
  blue: {label: 'Blue', low: [12, 34, 128], base: [30, 76, 235], high: [56, 108, 255], text: WHITE},
  green: {label: 'Green', low: [12, 142, 88], base: [22, 194, 122], high: [140, 240, 196], text: INK},
  pink: {label: 'Pink', low: [212, 82, 138], base: [255, 122, 176], high: [255, 196, 220], text: INK},
  red: {label: 'Red', low: [112, 8, 8], base: [200, 28, 22], high: [222, 54, 44], text: WHITE},
  orange: {label: 'Orange', low: [214, 94, 14], base: [255, 138, 40], high: [255, 204, 150], text: INK},
  purple: {label: 'Purple', low: [52, 20, 110], base: [110, 52, 206], high: [140, 84, 236], text: WHITE},
  teal: {label: 'Teal', low: [10, 138, 150], base: [36, 196, 208], high: [160, 238, 242], text: INK}
}

/** Animations pick from a fixed number of colors, so any two themes can blend. */
export const THEME_COLORS = 8

export type Theme = {
  background: Rgb
  colors: Rgb[]
  sky: [Rgb, Rgb]
  peak: Rgb
  /** Whether overlapping light may add up to white. Off when text has to stay readable. */
  glow: boolean
}

const fill = (colors: Rgb[]): Rgb[] => Array.from({length: THEME_COLORS}, (_, i) => colors[i % colors.length]!)

export const outcomeTheme = (color: ColorId): Theme => {
  const {low, base, high} = SHADES[color]
  return {background: low, colors: fill([base, high]), sky: [low, base], peak: high, glow: false}
}

export const DIMMED: Theme = {
  background: [3, 3, 4],
  colors: fill([[74, 75, 78], [40, 41, 44], [60, 61, 64], [88, 89, 92]]),
  sky: [[8, 8, 9], [18, 18, 20]],
  peak: [104, 105, 108],
  glow: false
}

/** Theme while waiting: the colors of every possible outcome on a dark background. */
export const idleTheme = (outcomes: readonly Outcome[]): Theme => {
  const ids = [...new Set(outcomes.map(o => o.color))]
  const single = ids.length === 1 ? SHADES[ids[0]!] : null
  if (!single) {
    const colors = (ids.length ? ids : COLOR_IDS.slice(0, 4)).map(id => SHADES[id].base)
    return {background: [11, 14, 26], colors: fill(colors), sky: [[11, 22, 80], [58, 15, 61]], peak: WHITE, glow: true}
  }
  const shade = (color: Rgb, amount: number): Rgb => color.map(v => v * amount) as Rgb
  return {
    background: shade(single.base, 0.08),
    colors: fill([single.base, shade(single.base, 0.55), single.high, shade(single.base, 0.75)]),
    sky: [shade(single.base, 0.18), shade(single.base, 0.4)],
    peak: WHITE,
    glow: true
  }
}

const blendRgb = (from: Rgb, to: Rgb, amount: number): Rgb => from.map((v, i) => v + (to[i]! - v) * amount) as Rgb

/** Moves one theme part of the way to another. */
export const blendTheme = (from: Theme, to: Theme, amount: number): Theme => ({
  background: blendRgb(from.background, to.background, amount),
  colors: from.colors.map((color, i) => blendRgb(color, to.colors[i]!, amount)),
  sky: [blendRgb(from.sky[0], to.sky[0], amount), blendRgb(from.sky[1], to.sky[1], amount)],
  peak: blendRgb(from.peak, to.peak, amount),
  glow: to.glow
})

export const css = (color: Rgb, alpha = 1): string => `rgba(${color.map(Math.round).join(',')},${alpha})`
