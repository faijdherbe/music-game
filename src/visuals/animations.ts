import type {AnimationId} from '../domain/types.ts'
import {css, type Rgb, type Theme} from './palette.ts'

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, theme: Theme) => void

export type Animation = {
  label: string
  /** Draws every pixel separately, so it runs on a small canvas that is scaled up. */
  perPixel: boolean
  draw: Draw
}

/** The diagonal of the phone screen the animations were designed on. */
const BASE_DIAGONAL = 930
const TAU = Math.PI * 2

/** Repeatable random number between 0 and 1. */
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}

const pick = (theme: Theme, index: number): Rgb => theme.colors[((index % theme.colors.length) + theme.colors.length) % theme.colors.length]!

const clear = (ctx: CanvasRenderingContext2D, width: number, height: number, theme: Theme): void => {
  ctx.fillStyle = css(theme.background)
  ctx.fillRect(0, 0, width, height)
}

const smooth = (value: number): number => value * value * (3 - 2 * value)

const plasma: Draw = (ctx, width, height, time, theme) => {
  const image = ctx.createImageData(width, height)
  const {data} = image
  const {background} = theme
  const count = theme.colors.length
  const size = Math.min(width, height * 0.7)
  const centerX = width * (0.5 + 0.16 * Math.sin(time * 0.31))
  const centerY = height * (0.4 + 0.1 * Math.cos(time * 0.23))
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x - centerX) / size
      const dy = (y - centerY) / size
      const radius = Math.sqrt(dx * dx + dy * dy) + 0.03
      const wave = Math.sin(Math.atan2(dy, dx) * 3 + Math.log(radius) * 4 - time * 0.7) + Math.sin(dx * 5 + time * 0.5) * 0.6 + Math.sin(dy * 4 - time * 0.4) * 0.6
      const light = (0.5 + 0.5 * Math.sin(wave * 2.6 + radius * 3 - time * 0.5)) ** 1.6 * Math.min(1, radius * 3.2)
      const position = (((wave * 0.5 + radius * 0.9 + time * 0.06) % count) + count) % count
      const index = Math.floor(position) % count
      const mix = smooth(position - Math.floor(position))
      const from = theme.colors[index]!
      const to = theme.colors[(index + 1) % count]!
      for (let c = 0; c < 3; c++) data[n + c] = background[c]! + (from[c]! + (to[c]! - from[c]!) * mix - background[c]!) * light
      data[n + 3] = 255
      n += 4
    }
  }
  ctx.putImageData(image, 0, 0)
}

const lava: Draw = (ctx, width, height, time, theme) => {
  const image = ctx.createImageData(width, height)
  const {data} = image
  const {background} = theme
  const size = Math.sqrt(width * height) * 0.68
  const blobs = Array.from({length: 7}, (_, i) => ({
    x: width * (0.5 + 0.36 * Math.sin(time * (0.21 + i * 0.03) + i * 2.1)),
    y: height * (0.5 + 0.46 * Math.sin(time * (0.17 + i * 0.025) + i * 1.3)),
    strength: (size * (0.15 + 0.07 * hash(i))) ** 2,
    color: pick(theme, i)
  }))
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let field = 0
      let total = 0
      let r = 0
      let g = 0
      let b = 0
      for (const blob of blobs) {
        const pull = blob.strength / ((x - blob.x) ** 2 + (y - blob.y) ** 2 + 1)
        const weight = pull * pull
        field += pull
        total += weight
        r += blob.color[0] * weight
        g += blob.color[1] * weight
        b += blob.color[2] * weight
      }
      const mix = smooth(Math.max(0, Math.min(1, (field - 0.82) / 0.3)))
      data[n] = background[0] + (r / total - background[0]) * mix
      data[n + 1] = background[1] + (g / total - background[1]) * mix
      data[n + 2] = background[2] + (b / total - background[2]) * mix
      data[n + 3] = 255
      n += 4
    }
  }
  ctx.putImageData(image, 0, 0)
}

