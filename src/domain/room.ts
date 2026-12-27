import {MAX_OUTCOMES, parseOutcome} from './game.ts'
import {revealIndex} from './draw.ts'
import {PROTOCOL_VERSION, type Outcome, type RoomState} from './types.ts'

export type Phase = 'lobby' | 'starting' | 'ready' | 'revealing' | 'result'

/** The phase follows from the shared state and the clock, so all screens change together. */
export const phaseAt = (state: RoomState, now: number): Phase => {
  const {round} = state
  if (!round) return 'lobby'
  if (round.winner && round.resultAt !== null) return now >= round.resultAt ? 'result' : 'revealing'
  return now >= round.readyAt ? 'ready' : 'starting'
}

export type Role = 'host' | 'player'

export type StageView = {
  mode: 'idle' | 'reveal' | 'result' | 'dimmed'
  /** The outcome on screen. Null while waiting and on a dimmed screen. */
  outcome: Outcome | null
  winnerName: string | null
}

/** What a screen shows during play. A host that only watches sees what the winner sees, plus the name. */
export const viewAt = (state: RoomState, now: number, role: Role, playerId: string): StageView => {
  const phase = phaseAt(state, now)
  const {round, outcomes} = state
  if (!round || (phase !== 'revealing' && phase !== 'result')) return {mode: 'idle', outcome: null, winnerName: null}
  if (role === 'player' && round.winner?.id !== playerId) return {mode: 'dimmed', outcome: null, winnerName: null}
  const final = round.outcomeIndex ?? 0
  const index = phase === 'revealing' ? revealIndex(now - (round.revealAt ?? now), final, outcomes.length) : final
  return {
    mode: phase === 'revealing' ? 'reveal' : 'result',
    outcome: outcomes[index] ?? null,
    winnerName: role === 'host' ? (round.winner?.name ?? null) : null
  }
}

/** Without animations: no changing colors during the draw. The result still appears at the same moment as everywhere else. */
export const calmView = (view: StageView): StageView => (view.mode === 'reveal' ? {...view, outcome: null} : view)

/** In an open round the first touch of a player is the tap. At any other moment a long press can open the settings. */
export const tapsCountAtOnce = (role: Role, phase: Phase): boolean => role === 'player' && phase === 'ready'

/** True once per round, on the device of the winner. Not after a reload in the middle of a result. */
export const isNewWin = (role: Role, before: StageView['mode'] | null, after: StageView['mode']): boolean => role === 'player' && before === 'idle' && (after === 'reveal' || after === 'result')

const isNumberOrNull = (value: unknown): value is number | null => value === null || (typeof value === 'number' && Number.isFinite(value))

export type ParsedRoom = {ok: true; state: RoomState} | {ok: false; reason: 'version' | 'invalid'}

/** Validates state that arrives over the network. */
export const parseRoomState = (value: unknown): ParsedRoom => {
  const invalid = {ok: false, reason: 'invalid'} as const
  if (typeof value !== 'object' || value === null) return invalid
  const raw = value as Record<string, unknown>
  if (raw.protocol !== PROTOCOL_VERSION) return {ok: false, reason: 'version'}
  if (typeof raw.gameName !== 'string' || !Array.isArray(raw.outcomes)) return invalid
  const outcomes = raw.outcomes.map(parseOutcome)
  if (outcomes.length < 1 || outcomes.length > MAX_OUTCOMES || outcomes.some(o => o === null)) return invalid
  const base = {protocol: PROTOCOL_VERSION, gameName: raw.gameName, outcomes: outcomes as Outcome[]}
  if (raw.round === null) return {ok: true, state: {...base, round: null}}
  if (typeof raw.round !== 'object') return invalid
  const round = raw.round as Record<string, unknown>
  const {readyAt, winner, outcomeIndex, revealAt, resultAt} = round
  if (typeof readyAt !== 'number' || !Number.isFinite(readyAt)) return invalid
  if (!isNumberOrNull(outcomeIndex) || !isNumberOrNull(revealAt) || !isNumberOrNull(resultAt)) return invalid
  if (outcomeIndex !== null && !outcomes[outcomeIndex]) return invalid
  let person: {id: string; name: string} | null = null
  if (winner !== null) {
    const {id, name} = (winner ?? {}) as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string') return invalid
    person = {id, name}
  }
  return {ok: true, state: {...base, round: {readyAt, winner: person, outcomeIndex, revealAt, resultAt}}}
}
