import {motion} from '../visuals/motion.ts'
import {h} from './dom.ts'

/** Checkbox that turns off the animations on this device only. */
export const motionToggle = (): HTMLLabelElement => {
  const input: HTMLInputElement = h('input', {type: 'checkbox', checked: motion().calm, on: {change: () => motion().set(input.checked)}})
  motion().onChange(() => (input.checked = motion().calm))
  return h('label', {class: 'check'}, input, 'Turn off animations on this device')
}