const spectrum: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  const beat = (1 - ((time * 1.9) % 1)) ** 2
  const columns = Math.max(4, Math.round(width / 30))
  const columnWidth = width / columns
  for (let i = 0; i < columns; i++) {
    const level = 0.42 + 0.24 * Math.sin(time * 2.1 + i * 0.9) + 0.18 * Math.sin(time * 3.3 - i * 1.7) + beat * 0.3 * (1 - i / (columns - 1))
    const blocks = Math.max(2, Math.round(level * 27))
    for (let j = 0; j < blocks; j++) {
      ctx.fillStyle = css(pick(theme, j < 9 ? 1 : j < 17 ? 2 : j < 23 ? 0 : 3))
      ctx.fillRect(i * columnWidth + 3, height - 20 - j * 20, columnWidth - 6, 14)
    }
    ctx.fillStyle = css(theme.peak)
    ctx.fillRect(i * columnWidth + 3, height - 20 - (blocks + 1.6 + Math.sin(time + i)) * 20, columnWidth - 6, 5)
  }
  ctx.lineJoin = 'round'
  ctx.lineWidth = 5
  for (const [layer, color] of [3, 0].entries()) {
    ctx.strokeStyle = css(pick(theme, color))
    ctx.beginPath()
    for (let x = 0; x <= width; x += 4) {
      const y = 150 + Math.sin((x / width) * Math.PI) * (Math.sin(x * 0.045 + time * 4 + layer) * 44 + Math.sin(x * 0.11 - time * 5.2) * 24 * (0.5 + beat))
      if (x) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.stroke()
  }
}

const karaoke: Draw = (ctx, width, height, time, theme) => {
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, css(theme.sky[0]))
  sky.addColorStop(1, css(theme.sky[1]))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = theme.glow ? 'lighter' : 'source-over'
  const spread = 105 * Math.max(1, width / 520)
  for (let i = 0; i < 4; i++) {
    const x = width * (0.1 + i * 0.27)
    const angle = Math.sin(time * 0.45 + i * 1.6) * 0.42
    const beam = ctx.createLinearGradient(x, 0, x + Math.sin(angle) * height, height)
    beam.addColorStop(0, css(pick(theme, i), 0.75))
    beam.addColorStop(1, css(pick(theme, i), 0))
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(x - 8, -10)
    ctx.lineTo(x + 8, -10)
    ctx.lineTo(x + Math.tan(angle) * height + spread, height)
    ctx.lineTo(x + Math.tan(angle) * height - spread, height)
    ctx.fill()
  }
  const bubbles = Math.round((width * height) / 12660)
  for (let i = 0; i < bubbles; i++) {
    const x = hash(i + 40) * width + Math.sin(time * 0.3 + i) * 34
    const y = height + 80 - ((hash(i + 80) * (height + 160) + time * (14 + (i % 5) * 6)) % (height + 160))
    ctx.fillStyle = css(pick(theme, i), (theme.glow ? 0.14 : 0.4) + 0.1 * Math.sin(time * 0.8 + i))
    ctx.beginPath()
    ctx.arc(x, y, 12 + ((i * 37) % 50), 0, TAU)
    ctx.fill()
  }
}

const tunnel: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  const count = 16
  const scale = Math.max(1, Math.hypot(width, height) / BASE_DIAGONAL)
  const rings = Array.from({length: count}, (_, i) => ({i, near: (i / count + time * 0.09) % 1})).sort((a, b) => b.near - a.near)
  for (const {i, near} of rings) {
    const radius = 10 * 90 ** near * scale
    const x = width / 2 + Math.sin(time * 0.5) * 60 * (1 - near)
    const y = height * 0.45 + Math.cos(time * 0.4) * 90 * (1 - near)
    ctx.fillStyle = css(i % 2 ? pick(theme, (i - 1) / 2) : theme.background)
    ctx.beginPath()
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * TAU + time * 0.12 + near * 1.4
      ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    }
    ctx.fill()
  }
}

const stars: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  const diagonal = Math.hypot(width, height)
  ctx.translate(width / 2 + Math.sin(time * 0.3) * 40, height * 0.45)
  ctx.lineCap = 'round'
  const count = Math.round((150 * diagonal) / BASE_DIAGONAL)
  for (let i = 0; i < count; i++) {
    const angle = hash(i) * TAU
    const near = (hash(i + 500) + time * (0.1 + 0.08 * hash(i + 900))) % 1
    const head = 14 + near ** 2 * 0.65 * diagonal
    const tail = head * (0.95 - near * 0.14)
    ctx.strokeStyle = css(pick(theme, i), Math.min(1, near * 4))
    ctx.lineWidth = 1.5 + near * 8
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * tail, Math.sin(angle) * tail)
    ctx.lineTo(Math.cos(angle) * head, Math.sin(angle) * head)
    ctx.stroke()
  }
}

const waves: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = css(i % 2 ? theme.background : pick(theme, i / 2))
    ctx.beginPath()
    ctx.moveTo(0, height)
    for (let x = 0; x <= width + 10; x += 10) {
      ctx.lineTo(x, height * (0.12 + i * 0.115) + Math.sin(x * 0.012 + time * (0.7 + i * 0.07) + i * 1.4) * 46 + Math.sin(x * 0.027 - time * 0.6 + i) * 16)
    }
    ctx.lineTo(width + 10, height)
    ctx.fill()
  }
}

