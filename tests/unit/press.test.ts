// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {HOLD_MS, listenForPress} from '../../src/screens/press.ts'

const setup = (instant = false) => {
  const element = document.createElement('button')
  const onTap = vi.fn()
  const onHold = vi.fn()
  const stop = listenForPress(element, {isInstant: () => instant, onTap, onHold})
  const send = (type: string, init: PointerEventInit = {}): void => void element.dispatchEvent(new PointerEvent(type, {isPrimary: true, button: 0, ...init}))
  return {send, onTap, onHold, stop}
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('listenForPress', () => {
  it('counts a touch at once during an open round, and never as a hold', () => {
    const {send, onTap, onHold} = setup(true)
    send('pointerdown')
    expect(onTap).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(HOLD_MS * 2)
    send('pointerup')
    expect(onTap).toHaveBeenCalledOnce()
    expect(onHold).not.toHaveBeenCalled()
  })

  it('counts a short press on release', () => {
    const {send, onTap, onHold} = setup()
    send('pointerdown')
    expect(onTap).not.toHaveBeenCalled()
    send('pointerup')
    vi.advanceTimersByTime(HOLD_MS)
    expect(onTap).toHaveBeenCalledOnce()
    expect(onHold).not.toHaveBeenCalled()
  })

  it('recognizes a long press, without a tap', () => {
    const {send, onTap, onHold} = setup()
    send('pointerdown')
    vi.advanceTimersByTime(HOLD_MS)
    send('pointerup')
    expect(onHold).toHaveBeenCalledOnce()
    expect(onTap).not.toHaveBeenCalled()
  })

  it.each([['pointermove', {clientX: 40}], ['pointercancel', {}], ['pointerleave', {}]])('gives up after %s', (type, init) => {
    const {send, onTap, onHold} = setup()
    send('pointerdown')
    send(type, init)
    vi.advanceTimersByTime(HOLD_MS)
    send('pointerup')
    expect(onHold).not.toHaveBeenCalled()
    expect(onTap).not.toHaveBeenCalled()
  })

  it('ignores other buttons and extra fingers, and stops when asked', () => {
    const {send, onTap, stop} = setup(true)
    send('pointerdown', {button: 2})
    send('pointerdown', {isPrimary: false})
    stop()
    send('pointerdown')
    expect(onTap).not.toHaveBeenCalled()
  })
})
