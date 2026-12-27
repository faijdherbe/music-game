export const COLOR_IDS = ['yellow', 'blue', 'green', 'pink', 'red', 'orange', 'purple', 'teal'] as const
export type ColorId = (typeof COLOR_IDS)[number]

export const ANIMATION_IDS = ['plasma', 'spectrum', 'karaoke', 'tunnel', 'stars', 'lava', 'waves', 'disco', 'kaleido', 'fireworks'] as const
export type AnimationId = (typeof ANIMATION_IDS)[number]

export type Outcome = {
  id: string
  label: string
  color: ColorId
  animation: AnimationId
}

export type Game = {
  id: string
  name: string
  outcomes: Outcome[]
  noRepeat: boolean
}

export type Player = {
  id: string
  name: string
}

export type Buzz = {
  playerId: string
  /** The readyAt of the round this tap belongs to. */
  round: number
  /** Time of the tap on the host clock, or null while the clocks are not in sync yet. */
  pressedAt: number | null
}

export type Round = {
  /** Taps count from this moment on the host clock. Also identifies the round. */
  readyAt: number
  winner: Player | null
  outcomeIndex: number | null
  /** Start and end of the draw on the host clock. */
  revealAt: number | null
  resultAt: number | null
}

/** Everything the host shares with the room. */
export type RoomState = {
  protocol: number
  gameName: string
  outcomes: Outcome[]
  /** Null while the host is still in game setup. */
  round: Round | null
}

export const PROTOCOL_VERSION = 1
