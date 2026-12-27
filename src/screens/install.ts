import type {Installer} from '../pwa/install.ts'
import {h} from './dom.ts'

/** Offers to install the app. Empty when that is not possible or already done. */
export const installOffer = (installer: Installer): {element: HTMLElement; destroy: () => void} => {
  const button = h('button', {class: 'button', type: 'button', on: {click: () => void installer.install()}}, 'Install app')
  const steps = h('p', {class: 'small-text'}, 'Install the app: open the share menu of your browser and choose Add to Home Screen.')
  const element = h('div', {class: 'install'}, button, steps)
  const render = (): void => {
    const {option} = installer
    element.hidden = option === 'none'
    button.hidden = option !== 'prompt'
    steps.hidden = option !== 'ios'
  }
  const destroy = installer.onChange(render)
  render()
  return {element, destroy}
}
