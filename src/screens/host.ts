import {winnerSound} from '../audio/winnerSound.ts'
import {cleanName, MAX_NAME_LENGTH} from '../domain/game.ts'
import type {Game} from '../domain/types.ts'
import {openHostRoom} from '../network/trystero.ts'
import {HostGame} from '../play/host.ts'
import type {Store} from '../storage/store.ts'
import {h, type Screen} from './dom.ts'
import {motionToggle} from './motionToggle.ts'
import {createQr} from './qr.ts'
import {go, joinLink} from './routes.ts'
import {settingsButton} from './settings.ts'
import {createStage} from './stage.ts'

const PROBLEMS = {
  relay: 'Players cannot find this room right now. Check your internet connection.',
  peer: 'A device could not connect directly. Try putting it on the same Wi-Fi network.',
  other: null
} as const

const copyButton = (link: string): HTMLButtonElement => {
  const button = h('button', {class: 'text-button', type: 'button', on: {click: async () => {
    try {
      await navigator.clipboard.writeText(link)
      button.textContent = 'Link copied'
    } catch {
      prompt('Copy this link', link)
    }
    setTimeout(() => (button.textContent = 'Copy the link'), 2000)
  }}}, 'Copy the link')
  return button
}

export const hostScreen = (store: Store, game: Game): Screen => {
  const element = h('div', {class: 'host'}, h('main', {class: 'page message'}, h('h1', {class: 'title'}, game.name), h('p', {class: 'lead'}, 'Opening the room...')))
  let session: HostGame | null = null
  let stage: Screen | null = null
  const settings = settingsButton()
  let destroyed = false

  const open = async (): Promise<void> => {
    const transport = await openHostRoom(store.roomFor(game.id))
    if (destroyed) {
      await transport.leave()
      return
    }
    const host = new HostGame(game, transport)
    session = host
    const link = joinLink(transport.roomId)

    const count = h('h2', {class: 'label'})
    const names = h('div', {class: 'names'})
    const problem = h('p', {class: 'problem', role: 'status'})
    transport.onProblem(kind => (problem.textContent = PROBLEMS[kind] ?? problem.textContent))

    const renderPlayers = (): void => {
      const {players} = host
      count.textContent = players.length === 0 ? 'No players yet' : players.length === 1 ? '1 player in the room' : `${players.length} players in the room`
      names.textContent = players.map(player => player.name).join(', ')
      if (players.length > 0) problem.textContent = ''
    }
    host.onChange(renderPlayers)

    const noRepeat = h('input', {type: 'checkbox', checked: game.noRepeat, on: {change: () => {
      host.setNoRepeat(noRepeat.checked)
      store.saveGame(game)
      renderWarning()
    }}})
    const warning = h('p', {class: 'note'}, 'With two outcomes they will simply take turns, so everyone knows what comes next.')
    const renderWarning = (): boolean => (warning.hidden = !(game.outcomes.length === 2 && noRepeat.checked))
    renderWarning()

    const nameInput = h('input', {id: 'host-name', class: 'input', value: store.playerName(), maxLength: MAX_NAME_LENGTH, autocomplete: 'off', required: true})
    const nameForm = h('form', {class: 'name-form', hidden: true, on: {submit: (event: Event) => {
      event.preventDefault()
      const name = cleanName(nameInput.value)
      if (!name) return
      store.savePlayerName(name)
      play(name)
    }}},
      h('label', {class: 'label', htmlFor: 'host-name'}, 'What is your name?'), nameInput,
      ...settings.elements,
      h('div', {class: 'two'},
        h('button', {class: 'button', type: 'button', on: {click: () => showNameForm(false)}}, 'Back'),
        h('button', {class: 'button primary', type: 'submit'}, 'Start')))
    const choices = h('div', {class: 'choices'},
      h('p', {class: 'label'}, 'Start the game, with this device as:'),
      h('div', {class: 'two'},
        h('button', {class: 'button primary tall', type: 'button', on: {click: () => play(null)}}, 'Host view', h('span', {}, 'Screen only')),
        h('button', {class: 'button accent tall', type: 'button', on: {click: () => showNameForm(true)}}, 'Join here', h('span', {}, 'I play along'))))
    const showNameForm = (visible: boolean): void => {
      nameForm.hidden = !visible
      choices.hidden = visible
      if (visible) nameInput.focus()
    }

    const setup = h('main', {class: 'page setup'},
      h('div', {class: 'join-card'}, h('p', {class: 'join-title'}, 'Scan to join'), createQr(link), copyButton(link)),
      h('div', {class: 'setup-main'},
        h('div', {class: 'heading'}, h('h1', {class: 'title'}, game.name),
          h('div', {class: 'heading-actions'},
            h('button', {class: 'button small', type: 'button', on: {click: () => go({name: 'games'})}}, 'Games'),
            h('button', {class: 'button small', type: 'button', on: {click: () => go({name: 'edit', gameId: game.id})}}, 'Edit'))),
        h('div', {class: 'players', aria: {live: 'polite'}}, count, names),
        game.outcomes.length > 1 && h('div', {}, h('label', {class: 'check'}, noRepeat, 'Never the same outcome twice in a row'), warning),
        motionToggle(),
        problem,
        h('div', {class: 'push-down'}, choices, nameForm)))
    setup.dataset.link = link

    const showSetup = (): void => {
      stage?.destroy()
      stage = null
      showNameForm(false)
      renderPlayers()
      element.replaceChildren(setup)
    }

    const play = (name: string | null): void => {
      const overlay = h('div', {class: 'overlay', hidden: true},
        h('div', {class: 'overlay-card', role: 'dialog', aria: {label: 'Join the game'}},
          h('p', {class: 'join-title'}, 'Join in'), createQr(link),
          h('button', {class: 'button', type: 'button', on: {click: () => toggleOverlay(false)}}, 'Hide'),
          h('button', {class: 'text-button', type: 'button', on: {click: () => {
            host.stop()
            showSetup()
          }}}, 'Stop and go to game setup')))
      const qrButton = h('button', {class: 'qr-button', type: 'button', aria: {label: 'Show QR code'}, on: {click: () => toggleOverlay(true)}}, 'QR')
      const next = h('button', {class: 'button primary next', type: 'button', hidden: true, on: {click: () => host.next()}}, 'Next round')
      const toggleOverlay = (visible: boolean): void => {
        overlay.hidden = !visible
        qrButton.hidden = visible
      }
      host.start(name)
      stage = createStage({
        role: name ? 'player' : 'host',
        selfId: transport.selfId,
        state: () => host.state,
        now: Date.now,
        controls: [next, qrButton, overlay],
        onTap: (pressedAt, phase) => {
          if (!name) return phase === 'result' && host.next()
          if (phase !== 'ready') return false
          host.buzz(pressedAt)
          return true
        },
        onWin: () => void winnerSound().play(),
        onPhase: phase => {
          next.hidden = !name || phase !== 'result'
          // A tap by a player closes the QR code, so nobody misses the winner.
          if (phase === 'revealing' || phase === 'result') toggleOverlay(false)
        }
      })
      element.replaceChildren(stage.element)
    }

    showSetup()
  }

  open().catch(() => {
    element.replaceChildren(h('main', {class: 'page message'}, h('h1', {class: 'title'}, 'The room did not open'), h('p', {class: 'lead'}, 'Your browser may not support direct connections, or something blocked them.'), h('button', {class: 'button primary', on: {click: () => location.reload()}}, 'Try again')))
  })

  return {
    element,
    destroy: () => {
      destroyed = true
      stage?.destroy()
      settings.destroy()
      void session?.close()
    }
  }
}
