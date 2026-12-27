import {beforeEach, describe, expect, it, vi} from 'vitest'
import {MAX_CLIP_SECONDS, MAX_UPLOAD_BYTES, prepareClip, type Clip} from '../../src/audio/clip.ts'
import type {ClipStore} from '../../src/audio/clipStore.ts'
import {SOUND_IDS, SOUND_LABELS, synthesize} from '../../src/audio/synth.ts'
import {DEFAULT_SOUND, WinnerSound, type SoundChoice} from '../../src/audio/winnerSound.ts'

const RATE = 8000
const peak = (samples: Float32Array): number => samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
const tone = (seconds: number, level = 0.5): Float32Array<ArrayBuffer> => Float32Array.from({length: seconds * RATE}, (_, i) => level * Math.sin(i * 0.7))
const silence = (seconds: number): Float32Array<ArrayBuffer> => new Float32Array(seconds * RATE)
const join = (...parts: Float32Array[]): Float32Array<ArrayBuffer> => Float32Array.from(parts.flatMap(part => [...part]))

describe('synthesize', () => {
  it.each(SOUND_IDS)('makes a short sound without clipping or clicks: %s', id => {
    const samples = synthesize(id, 44_100)
    expect(samples.length / 44_100).toBeGreaterThan(0.4)
    expect(samples.length / 44_100).toBeLessThan(1.5)
    expect(samples.every(Number.isFinite)).toBe(true)
    expect(peak(samples)).toBeCloseTo(0.85)
    expect(Math.abs(samples[0]!)).toBeLessThan(0.02)
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.02)
  })

  it('makes four different sounds with their own name', () => {
    expect(new Set(SOUND_IDS.map(id => synthesize(id, RATE).slice(0, 400).join())).size).toBe(4)
    expect(new Set(Object.values(SOUND_LABELS)).size).toBe(4)
  })
})

describe('prepareClip', () => {
  it('removes the silence around a sound', () => {
    const clip = prepareClip([join(silence(1), tone(0.5), silence(1))], RATE)!
    expect(clip.samples.length / RATE).toBeGreaterThan(0.45)
    expect(clip.samples.length / RATE).toBeLessThan(0.6)
  })

  it('cuts a long sound and fades it out', () => {
    const {samples} = prepareClip([tone(10)], RATE)!
    expect(samples.length).toBe(MAX_CLIP_SECONDS * RATE)
    expect(samples.at(-1)).toBeCloseTo(0)
  })

  it('makes a quiet sound as loud as the others', () => expect(peak(prepareClip([tone(1, 0.05)], RATE)!.samples)).toBeCloseTo(0.85))
  it('mixes stereo to one channel', () => expect(prepareClip([tone(1), silence(1)], RATE)!.samples.length).toBeGreaterThan(0))
  it('refuses silence and an empty sound', () => {
    expect(prepareClip([silence(1)], RATE)).toBeNull()
    expect(prepareClip([], RATE)).toBeNull()
  })
})

const setup = (saved: Clip | null = null) => {
  let choice: SoundChoice | null = null
  const played: Float32Array[] = []
  const store = {load: vi.fn(async () => saved), save: vi.fn(async (_: Clip | null) => {})} satisfies ClipStore
  const decode = vi.fn(async (_: ArrayBuffer) => ({numberOfChannels: 1, sampleRate: RATE, getChannelData: () => tone(1)}))
  const context = {
    state: 'suspended',
    sampleRate: RATE,
    destination: {},
    resume: vi.fn(async () => void (context.state = 'running')),
    decodeAudioData: decode,
    createBuffer: () => {
      const buffer = {samples: new Float32Array(), copyToChannel: (samples: Float32Array) => (buffer.samples = samples as never)}
      return buffer
    },
    createBufferSource: () => {
      const source = {buffer: null as {samples: Float32Array} | null, connect: () => {}, start: () => played.push(source.buffer!.samples), stop: vi.fn()}
      return source
    }
  }
  const sound = new WinnerSound({read: () => choice, write: value => (choice = value)}, store, () => context as unknown as AudioContext)
  return {sound, played, store, decode, context}
}
const file = new Blob(['sound'])

describe('WinnerSound', () => {
  let test: ReturnType<typeof setup>
  beforeEach(() => (test = setup()))

  it('plays the default sound, and wakes the audio first', async () => {
    expect(test.sound.choice).toBe(DEFAULT_SOUND)
    await test.sound.play()
    expect(test.context.resume).toHaveBeenCalledOnce()
    expect(test.played).toEqual([synthesize('arcade', RATE)])
  })

  it('plays the chosen sound, or nothing', async () => {
    test.sound.choose('bell')
    await test.sound.play()
    test.sound.choose('off')
    await test.sound.play()
    expect(test.played).toEqual([synthesize('bell', RATE)])
  })

  it('uses and saves an own sound', async () => {
    expect(await test.sound.useFile(file)).toBeNull()
    expect(test.sound.choice).toBe('own')
    expect(test.sound.hasOwn).toBe(true)
    expect(test.store.save).toHaveBeenCalledOnce()
    await test.sound.play()
    expect(test.played[0]).toEqual(prepareClip([tone(1)], RATE)!.samples)
  })

  it('plays the own sound of a previous visit', async () => {
    const samples = tone(0.2)
    test = setup({samples, rate: RATE})
    test.sound.choose('own')
    await test.sound.play()
    expect(test.played).toEqual([samples])
  })

  it('explains what is wrong with a file and keeps the current sound', async () => {
    test.decode.mockRejectedValueOnce(new Error('unknown format'))
    expect(await test.sound.useFile(file)).toBe('unreadable')
    test.decode.mockResolvedValueOnce({numberOfChannels: 1, sampleRate: RATE, getChannelData: () => silence(1)})
    expect(await test.sound.useFile(file)).toBe('silent')
    expect(await test.sound.useFile({size: MAX_UPLOAD_BYTES + 1} as Blob)).toBe('too-large')
    expect(test.sound.choice).toBe(DEFAULT_SOUND)
    expect(test.store.save).not.toHaveBeenCalled()
  })

  it('returns to the default after removing the own sound', async () => {
    await test.sound.useFile(file)
    await test.sound.removeOwn()
    expect(test.sound.choice).toBe(DEFAULT_SOUND)
    expect(test.sound.hasOwn).toBe(false)
    expect(test.store.save).toHaveBeenLastCalledWith(null)
  })

  it('falls back to the default when the own sound is gone', async () => {
    test.sound.choose('own')
    await test.sound.play()
    expect(test.played).toEqual([synthesize('arcade', RATE)])
  })

  it('keeps working when storage or audio is refused', async () => {
    test.store.save.mockRejectedValue(new Error('full'))
    expect(await test.sound.useFile(file)).toBeNull()
    test.context.resume.mockRejectedValue(new Error('not allowed'))
    test.context.state = 'suspended'
    await expect(test.sound.play()).resolves.toBeUndefined()
    const silent = new WinnerSound({read: () => null, write: () => {}}, test.store, () => {
      throw new Error('no audio')
    })
    await expect(silent.play()).resolves.toBeUndefined()
  })
})
