import {createId, parseGame} from '../domain/game.ts'
import {SOUND_CHOICES, type SoundChoice} from '../audio/winnerSound.ts'
import type {Game} from '../domain/types.ts'

const GAMES_KEY = 'buzzer.games.v1'
const NAME_KEY = 'buzzer.name.v1'
const CALM_KEY = 'buzzer.calm.v1'
const SOUND_KEY = 'buzzer.sound.v1'
const ROOMS_KEY = 'buzzer.rooms.v1'

/** Storage that keeps working when the browser refuses localStorage or its content is damaged. */
export class Store {
  private readonly memory = new Map<string, string>()

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {}

  private read(key: string): unknown {
    try {
      const text = this.memory.get(key) ?? this.storage?.getItem(key) ?? null
      return text === null ? null : JSON.parse(text)
    } catch {
      return null
    }
  }

  private write(key: string, value: unknown): void {
    const text = JSON.stringify(value)
    try {
      if (!this.storage) throw new Error('No storage')
      this.storage.setItem(key, text)
      this.memory.delete(key)
    } catch {
      // Full or blocked: keep this session going from memory.
      this.memory.set(key, text)
    }
  }

  games(): Game[] {
    const raw = this.read(GAMES_KEY)
    return Array.isArray(raw) ? raw.map(parseGame).filter(game => game !== null) : []
  }

  game(id: string): Game | null {
    return this.games().find(game => game.id === id) ?? null
  }

  saveGame(game: Game): void {
    const games = this.games()
    const index = games.findIndex(g => g.id === game.id)
    if (index < 0) games.push(game)
    else games[index] = game
    this.write(GAMES_KEY, games)
  }

  deleteGame(id: string): void {
    this.write(GAMES_KEY, this.games().filter(game => game.id !== id))
  }

  playerName(): string {
    const raw = this.read(NAME_KEY)
    return typeof raw === 'string' ? raw : ''
  }

  savePlayerName(name: string): void {
    this.write(NAME_KEY, name)
  }

  /** Whether animations are off on this device, or null when nobody chose. */
  calm(): boolean | null {
    const raw = this.read(CALM_KEY)
    return typeof raw === 'boolean' ? raw : null
  }

  saveCalm(calm: boolean): void {
    this.write(CALM_KEY, calm)
  }

  /** The sound for when this player taps first, or null when nobody chose. */
  sound(): SoundChoice | null {
    const raw = this.read(SOUND_KEY)
    return SOUND_CHOICES.find(choice => choice === raw) ?? null
  }

  saveSound(sound: SoundChoice): void {
    this.write(SOUND_KEY, sound)
  }

  /** Fixed room name per game, so the host returns to the same room after a reload. */
  roomFor(gameId: string): string {
    const raw = this.read(ROOMS_KEY)
    const rooms: Record<string, unknown> = typeof raw === 'object' && raw !== null ? {...raw} : {}
    const known = rooms[gameId]
    if (typeof known === 'string' && known) return known
    const room = createId(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32)
    this.write(ROOMS_KEY, {...rooms, [gameId]: room})
    return room
  }
}

export const openStore = (): Store => {
  try {
    return new Store(window.localStorage)
  } catch {
    return new Store(null)
  }
}
