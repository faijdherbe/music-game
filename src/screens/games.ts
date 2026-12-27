import {ANIMATION_IDS} from '../domain/types.ts'
import type {Installer} from '../pwa/install.ts'
import type {Store} from '../storage/store.ts'
import {idleTheme, outcomeTheme} from '../visuals/palette.ts'
import {Visualizer} from '../visuals/visualizer.ts'
import {h, type Screen} from './dom.ts'
import {installOffer} from './install.ts'
import {go} from './routes.ts'

export const gamesScreen = (store: Store, installer: Installer): Screen => {
  const offer = installOffer(installer)
  const banner = new Visualizer({animation: ANIMATION_IDS[0], theme: idleTheme([]), fadeMs: 0})
  let thumbnails: Visualizer[] = []
  const list = h('ul', {class: 'games'})
  const empty = h('p', {class: 'lead'}, 'You have no games yet. Give one a name and decide which outcomes it has.')

  const render = (): void => {
    for (const thumbnail of thumbnails) thumbnail.destroy()
    thumbnails = []
    const games = store.games()
    empty.hidden = games.length > 0
    list.hidden = games.length === 0
    list.replaceChildren(
      ...games.map(game => {
        const [first] = game.outcomes
        const thumbnail = new Visualizer({animation: first!.animation, theme: outcomeTheme(first!.color), fadeMs: 0}, {designWidth: 390, fps: 15})
        thumbnails.push(thumbnail)
        return h(
          'li',
          {class: 'game'},
          h(
            'button',
            {class: 'game-open', on: {click: () => go({name: 'host', gameId: game.id})}},
            h('span', {class: 'swatch'}, thumbnail.canvas),
            h('span', {class: 'game-text'}, h('strong', {}, game.name), h('span', {}, game.outcomes.length === 1 ? '1 outcome' : `${game.outcomes.length} outcomes`))
          ),
          h('button', {class: 'button small', aria: {label: `Edit ${game.name}`}, on: {click: () => go({name: 'edit', gameId: game.id})}}, 'Edit'),
          h(
            'button',
            {
              class: 'icon-button',
              aria: {label: `Delete ${game.name}`},
              on: {
                click: () => {
                  if (!confirm(`Delete "${game.name}"?`)) return
                  store.deleteGame(game.id)
                  render()
                }
              }
            },
            '\u00d7'
          )
        )
      })
    )
  }
  render()

  const element = h(
    'main',
    {class: 'page games-page'},
    h('div', {class: 'games-main'}, h('h1', {class: 'title'}, 'My games'), empty, list, h('button', {class: 'button primary', on: {click: () => go({name: 'edit', gameId: null})}}, 'New game'), offer.element),
    h('div', {class: 'games-banner'}, banner.canvas)
  )
  return {
    element,
    destroy: () => {
      banner.destroy()
      offer.destroy()
      for (const thumbnail of thumbnails) thumbnail.destroy()
    }
  }
}
