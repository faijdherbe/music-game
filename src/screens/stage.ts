import {calmView, phaseAt, tapsCountAtOnce, viewAt, type Phase, type Role, type StageView} from '../domain/room.ts'
import type {AnimationId, Outcome, RoomState} from '../domain/types.ts'
import {motion} from '../visuals/motion.ts'
import {css, DIMMED, idleTheme, outcomeTheme, SHADES} from '../visuals/palette.ts'
import {Visualizer, type Look} from '../visuals/visualizer.ts'
import {fitText, h, type Screen} from './dom.ts'
import {motionToggle} from './motionToggle.ts'
import {listenForPress} from './press.ts'
import {keepAwake} from './wakeLock.ts'

/** While waiting, the animations of all outcomes take turns. */
export const IDLE_ANIMATION_MS = 8000

export const idleAnimation = (outcomes: readonly Outcome[], now: number): AnimationId => outcomes[Math.floor(now / IDLE_ANIMATION_MS) % outcomes.length]!.animation

type Options = {
  role: Role
  selfId: string
  state: () => RoomState
  /** The time on the host clock. */
  now: () => number
  /** Called with the local time of the tap. Returns whether the tap counted. */
  onTap: (pressedAt: number, phase: Phase) => boolean
  controls?: HTMLElement[]
  onPhase?: (phase: Phase) => void
}

const HINTS: Record<Role, Partial<Record<Phase, string>>> = {
  host: {starting: 'Get ready', result: 'Tap for the next round'},
  player: {lobby: 'You are in. Waiting for the host to start. Hold the screen for settings.', starting: 'Get ready', ready: 'Tap when you know it'}
}

/** The full-screen play area. The whole screen is the button. */
export const createStage = ({role, selfId, state, now, onTap, controls = [], onPhase}: Options): Screen => {
  const viewNow = (): StageView => {
    const view = viewAt(state(), now(), role, selfId)
    return motion().calm ? calmView(view) : view
  }
  const lookNow = (): Look => {
    const current = state()
    const view = viewNow()
    if (view.outcome) return {animation: view.outcome.animation, theme: outcomeTheme(view.outcome.color), fadeMs: 200}
    const animation = motion().calm ? current.outcomes[0]!.animation : idleAnimation(current.outcomes, now())
    return {animation, theme: view.mode === 'dimmed' ? DIMMED : idleTheme(current.outcomes), fadeMs: 600}
  }

  const visualizer = new Visualizer(lookNow(), {now})
  const winner = h('div', {class: 'winner'})
  const label = h('div', {class: 'outcome-label'})
  const hint = h('div', {class: 'hint'})
  const announcer = h('div', {class: 'visually-hidden', aria: {live: 'assertive'}})
  const tap = h('button', {class: 'tap', type: 'button', aria: {label: 'Buzzer'}})
  const element = h('div', {class: 'stage', data: {role}}, visualizer.canvas, label, winner, hint, tap, ...controls, announcer)

  const ripple = (x: number, y: number): void => {
    const circle = h('span', {class: 'ripple', on: {animationend: () => circle.remove()}})
    circle.style.left = `${x}px`
    circle.style.top = `${y}px`
    element.insertBefore(circle, tap)
  }

  const settings: HTMLDivElement = h('div', {class: 'overlay', hidden: true},
    h('div', {class: 'overlay-card', role: 'dialog', aria: {label: 'Settings'}},
      h('p', {class: 'join-title'}, 'Settings'), motionToggle(),
      h('button', {class: 'button', type: 'button', on: {click: () => (settings.hidden = true)}}, 'Close')))
  element.append(settings)
  const openSettings = (): void => {
    if (tapsCountAtOnce(role, phaseAt(state(), now()))) return
    settings.hidden = false
  }

  const stopPress = listenForPress(tap, {
    isInstant: () => tapsCountAtOnce(role, phaseAt(state(), now())),
    onTap: event => {
      // The event can reach us late when the device is busy. Use the moment of the touch itself.
      const delay = Math.max(0, Math.min(250, performance.now() - event.timeStamp))
      if (onTap(Date.now() - delay, phaseAt(state(), now()))) ripple(event.clientX, event.clientY)
    },
    onHold: openSettings
  })
  tap.addEventListener('keydown', event => {
    if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return
    event.preventDefault()
    if (onTap(Date.now(), phaseAt(state(), now()))) ripple(element.clientWidth / 2, element.clientHeight / 2)
  })
  element.addEventListener('contextmenu', event => {
    event.preventDefault()
    openSettings()
  })

  let shown = ''
  let lastPhase: Phase | null = null
  let frame = 0
  const resizeLabel = (): void => fitText(label, Math.min(element.clientWidth * 0.3, element.clientHeight * 0.32, 260) * (element.dataset.mode === 'reveal' ? 0.7 : 1))

  const update = (): void => {
    frame = requestAnimationFrame(update)
    const current = state()
    const time = now()
    const phase = phaseAt(current, time)
    const view = viewNow()
    visualizer.show(lookNow())
    if (phase !== lastPhase) {
      lastPhase = phase
      element.dataset.phase = phase
      hint.textContent = HINTS[role][phase] ?? ''
      hint.hidden = !hint.textContent
      // The settings never stand in the way of an open round.
      if (tapsCountAtOnce(role, phase)) settings.hidden = true
      onPhase?.(phase)
    }
    const key = `${view.mode}|${view.outcome?.id ?? ''}|${view.winnerName ?? ''}|${current.round?.readyAt ?? ''}`
    if (key === shown) return
    shown = key
    element.dataset.mode = view.mode
    element.dataset.outcome = view.outcome?.label ?? ''
    label.textContent = view.outcome?.label ?? (view.mode === 'reveal' ? 'Drawing...' : '')
    label.style.color = view.outcome ? css(SHADES[view.outcome.color].text) : '#fff'
    winner.textContent = view.winnerName ?? ''
    winner.hidden = !view.winnerName
    resizeLabel()
    if (view.mode === 'result') announcer.textContent = [view.winnerName, view.outcome?.label].filter(Boolean).join(': ')
    else if (view.mode === 'idle') announcer.textContent = ''
  }

  const observer = new ResizeObserver(resizeLabel)
  observer.observe(element)
  const releaseScreen = keepAwake()
  frame = requestAnimationFrame(update)

  return {
    element,
    destroy: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      stopPress()
      releaseScreen()
      visualizer.destroy()
    }
  }
}
