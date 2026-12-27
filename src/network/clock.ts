type Sample = {roundTrip: number; offset: number}

/**
 * Estimates the difference with the host clock.
 * The sample with the shortest round trip has the smallest possible error, so that one is used.
 */
export class HostClock {
  private samples: Sample[] = []

  constructor(private readonly keep = 12) {}

  add(sentAt: number, hostTime: number, receivedAt: number): void {
    const roundTrip = receivedAt - sentAt
    if (!Number.isFinite(hostTime) || roundTrip < 0) return
    this.samples = [...this.samples, {roundTrip, offset: hostTime - (sentAt + receivedAt) / 2}].slice(-this.keep)
  }

  /** Forgets old samples, for example after the device has been asleep. */
  reset(): void {
    this.samples = []
  }

  get synced(): boolean {
    return this.samples.length > 0
  }

  toHostTime(local: number): number {
    const best = this.samples.reduce<Sample | null>((a, b) => (a && a.roundTrip <= b.roundTrip ? a : b), null)
    return local + (best?.offset ?? 0)
  }
}
