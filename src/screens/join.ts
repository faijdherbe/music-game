import {winnerSound} from '../audio/winnerSound.ts'
import {cleanName, MAX_NAME_LENGTH} from '../domain/game.ts'
import {ANIMATION_IDS} from '../domain/types.ts'
import {joinPlayerRoom} from '../network/trystero.ts'
import {PlayerGame} from '../play/player.ts'
import type {Store} from '../storage/store.ts'
import {idleTheme} from '../visuals/palette.ts'
import {Visualizer} from '../visuals/visualizer.ts'
import {h, type Screen} from './dom.ts'
import {motionToggle} from './motionToggle.ts'
import {settingsButton} from './settings.ts'
import {createStage} from './stage.ts'

const SLOW_CONNECTION_MS = 15_000

/** Remembers in this tab that the player joined, so a reload goes straight back in. */
const joinedKey = (roomId: string): string => `buzzer.joined.${roomId}`
const wasJoined = (roomId: string): boolean => {
  try {
    return sessionStorage.getItem(joinedKey(roomId)) !== null
  } catch {
    return false
  }
}
const rememberJoined = (roomId: string): void => {
  try {
    sessionStorage.setItem(joinedKey(roomId), '1')
  } catch {
    // Without storage the player types the name again after a reload.
  }
}

export const joinScreen = (store: Store, roomId: string): Screen => {
  const element = h('div', {class: 'join'})
  const cleanups: (() => void)[] = []
  let destroyed = false

  const showForm = (): void => {
    const banner = new Visualizer({animation: ANIMATION_IDS[0], theme: idleTheme([]), fadeMs: 0})
    const settings = settingsButton()
    const input = h('input', {id: 'player-name', class: 'input large', value: store.playerName(), maxLength: MAX_NAME_LENGTH, autocomplete: 'off', required: true})
    element.replaceChildren(h('main', {class: 'page games-page'},
      h('form', {class: 'games-main', on: {submit: (event: Event) => {
        event.preventDefault()
        const name = cleanName(input.value)
        if (!name) return
        store.savePlayerName(name)
        rememberJoined(roomId)
        banner.destroy()
        settings.destroy()
        void connect(name)
      }}},
        h('h1', {class: 'title'}, 'Join the game'),
        h('div', {class: 'field'}, h('label', {class: 'label', htmlFor: 'player-name'}, 'What is your name?'), input),
        motionToggle(),
        ...settings.elements,
        h('button', {class: 'button primary', type: 'submit'}, 'Join'),
        h('p', {}, 'The host sees your name when you tap first.')),
      h('div', {class: 'games-banner'}, banner.canvas)))
    cleanups.push(() => banner.destroy(), () => settings.destroy())
  }

  const connect = async (name: string): Promise<void> => {
    const status = h('p', {class: 'lead', role: 'status'}, 'Connecting to the host...')
    element.replaceChildren(h('main', {class: 'page message'}, h('h1', {class: 'title'}, `Hi ${name}`), status))
    const slow = setTimeout(() => {
      status.textContent = 'This takes longer than usual. Check that the host still has the room open, and that you are both online. The same Wi-Fi network works best.'
    }, SLOW_CONNECTION_MS)
    cleanups.push(() => clearTimeout(slow))

    try {
      const transport = await joinPlayerRoom(roomId)
      if (destroyed) {
        await transport.leave()
        return
      }
      const game = new PlayerGame(transport)
      cleanups.push(() => void game.close())
      game.setName(name)
      transport.onProblem(problem => {
        if (problem === 'relay') status.textContent = 'You seem to be offline. Check your internet connection.'
        if (problem === 'peer') status.textContent = 'This network blocks a direct connection. Try the same Wi-Fi network as the host.'
      })

      const onVisible = (): void => {
        if (document.visibilityState === 'visible') void game.sync(true)
      }
      document.addEventListener('visibilitychange', onVisible)
      cleanups.push(() => document.removeEventListener('visibilitychange', onVisible))

      const banner = h('div', {class: 'banner', role: 'status', hidden: true}, 'Lost the host. Waiting for them to come back...')
      let playing = false
      const refresh = (): void => {
        if (game.outdated) {
          status.textContent = 'The host uses another version of this app. Reload the page on both devices.'
          return
        }
        banner.hidden = game.hostPresent
        if (playing || !game.state || !game.hostPresent) return
        playing = true
        clearTimeout(slow)
        const stage = createStage({
          role: 'player',
          selfId: game.id,
          state: () => game.state!,
          now: () => game.now(),
          onTap: pressedAt => game.buzz(pressedAt),
          controls: [banner],
          onWin: () => void winnerSound().play()
        })
        cleanups.push(() => stage.destroy())
        element.replaceChildren(stage.element)
      }
      game.onChange(refresh)
      refresh()
    } catch {
      status.textContent = 'This did not work. Scan the QR code again, or try another browser.'
      clearTimeout(slow)
    }
  }

  const name = store.playerName()
  if (name && wasJoined(roomId)) void connect(name)
  else showForm()

  return {
    element,
    destroy: () => {
      destroyed = true
      for (const cleanup of cleanups) cleanup()
    }
  }
}
