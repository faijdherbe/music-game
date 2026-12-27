import {MAX_UPLOAD_BYTES, prepareClip, type Clip} from './clip.ts'
import type {ClipStore} from './clipStore.ts'
import {SOUND_IDS, synthesize, type SoundId} from './synth.ts'

export const SOUND_CHOICES = [...SOUND_IDS, 'own', 'off'] as const
export type SoundChoice = (typeof SOUND_CHOICES)[number]
export const DEFAULT_SOUND: SoundChoice = 'arcade'

export type ClipProblem = 'too-large' | 'unreadable' | 'silent'

type Choice = {read: () => SoundChoice | null; write: (choice: SoundChoice) => void}

/** The sound this device plays when its player taps first. */
export class WinnerSound {
  private readonly listeners = new Set<() => void>()
  private readonly buffers = new Map<SoundId, AudioBuffer>()
  private context: AudioContext | null = null
  private playing: AudioBufferSourceNode | null = null
  private clip: Clip | null = null
  /** Resolves once the saved sound has been read. */
  readonly ready: Promise<void>

  constructor(
    private readonly saved: Choice,
    private readonly clips: ClipStore,
    private readonly createContext: () => AudioContext = () => new AudioContext()
  ) {
    this.ready = clips.load().catch(() => null).then(clip => {
      this.clip ??= clip
      this.emit()
    })
  }

  get choice(): SoundChoice {
    return this.saved.read() ?? DEFAULT_SOUND
  }

  get hasOwn(): boolean {
    return this.clip !== null
  }

  choose(choice: SoundChoice): void {
    this.saved.write(choice)
    this.emit()
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Browsers only allow sound after a touch. Call this from every touch, because a phone may take the permission back. */
  unlock(): void {
    const context = this.open()
    if (context && context.state !== 'running') void context.resume().catch(() => {})
  }

  async play(): Promise<void> {
    const context = this.open()
    if (!context || this.choice === 'off') return
    if (this.choice === 'own') await this.ready
    const buffer = this.bufferFor(context, this.choice)
    if (!buffer) return
    try {
      if (context.state !== 'running') await context.resume()
      this.stop()
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.start()
      this.playing = source
    } catch {
      // No sound allowed. The screen still shows who won.
    }
  }

  stop(): void {
    try {
      this.playing?.stop()
    } catch {
      // It had already ended.
    }
    this.playing = null
  }

  /** Uses a recording or uploaded file as the sound. Returns what is wrong with it, or null when it worked. */
  async useFile(file: Blob): Promise<ClipProblem | null> {
    if (file.size > MAX_UPLOAD_BYTES) return 'too-large'
    const context = this.open()
    if (!context) return 'unreadable'
    let audio: AudioBuffer
    try {
      audio = await context.decodeAudioData(await file.arrayBuffer())
    } catch {
      return 'unreadable'
    }
    const clip = prepareClip(Array.from({length: audio.numberOfChannels}, (_, i) => audio.getChannelData(i)), audio.sampleRate)
    if (!clip) return 'silent'
    await this.keep(clip)
    this.choose('own')
    return null
  }

  async removeOwn(): Promise<void> {
    if (this.choice === 'own') this.saved.write(DEFAULT_SOUND)
    await this.keep(null)
    this.emit()
  }

  private async keep(clip: Clip | null): Promise<void> {
    this.clip = clip
    // Without storage the sound still works until the page closes.
    await this.clips.save(clip).catch(() => {})
  }

  private open(): AudioContext | null {
    try {
      return (this.context ??= this.createContext())
    } catch {
      return null
    }
  }

  private bufferFor(context: AudioContext, choice: Exclude<SoundChoice, 'off'>): AudioBuffer | null {
    // A chosen own sound can be gone, for example after clearing the browser data.
    const id = choice === 'own' ? (this.clip ? null : 'arcade') : choice
    if (id === null) return this.toBuffer(context, this.clip!)
    let buffer = this.buffers.get(id)
    if (!buffer) {
      buffer = this.toBuffer(context, {samples: synthesize(id, context.sampleRate), rate: context.sampleRate})
      this.buffers.set(id, buffer)
    }
    return buffer
  }

  private toBuffer(context: AudioContext, {samples, rate}: Clip): AudioBuffer {
    const buffer = context.createBuffer(1, samples.length, rate)
    buffer.copyToChannel(samples, 0)
    return buffer
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

let shared: WinnerSound | null = null

/** Sets up the sound for this device, and keeps it allowed with every touch. */
export const useWinnerSound = (sound: WinnerSound): void => {
  shared = sound
  for (const type of ['touchend', 'pointerup', 'keydown'] as const) document.addEventListener(type, () => sound.unlock(), {capture: true, passive: true})
}

export const winnerSound = (): WinnerSound => {
  if (!shared) throw new Error('Call useWinnerSound first')
  return shared
}
