import {createUserIdentity, exportUserIdentity, importUserIdentity, joinRoom, relayConfig, roles} from '#strategy'
import {cleanName} from '../domain/game.ts'
import type {Player, RoomState} from '../domain/types.ts'
import {hostIdOf} from './roomId.ts'
import type {ConnectionProblem, HostTransport, PlayerTransport} from './transport.ts'

const APP_ID = 'buzzer-7f3k9q/v1'
const IDENTITY_KEY = 'buzzer.identity.v1'

type BuzzMessage = {round: number; pressedAt: number | null}
type Profile = {name: string}

const toProblem = (code: string): ConnectionProblem => (code === 'relay-failed' ? 'relay' : code === 'peer-connect-failed' ? 'peer' : 'other')

const relays: {relayConfig?: {urls: string[]}} = relayConfig ? {relayConfig} : {}
const config = () => ({appId: APP_ID, ...relays})

const isBuzzMessage = (data: unknown): data is BuzzMessage => {
  if (typeof data !== 'object' || data === null) return false
  const {round, pressedAt} = data as Record<string, unknown>
  return typeof round === 'number' && (pressedAt === null || typeof pressedAt === 'number')
}

export const openHostRoom = async (roomName: string): Promise<HostTransport> => {
  // The default identity is stored in the browser, so the room id survives a reload.
  const room = joinRoom({...config(), use: [roles({selfAsAdmin: true})]}, roomName)
  // With roles enabled, only the host can write shared state.
  const state = room.makeState<RoomState | null>('room', null)
  const profiles = room.makeUserState<Profile>('profile', {name: ''})
  const buzz = room.makeAction<BuzzMessage>('buzz')
  const clock = room.makeAction<number, number>('clock', {kind: 'request'})
  clock.onRequest(() => Date.now())

  const self = await room.getSelf()
  let notify: (players: Player[]) => void = () => {}
  const refresh = (): void => {
    const players = Object.keys(room.getUsers())
      .filter(id => id !== self.userId)
      .map(id => ({id, name: cleanName(String(profiles.get(id)?.name ?? ''))}))
      .filter(player => player.name)
    notify(players)
  }
  room.onUserJoin(refresh)
  // The leaving user is removed right after this event.
  room.onUserLeave(() => setTimeout(refresh, 0))
  profiles.onChange(refresh)

  return {
    roomId: self.roomId,
    selfId: self.userId,
    publish: next => void state.set(next),
    onPlayers: handler => {
      notify = handler
      refresh()
    },
    onBuzz: handler => {
      buzz.onMessage((data, {userId}) => {
        if (isBuzzMessage(data)) handler({playerId: userId, round: data.round, pressedAt: data.pressedAt})
      })
    },
    onProblem: handler => void room.onError(error => handler(toProblem(error.code))),
    leave: () => room.leave()
  }
}

/** Identity per tab: it survives a reload, while two tabs still count as two players. */
const tabIdentity = async () => {
  try {
    const known = sessionStorage.getItem(IDENTITY_KEY)
    if (known) return await importUserIdentity(known)
    const identity = await createUserIdentity()
    sessionStorage.setItem(IDENTITY_KEY, exportUserIdentity(identity))
    return identity
  } catch {
    return createUserIdentity()
  }
}

export const joinPlayerRoom = async (roomId: string): Promise<PlayerTransport> => {
  const hostId = hostIdOf(roomId)
  if (!hostId) throw new Error('This is not a valid room link')
  const identity = await tabIdentity()
  const room = joinRoom({...config(), identity, use: [roles()]}, roomId)
  const state = room.makeState<RoomState | null>('room', null)
  const profile = room.makeUserState<Profile>('profile', {name: ''})
  const buzz = room.makeAction<BuzzMessage>('buzz')
  const clock = room.makeAction<number, number>('clock', {kind: 'request'})
  const hostPresent = (): boolean => hostId in room.getUsers()

  return {
    selfId: identity.userId,
    setName: name => void profile.set({name}),
    onState: handler => {
      state.onChange(value => {
        if (value) handler(value)
      })
      const current = state.get()
      if (current) handler(current)
    },
    onHostPresence: handler => {
      room.onUserJoin(() => handler(hostPresent()))
      room.onUserLeave(() => setTimeout(() => handler(hostPresent()), 0))
      handler(hostPresent())
    },
    onProblem: handler => void room.onError(error => handler(toProblem(error.code))),
    sendBuzz: (round, pressedAt) => void buzz.send({round, pressedAt}, {target: hostId}),
    askTime: () => clock.request(0, {target: hostId, timeoutMs: 2000}),
    leave: () => room.leave()
  }
}
