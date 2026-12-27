export const SOUND_IDS = ['buzzer', 'bell', 'arcade', 'fanfare'] as const
export type SoundId = (typeof SOUND_IDS)[number]

export const SOUND_LABELS: Record<SoundId, string> = {
  buzzer: 'Classic buzzer',
  bell: 'Double bell',
  arcade: 'Arcade rise',
  fanfare: 'Fanfare'
}

const TAU = Math.PI * 2
const PEAK = 0.85
/** Harmonics above this are left out, so low sample rates do not distort. */
const MAX_FREQUENCY = 16_000

type Wave = (time: number) => number

const harmonics = (frequency: number, step: 1 | 2, rate: number): Wave => {
  const numbers: number[] = []
  for (let k = 1; k <= 25 && frequency * k < Math.min(MAX_FREQUENCY, rate / 2); k += step) numbers.push(k)
  return time => numbers.reduce((sum, k) => sum + Math.sin(TAU * frequency * k * time) / k, 0)
}
const square = (frequency: number, rate: number): Wave => harmonics(frequency, 2, rate)
const saw = (frequency: number, rate: number): Wave => harmonics(frequency, 1, rate)

/** Fades in and out, so a sound never starts or ends with a click. */
const envelope = (time: number, duration: number, attack: number, release: number): number => Math.min(1, time / attack) * Math.max(0, Math.min(1, (duration - time) / release))

type Recipe = {duration: number; wave: (rate: number) => Wave}

const RECIPES: Record<SoundId, Recipe> = {
  // Two low tones that are slightly out of tune with each other.
  buzzer: {
    duration: 0.65,
    wave: rate => {
      const [low, detuned, upper] = [square(147, rate), square(151, rate), saw(294, rate)]
      return time => (low(time) + detuned(time) + 0.3 * upper(time)) * envelope(time, 0.65, 0.004, 0.06)
    }
  },
  // Overtones that do not line up make it sound like metal.
  bell: {
    duration: 1.2,
    wave: () => {
      const partials = [[1, 1, 3.5], [2, 0.6, 5], [2.76, 0.5, 7], [5.4, 0.35, 12]] as const
      const strike: Wave = time => (time < 0 ? 0 : Math.min(1, time / 0.002) * partials.reduce((sum, [ratio, level, decay]) => sum + level * Math.sin(TAU * 988 * ratio * time) * Math.exp(-time * decay), 0))
      return time => (strike(time) + 1.1 * strike(time - 0.14)) * envelope(time, 1.2, 0.001, 0.2)
    }
  },
  // Four quick notes going up. The last one rings on.
  arcade: {
    duration: 0.545,
    wave: rate => {
      const notes = [523.25, 659.25, 783.99, 1046.5].map(frequency => square(frequency, rate))
      return time => {
        const index = Math.min(3, Math.floor(time / 0.075))
        const local = time - index * 0.075
        return notes[index]!(local) * (index < 3 ? envelope(local, 0.075, 0.002, 0.01) : envelope(local, 0.32, 0.002, 0.22))
      }
    }
  },
  // A major chord that slides up into place.
  fanfare: {
    duration: 0.7,
    wave: rate => {
      const voices = [349.23, 440, 523.25].flatMap(frequency => [saw(frequency, rate), saw(frequency * 1.006, rate)])
      return time => {
        const bent = time - 0.012 * Math.exp(-time * 40)
        return voices.reduce((sum, voice) => sum + voice(bent), 0) * envelope(time, 0.7, 0.012, 0.3)
      }
    }
  }
}

/** Scales samples so the loudest one reaches the same level for every sound. */
export const normalize = (samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> => {
  const loudest = samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)
  return loudest === 0 ? samples : samples.map(value => (value / loudest) * PEAK)
}

/** Calculates a built-in sound. No audio files needed. */
export const synthesize = (id: SoundId, rate: number): Float32Array<ArrayBuffer> => {
  const {duration, wave} = RECIPES[id]
  const at = wave(rate)
  return normalize(Float32Array.from({length: Math.round(duration * rate)}, (_, i) => at(i / rate)))
}
