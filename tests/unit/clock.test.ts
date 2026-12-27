import {describe, expect, it} from 'vitest'
import {HostClock} from '../../src/network/clock.ts'

describe('HostClock', () => {
  it('changes nothing before the first measurement', () => {
    const clock = new HostClock()
    expect(clock.synced).toBe(false)
    expect(clock.toHostTime(500)).toBe(500)
  })

  it('corrects for a clock that runs behind', () => {
    const clock = new HostClock()
    clock.add(1000, 6010, 1020)
    expect(clock.synced).toBe(true)
    expect(clock.toHostTime(2000)).toBe(7000)
  })

  it('trusts the measurement with the shortest round trip', () => {
    const clock = new HostClock()
    clock.add(0, 5400, 500)
    clock.add(1000, 6005, 1010)
    clock.add(2000, 7390, 2400)
    expect(clock.toHostTime(0)).toBe(5000)
  })

  it('forgets old measurements', () => {
    const clock = new HostClock(2)
    clock.add(0, 100, 0)
    clock.add(0, 200, 10)
    clock.add(0, 205, 10)
    expect(clock.toHostTime(0)).not.toBe(100)
    clock.reset()
    expect(clock.synced).toBe(false)
  })

  it('ignores impossible measurements', () => {
    const clock = new HostClock()
    clock.add(100, 50, 0)
    clock.add(0, NaN, 10)
    expect(clock.synced).toBe(false)
  })
})
