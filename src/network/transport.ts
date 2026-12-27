import type {Buzz, Player, RoomState} from '../domain/types.ts'

export type ConnectionProblem = 'relay' | 'peer' | 'other'

export type HostTransport = {
  roomId: string
  selfId: string
  publish: (state: RoomState) => void
  onPlayers: (handler: (players: Player[]) => void) => void
  onBuzz: (handler: (buzz: Buzz) => void) => void
  onProblem: (handler: (problem: ConnectionProblem) => void) => void
  leave: () => Promise<void>
}

export type PlayerTransport = {
  selfId: string
  setName: (name: string) => void
  onState: (handler: (state: unknown) => void) => void
  onHostPresence: (handler: (present: boolean) => void) => void
  onProblem: (handler: (problem: ConnectionProblem) => void) => void
  sendBuzz: (round: number, pressedAt: number | null) => void
  /** Asks the host for its current time. */
  askTime: () => Promise<number>
  leave: () => Promise<void>
}
