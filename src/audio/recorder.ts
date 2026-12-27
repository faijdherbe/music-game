import {MAX_CLIP_SECONDS} from './clip.ts'

export type Recording = {
  /** The recorded sound, or null when it was cancelled. */
  result: Promise<Blob | null>
  stop: () => void
  cancel: () => void
}

export const canRecord = (): boolean => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

/** Records a few seconds at most, and always lets go of the microphone. */
export const startRecording = async (): Promise<Recording> => {
  // Processing meant for phone calls makes claps and shouts sound thin.
  const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: true}})
  const release = (): void => {
    for (const track of stream.getTracks()) track.stop()
  }
  try {
    const recorder = new MediaRecorder(stream)
    const parts: Blob[] = []
    let cancelled = false
    recorder.ondataavailable = event => parts.push(event.data)
    const stop = (): void => {
      if (recorder.state !== 'inactive') recorder.stop()
    }
    // Silence at the start is trimmed later, so allow for a slow start.
    const timer = setTimeout(stop, (MAX_CLIP_SECONDS + 1) * 1000)
    const finished = (): void => {
      clearTimeout(timer)
      release()
    }
    const result = new Promise<Blob | null>(resolve => {
      recorder.onstop = () => {
        finished()
        resolve(cancelled ? null : new Blob(parts, {type: recorder.mimeType}))
      }
      recorder.onerror = () => {
        finished()
        resolve(null)
      }
    })
    recorder.start()
    return {
      result,
      stop,
      cancel: () => {
        cancelled = true
        stop()
      }
    }
  } catch (error) {
    release()
    throw error
  }
}
