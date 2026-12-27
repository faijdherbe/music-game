import {describe, expect, it, vi} from 'vitest'
import {MotionSetting} from '../../src/visuals/motion.ts'

const setup = (matches: boolean, stored: boolean | null = null) => {
  const system = {matches, addEventListener: vi.fn()}
  let value = stored
  const setting = new MotionSetting(system, {read: () => value, write: calm => (value = calm)})
  const systemChanges = (next: boolean): void => {
    system.matches = next
    system.addEventListener.mock.calls[0]![1]()
  }
  return {setting, systemChanges}
}

describe('MotionSetting', () => {
  it.each([true, false])('follows the system without a choice (%s)', matches => expect(setup(matches).setting.calm).toBe(matches))

  it('lets a choice win over the system, in both directions', () => {
    expect(setup(false, true).setting.calm).toBe(true)
    expect(setup(true, false).setting.calm).toBe(false)
  })

  it('tells listeners about a choice and about a system change', () => {
    const {setting, systemChanges} = setup(false)
    const listener = vi.fn()
    const stop = setting.onChange(listener)
    systemChanges(true)
    expect(setting.calm).toBe(true)
    setting.set(false)
    expect(setting.calm).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    stop()
    setting.set(true)
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
