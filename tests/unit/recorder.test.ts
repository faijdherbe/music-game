import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {MAX_CLIP_SECONDS} from '../../src/audio/clip.ts'
import {startRecording} from '../../src/audio/recorder.ts'

const stopTrack = vi.fn()

class FakeRecorder {
  state = 'inactive'
  mimeType = 'audio/webm'
  ondataavailable: ((event: {data: Blob}) => void) | null = null
  onstop: (() => void) | null = null
  start(): void {
    this.state = 'recording'
  }
  stop(): void {
    this.state = 'inactive'
    this.ondataavailable?.({data: new Blob(['abc'])})
    this.onstop?.()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  stopTrack.mockClear()
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('navigator', {mediaDevices: {getUserMedia: async () => ({getTracks: () => [{stop: stopTrack}]})}})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('startRecording', () => {
  it('returns the sound and lets go of the microphone', async () => {
    const recording = await startRecording()
    expect(stopTrack).not.toHaveBeenCalled()
    recording.stop()
    expect((await recording.result)?.size).toBe(3)
    expect(stopTrack).toHaveBeenCalledOnce()
  })

  it('stops by itself', async () => {
    const recording = await startRecording()
    vi.advanceTimersByTime((MAX_CLIP_SECONDS + 1) * 1000)
    expect(await recording.result).not.toBeNull()
    expect(stopTrack).toHaveBeenCalledOnce()
  })

  it('returns nothing after cancelling, and still lets go of the microphone', async () => {
    const recording = await startRecording()
    recording.cancel()
    expect(await recording.result).toBeNull()
    expect(stopTrack).toHaveBeenCalledOnce()
  })

  it('lets go of the microphone when recording is not possible', async () => {
    vi.stubGlobal('MediaRecorder', class {
      constructor() {
        throw new Error('not supported')
      }
    })
    await expect(startRecording()).rejects.toThrow()
    expect(stopTrack).toHaveBeenCalledOnce()
  })
})
