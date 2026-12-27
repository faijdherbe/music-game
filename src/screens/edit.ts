import {createGame, createOutcome, findProblem, MAX_NAME_LENGTH, MAX_OUTCOMES, cleanName} from '../domain/game.ts'
import {ANIMATION_IDS, COLOR_IDS, type Game, type Outcome} from '../domain/types.ts'
import type {Store} from '../storage/store.ts'
import {ANIMATIONS} from '../visuals/animations.ts'
import {css, outcomeTheme, SHADES} from '../visuals/palette.ts'
import {Visualizer, type Look} from '../visuals/visualizer.ts'
import {fitText, h, type Screen} from './dom.ts'
import {go} from './routes.ts'

const PROBLEMS = {
  name: 'Give the game a name.',
  outcomes: `A game has 1 to ${MAX_OUTCOMES} outcomes.`,
  label: 'Give every outcome a name.'
} as const

const lookOf = (outcome: Outcome): Look => ({animation: outcome.animation, theme: outcomeTheme(outcome.color), fadeMs: 200})

export const editScreen = (store: Store, gameId: string | null): Screen => {
  const saved = gameId === null ? null : store.game(gameId)
  const game: Game = saved ? structuredClone(saved) : createGame()
  let selected: Outcome = game.outcomes[0]!
  let swatches = new Map<string, Visualizer>()

  const nameInput: HTMLInputElement = h('input', {id: 'game-name', class: 'input', value: game.name, maxLength: MAX_NAME_LENGTH, placeholder: 'Music quiz', autocomplete: 'off', on: {input: () => (game.name = nameInput.value)}})
  const rows = h('div', {class: 'outcomes'})
  const problem = h('p', {class: 'problem', role: 'alert'})
  const add = h('button', {class: 'button', type: 'button', on: {click: () => {
    const outcome = createOutcome(game.outcomes)
    game.outcomes.push(outcome)
    selected = outcome
    renderRows()
    renderDetail()
    rows.querySelector<HTMLInputElement>(`[data-id="${outcome.id}"] input`)?.focus()
  }}}, 'Add outcome')

  const preview = new Visualizer(lookOf(selected))
  const previewLabel = h('div', {class: 'preview-label'})
  const colorButtons = COLOR_IDS.map(color => {
    const button = h('button', {class: 'color', type: 'button', aria: {label: SHADES[color].label}, on: {click: () => {
      selected.color = color
      renderDetail()
    }}})
    button.style.background = css(SHADES[color].base)
    return {color, button}
  })
  const tiles = ANIMATION_IDS.map(animation => {
    const visualizer = new Visualizer({animation, theme: outcomeTheme(selected.color), fadeMs: 0}, {designWidth: 390, fps: 15})
    const button = h('button', {class: 'tile', type: 'button', on: {click: () => {
      selected.animation = animation
      renderDetail()
    }}}, h('span', {class: 'tile-image'}, visualizer.canvas), ANIMATIONS[animation].label)
    return {animation, button, visualizer}
  })
  const detail = h(
    'section',
    {class: 'detail', aria: {label: 'Color and animation'}},
    h('div', {class: 'preview'}, preview.canvas, previewLabel),
    h('div', {class: 'detail-body'},
      h('h2', {class: 'label'}, 'Color'),
      h('div', {class: 'colors'}, ...colorButtons.map(c => c.button)),
      h('h2', {class: 'label'}, 'Animation'),
      h('div', {class: 'tiles'}, ...tiles.map(t => t.button)),
      h('button', {class: 'button primary detail-close', type: 'button', on: {click: () => closeDetail()}}, 'Done'))
  )

  const openDetail = (): void => {
    page.classList.add('detail-open')
    detail.scrollTop = 0
    renderPreviewLabel()
  }
  const closeDetail = (): void => page.classList.remove('detail-open')

  const renderPreviewLabel = (): void => {
    previewLabel.textContent = cleanName(selected.label) || 'Outcome'
    previewLabel.style.color = css(SHADES[selected.color].text)
    fitText(previewLabel, previewLabel.clientHeight * 0.7)
  }

  const renderDetail = (): void => {
    preview.show(lookOf(selected))
    swatches.get(selected.id)?.show(lookOf(selected))
    renderPreviewLabel()
    for (const {color, button} of colorButtons) button.setAttribute('aria-pressed', String(color === selected.color))
    for (const {animation, button, visualizer} of tiles) {
      button.setAttribute('aria-pressed', String(animation === selected.animation))
      visualizer.show({animation, theme: outcomeTheme(selected.color), fadeMs: 0})
    }
    for (const row of rows.children) row.classList.toggle('selected', (row as HTMLElement).dataset.id === selected.id)
  }

  const renderRows = (): void => {
    for (const swatch of swatches.values()) swatch.destroy()
    swatches = new Map()
    rows.replaceChildren(...game.outcomes.map((outcome, index) => {
      const swatch = new Visualizer(lookOf(outcome), {designWidth: 390, fps: 15})
      swatches.set(outcome.id, swatch)
      const select = (): void => {
        if (selected === outcome) return
        selected = outcome
        renderDetail()
      }
      const input: HTMLInputElement = h('input', {class: 'input', value: outcome.label, maxLength: MAX_NAME_LENGTH, placeholder: 'Title', autocomplete: 'off', aria: {label: `Outcome ${index + 1}`}, on: {
        focus: select,
        input: () => {
          outcome.label = input.value
          renderPreviewLabel()
        }
      }})
      return h('div', {class: 'outcome', data: {id: outcome.id}},
        h('button', {class: 'swatch', type: 'button', aria: {label: `Color and animation of outcome ${index + 1}`}, on: {click: () => {
          select()
          openDetail()
        }}}, swatch.canvas),
        input,
        h('button', {class: 'icon-button', type: 'button', disabled: game.outcomes.length === 1, aria: {label: `Remove outcome ${index + 1}`}, on: {click: () => {
          game.outcomes.splice(game.outcomes.indexOf(outcome), 1)
          if (selected === outcome) selected = game.outcomes[0]!
          renderRows()
          renderDetail()
        }}}, '\u00d7'))
    }))
    add.disabled = game.outcomes.length >= MAX_OUTCOMES
  }

  const save = (event: Event): void => {
    event.preventDefault()
    const issue = findProblem(game)
    problem.textContent = issue ? PROBLEMS[issue] : ''
    if (issue) return
    store.saveGame({...game, name: cleanName(game.name), outcomes: game.outcomes.map(o => ({...o, label: cleanName(o.label)}))})
    go({name: 'host', gameId: game.id})
  }

  const page = h('main', {class: 'page editor'},
    h('form', {class: 'editor-main', noValidate: true, on: {submit: save}},
      h('div', {class: 'heading'}, h('h1', {class: 'title'}, saved ? 'Edit game' : 'New game'), h('button', {class: 'button small', type: 'button', on: {click: () => go({name: 'games'})}}, 'Cancel')),
      h('div', {class: 'field'}, h('label', {class: 'label', htmlFor: 'game-name'}, 'Name of the game'), nameInput),
      h('div', {class: 'field'}, h('h2', {class: 'label'}, 'Outcomes'), h('p', {}, 'Tap a square to pick its color and animation.'), rows, add),
      h('p', {}, 'With one outcome you play the classic way: whoever taps first wins. With more outcomes the app draws one each round.'),
      problem,
      h('button', {class: 'button primary push-down', type: 'submit'}, 'Save and open the room')),
    detail)

  renderRows()
  renderDetail()
  const onResize = (): void => renderPreviewLabel()
  window.addEventListener('resize', onResize)
  requestAnimationFrame(onResize)

  return {
    element: page,
    destroy: () => {
      window.removeEventListener('resize', onResize)
      preview.destroy()
      for (const swatch of swatches.values()) swatch.destroy()
      for (const {visualizer} of tiles) visualizer.destroy()
    }
  }
}
