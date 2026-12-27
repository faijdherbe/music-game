import {MAX_CLIP_SECONDS} from '../audio/clip.ts'
import {canRecord, startRecording, type Recording} from '../audio/recorder.ts'
import {SOUND_LABELS} from '../audio/synth.ts'
import {SOUND_CHOICES, winnerSound, type ClipProblem, type SoundChoice} from '../audio/winnerSound.ts'
import {h} from './dom.ts'
import {motionToggle} from './motionToggle.ts'

const LABELS: Record<SoundChoice, string> = {...SOUND_LABELS, own: 'My sound', off: 'No sound'}

const PROBLEMS: Record<ClipProblem, string> = {
  'too-large': 'This file is too large. Pick one smaller than 20 MB.',
  unreadable: 'Your browser cannot play this file. Try an MP3 or WAV file.',
  silent: 'There is nothing to hear in this sound. Try again, a bit louder.'
}

export type Settings = {
  element: HTMLElement
  open: () => void
  close: () => void
  destroy: () => void
}

/** Settings for this device: animations, and the sound for when you tap first. */
export const createSettings = ({withMotion = true} = {}): Settings => {
  const sound = winnerSound()
  let recording: Recording | null = null
  let starting = false

  const status = h('p', {class: 'sound-status', role: 'status'})
  const choices = SOUND_CHOICES.map(choice => {
    const button = h('button', {class: 'choice', type: 'button', on: {click: () => {
      status.textContent = ''
      sound.stop()
      sound.choose(choice)
      void sound.play()
    }}}, LABELS[choice])
    return {choice, button}
  })

  const useFile = async (file: Blob): Promise<void> => {
    status.textContent = 'One moment...'
    const problem = await sound.useFile(file)
    status.textContent = problem ? PROBLEMS[problem] : 'Saved as your sound.'
    if (!problem) void sound.play()
  }

  const fileInput: HTMLInputElement = h('input', {type: 'file', accept: 'audio/*', hidden: true, aria: {label: 'Upload a sound'}, on: {change: () => {
    const [file] = fileInput.files ?? []
    fileInput.value = ''
    if (file) void useFile(file)
  }}})
  const upload = h('button', {class: 'button', type: 'button', on: {click: () => fileInput.click()}}, 'Upload')
  const record = h('button', {class: 'button', type: 'button', hidden: !canRecord(), on: {click: () => void toggleRecording()}}, 'Record')
  const remove = h('button', {class: 'text-button', type: 'button', on: {click: () => {
    status.textContent = ''
    sound.stop()
    void sound.removeOwn()
  }}}, 'Remove my sound')

  const toggleRecording = async (): Promise<void> => {
    if (recording) {
      recording.stop()
      return
    }
    if (starting) return
    starting = true
    sound.stop()
    status.textContent = 'Allow the microphone to record.'
    try {
      const started = await startRecording()
      if (element.hidden) {
        started.cancel()
        return
      }
      recording = started
      render()
      status.textContent = `Recording, ${MAX_CLIP_SECONDS} seconds at most.`
      const result = await started.result
      recording = null
      render()
      if (result) await useFile(result)
      else status.textContent = ''
    } catch {
      status.textContent = 'The microphone is not available. Check the permission in your browser.'
    } finally {
      starting = false
    }
  }

  const render = (): void => {
    for (const {choice, button} of choices) {
      button.setAttribute('aria-pressed', String(choice === sound.choice))
      button.disabled = recording !== null || (choice === 'own' && !sound.hasOwn)
    }
    upload.disabled = recording !== null
    record.textContent = recording ? 'Stop recording' : 'Record'
    record.classList.toggle('accent', recording !== null)
    remove.hidden = !sound.hasOwn || recording !== null
  }

  const close = (): void => {
    if (element.hidden) return
    recording?.cancel()
    sound.stop()
    element.hidden = true
  }
  const element: HTMLDivElement = h('div', {class: 'overlay', hidden: true, on: {keydown: event => event.key === 'Escape' && close()}},
    h('div', {class: 'overlay-card settings', role: 'dialog', aria: {label: 'Settings'}},
      h('p', {class: 'join-title'}, 'Settings'),
      withMotion && motionToggle(),
      h('h2', {class: 'label'}, 'Sound when you are first'),
      h('div', {class: 'sound-choices'}, ...choices.map(c => c.button)),
      h('p', {class: 'small-text'}, 'Or use your own. It stays on this device.'),
      h('div', {class: 'two'}, record, upload), fileInput, status, remove,
      h('button', {class: 'button primary', type: 'button', on: {click: () => close()}}, 'Close')))

  const stopListening = sound.onChange(render)
  render()
  return {
    element,
    open: () => {
      status.textContent = ''
      element.hidden = false
    },
    close,
    destroy: () => {
      close()
      stopListening()
    }
  }
}

/** Shows the chosen sound on a page, and opens the settings. The dialog closes along with the page. */
export const settingsButton = (): {elements: HTMLElement[]; destroy: () => void} => {
  const sound = winnerSound()
  // These pages already have the switch for animations.
  const settings = createSettings({withMotion: false})
  settings.element.classList.add('modal')
  const button = h('button', {class: 'button', type: 'button', on: {click: settings.open}})
  const render = (): void => void (button.textContent = `Sound: ${LABELS[sound.choice]}`)
  const stopListening = sound.onChange(render)
  render()
  return {
    elements: [button, settings.element],
    destroy: () => {
      stopListening()
      settings.destroy()
    }
  }
}