const disco: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  const tile = 78
  const columns = Math.ceil(width / tile)
  const rows = Math.ceil(height / tile)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const wave = Math.sin(Math.hypot(x - (columns - 1) / 2, y - (rows - 1) / 2) * 0.9 - time * 1.3) + Math.sin(x * 1.3 + y * 0.7 + time * 0.7)
      ctx.fillStyle = css(pick(theme, x + y * 3 + Math.floor(hash(x + y * 5) * 4)), Math.max(0.1, Math.min(1, 0.45 + wave * 0.42)))
      ctx.beginPath()
      ctx.roundRect(x * tile + 4, y * tile - 3, tile - 8, tile - 8, 10)
      ctx.fill()
    }
  }
}

const diamond = (ctx: CanvasRenderingContext2D, from: number, middle: number, to: number, halfWidth: number): void => {
  ctx.beginPath()
  ctx.moveTo(from, 0)
  ctx.lineTo(middle, -halfWidth)
  ctx.lineTo(to, 0)
  ctx.lineTo(middle, halfWidth)
  ctx.fill()
}

const kaleido: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  ctx.translate(width / 2, height * 0.45)
  const scale = Math.max(1, Math.hypot(width, height) / BASE_DIAGONAL)
  for (const [layer, base] of [620, 470, 330, 210, 110].entries()) {
    const radius = base * scale * (1 + 0.1 * Math.sin(time * 0.7 + layer))
    const thickness = 0.2 + 0.07 * Math.sin(time * 0.5 + layer * 2)
    const turn = time * 0.12 * (layer % 2 ? -1 : 1) + layer * 0.2
    for (let k = 0; k < 10; k++) {
      ctx.save()
      ctx.rotate(turn + (k / 10) * TAU)
      ctx.fillStyle = css(pick(theme, k % 2 ? layer : layer + 1))
      diamond(ctx, radius * 0.12, radius * 0.58, radius, radius * thickness)
      ctx.fillStyle = css(theme.background)
      diamond(ctx, radius * 0.36, radius * 0.6, radius * 0.8, radius * thickness * 0.5)
      ctx.restore()
    }
  }
}

const fireworks: Draw = (ctx, width, height, time, theme) => {
  clear(ctx, width, height, theme)
  ctx.lineCap = 'round'
  const spread = (progress: number): number => 1 - (1 - progress) ** 3
  for (let i = 0; i < 8; i++) {
    const clock = time / 3.6 + i / 8
    const burst = (Math.floor(clock) * 8 + i) % 9973
    const age = clock % 1
    const x = width * (0.12 + 0.76 * hash(burst))
    const y = height * (0.1 + 0.72 * hash(burst + 300)) + age * age * 70
    // Fades in instead of flashing.
    ctx.strokeStyle = css(pick(theme, burst), Math.min(1, age * 10) * Math.min(1, (1 - age) * 1.8))
    for (const ring of [1, 0.55]) {
      const reach = (150 + 70 * hash(burst + 700)) * ring
      const head = spread(age) * reach
      const tail = spread(Math.max(0, age - 0.09)) * reach
      ctx.lineWidth = (ring === 1 ? 8 : 5) * (1 - age * 0.6)
      for (let k = 0; k < 16; k++) {
        const angle = ((k + (ring === 1 ? 0 : 0.5)) / 16) * TAU
        ctx.beginPath()
        ctx.moveTo(x + Math.cos(angle) * tail, y + Math.sin(angle) * tail)
        ctx.lineTo(x + Math.cos(angle) * head, y + Math.sin(angle) * head)
        ctx.stroke()
      }
    }
  }
}

export const ANIMATIONS: Record<AnimationId, Animation> = {
  plasma: {label: 'Plasma', perPixel: true, draw: plasma},
  spectrum: {label: 'Spectrum', perPixel: false, draw: spectrum},
  karaoke: {label: 'Karaoke', perPixel: false, draw: karaoke},
  tunnel: {label: 'Tunnel', perPixel: false, draw: tunnel},
  stars: {label: 'Stars', perPixel: false, draw: stars},
  lava: {label: 'Lava', perPixel: true, draw: lava},
  waves: {label: 'Waves', perPixel: false, draw: waves},
  disco: {label: 'Disco', perPixel: false, draw: disco},
  kaleido: {label: 'Kaleido', perPixel: false, draw: kaleido},
  fireworks: {label: 'Fireworks', perPixel: false, draw: fireworks}
}
