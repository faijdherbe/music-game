import type {AnimationId} from '../domain/types.ts'
import {ANIMATIONS} from './animations.ts'
import {motion} from './motion.ts'
import {blendTheme, type Theme} from './palette.ts'

/** Pixels calculated per frame by the per-pixel animations, on every screen size. */
const SMALL_CANVAS_PIXELS = 13_180
const MAX_CANVAS_PIXELS = 1_600_000
const COLOR_FADE_MS = 110
const STILL_TIME = 9

export type Look = {
  animation: AnimationId
  theme: Theme
  /** Duration of the cross-fade when the animation changes. */
  fadeMs: number
}

type Options = {
  /** Time in milliseconds. Screens that share a clock show the same frame. */
  now?: () => number
  /** Width the animation is drawn for, whatever the size on screen. Used for thumbnails. */
  designWidth?: number
  fps?: number
}

/**
 * Draws one animation on a canvas, and blends smoothly to the next color and animation.
 * Shows a still image when animations are off.
 */
export class Visualizer {
  readonly canvas = document.createElement('canvas')

  private readonly layers = new Map<AnimationId, HTMLCanvasElement>()
  private readonly motion = motion()
  private readonly stopListening: () => void
  private readonly resizeObserver = new ResizeObserver(() => this.resize())
  private readonly visibility = new IntersectionObserver(entries => {
    this.visible = entries.at(-1)?.isIntersecting ?? true
    this.schedule()
  })
  private readonly now: () => number
  private readonly designWidth: number | null
  private readonly interval: number

  private look: Look
  private theme: Theme
  private leaving: AnimationId | null = null
  private changedAt = -Infinity
  private lastFrame = 0
  private frame = 0
  private visible = true
  private running = true
  private width = 0
  private height = 0

  constructor(look: Look, {now = Date.now, designWidth, fps = 30}: Options = {}) {
    this.look = look
    this.theme = look.theme
    this.now = now
    this.designWidth = designWidth ?? null
    this.interval = 1000 / fps - 4
    this.canvas.setAttribute('aria-hidden', 'true')
    this.resizeObserver.observe(this.canvas)
    this.visibility.observe(this.canvas)
    this.stopListening = this.motion.onChange(this.schedule)
    this.schedule()
  }

  show(look: Look): void {
    // Without animations there is no loop, so only draw when there is something new to see.
    const redraw = this.motion.calm && JSON.stringify(look) !== JSON.stringify(this.look)
    if (look.animation !== this.look.animation) {
      this.leaving = this.look.animation
      this.changedAt = performance.now()
    }
    this.look = look
    this.canvas.dataset.animation = look.animation
    if (redraw) this.schedule()
  }

  destroy(): void {
    this.running = false
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.visibility.disconnect()
    this.stopListening()
  }

  private readonly schedule = (): void => {
    cancelAnimationFrame(this.frame)
    if (this.running && this.visible) this.frame = requestAnimationFrame(this.tick)
  }

  private readonly tick = (time: number): void => {
    if (this.motion.calm) {
      this.theme = this.look.theme
      this.leaving = null
      this.draw(STILL_TIME, time)
      return
    }
    this.frame = requestAnimationFrame(this.tick)
    const elapsed = time - this.lastFrame
    if (elapsed < this.interval) return
    this.lastFrame = time
    this.theme = blendTheme(this.theme, this.look.theme, 1 - Math.exp(-Math.min(elapsed, 100) / COLOR_FADE_MS))
    this.draw((this.now() / 1000) % 86_400, time)
  }

  private resize(): void {
    const {clientWidth, clientHeight} = this.canvas
    if (!clientWidth || !clientHeight) return
    this.width = this.designWidth ?? clientWidth
    this.height = Math.round((clientHeight / clientWidth) * this.width)
    const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_CANVAS_PIXELS / (clientWidth * clientHeight)))
    this.canvas.width = Math.round(clientWidth * density)
    this.canvas.height = Math.round(clientHeight * density)
    this.layers.clear()
    this.draw(this.motion.calm ? STILL_TIME : (this.now() / 1000) % 86_400, performance.now())
  }

  private draw(time: number, frameTime: number): void {
    const ctx = this.canvas.getContext('2d')
    if (!ctx || !this.width) return
    this.paint(ctx, this.look.animation, time, 1)
    if (!this.leaving) return
    const progress = (frameTime - this.changedAt) / this.look.fadeMs
    if (progress < 1) this.paint(ctx, this.leaving, time, 1 - Math.max(0, progress))
    else this.leaving = null
  }

  private paint(ctx: CanvasRenderingContext2D, id: AnimationId, time: number, alpha: number): void {
    const {perPixel, draw} = ANIMATIONS[id]
    const {width: canvasWidth, height: canvasHeight} = this.canvas
    if (!perPixel && alpha === 1) {
      ctx.save()
      ctx.scale(canvasWidth / this.width, canvasHeight / this.height)
      draw(ctx, this.width, this.height, time, this.theme)
      ctx.restore()
      return
    }
    const shrink = perPixel ? Math.sqrt((this.width * this.height) / SMALL_CANVAS_PIXELS) : 1
    let layer = this.layers.get(id)
    if (!layer) {
      layer = document.createElement('canvas')
      layer.width = Math.max(1, Math.round(this.width / shrink))
      layer.height = Math.max(1, Math.round(this.height / shrink))
      this.layers.set(id, layer)
    }
    const layerCtx = layer.getContext('2d')
    if (!layerCtx) return
    layerCtx.save()
    draw(layerCtx, layer.width, layer.height, time, this.theme)
    layerCtx.restore()
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(layer, 0, 0, canvasWidth, canvasHeight)
    ctx.restore()
  }
}
