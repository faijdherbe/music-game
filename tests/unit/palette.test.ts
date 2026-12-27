import {describe, expect, it} from 'vitest'
import {ANIMATION_IDS, COLOR_IDS} from '../../src/domain/types.ts'
import {ANIMATIONS} from '../../src/visuals/animations.ts'
import {blendTheme, DIMMED, idleTheme, outcomeTheme, SHADES, THEME_COLORS, type Rgb} from '../../src/visuals/palette.ts'

const luminance = (color: Rgb): number => {
  const [r, g, b] = color.map(value => {
    const v = value / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: Rgb, b: Rgb): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

describe('palette', () => {
  it.each(COLOR_IDS)('keeps the large text readable on every shade of %s', id => {
    const {low, base, high, text} = SHADES[id]
    for (const shade of [low, base, high]) expect(contrast(shade, text)).toBeGreaterThanOrEqual(4)
  })

  it('gives every theme the same number of colors, so they can blend', () => {
    const themes = [DIMMED, idleTheme([]), idleTheme([{id: 'a', label: 'A', color: 'red', animation: 'lava'}]), ...COLOR_IDS.map(outcomeTheme)]
    for (const theme of themes) expect(theme.colors).toHaveLength(THEME_COLORS)
  })

  it('blends from one theme to another', () => {
    const from = outcomeTheme('yellow')
    const to = outcomeTheme('blue')
    expect(blendTheme(from, to, 0).colors).toEqual(from.colors)
    expect(blendTheme(from, to, 1).colors).toEqual(to.colors)
  })

  it('shows the colors of all outcomes while waiting', () => {
    const theme = idleTheme(COLOR_IDS.slice(0, 5).map(color => ({id: color, label: color, color, animation: 'lava'})))
    for (const color of COLOR_IDS.slice(0, 5)) expect(theme.colors).toContainEqual(SHADES[color].base)
  })
})

describe('animations', () => {
  it('has ten animations with their own name', () => {
    expect(ANIMATION_IDS).toHaveLength(10)
    expect(new Set(ANIMATION_IDS.map(id => ANIMATIONS[id].label)).size).toBe(10)
  })
})
