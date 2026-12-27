import {normalize} from './synth.ts'

/** A sound of the player, ready to play. */
export type Clip = {samples: Float32Array<ArrayBuffer>; rate: number}

export const MAX_CLIP_SECONDS = 3
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

const SILENCE = 0.004
const LEAD_SECONDS = 0.01
const FADE_SECONDS = 0.03

/**
 * Prepares a recording or upload: one channel, no silence around it, a few seconds at most, and as loud as the other sounds.
 * Returns null when there is nothing to hear.
 */
export const prepareClip = (channels: readonly Float32Array[], rate: number): Clip | null => {
  const length = channels[0]?.length ?? 0
  const mono = Float32Array.from({length}, (_, i) => channels.reduce((sum, channel) => sum + channel[i]!, 0) / channels.length)
  const loudest = mono.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)
  if (loudest < SILENCE) return null

  const threshold = Math.max(SILENCE, loudest * 0.04)
  const isLoud = (value: number): boolean => Math.abs(value) >= threshold
  const start = Math.max(0, mono.findIndex(isLoud) - Math.round(LEAD_SECONDS * rate))
  const end = Math.min(mono.findLastIndex(isLoud) + 1 + Math.round(FADE_SECONDS * rate), start + MAX_CLIP_SECONDS * rate, length)

  const samples = normalize(mono.slice(start, end))
  const fade = Math.min(samples.length, Math.round(FADE_SECONDS * rate))
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i]! *= i / fade
  return {samples, rate}
}
