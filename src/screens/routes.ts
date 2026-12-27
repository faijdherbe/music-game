export type Route = {name: 'games'} | {name: 'edit'; gameId: string | null} | {name: 'host'; gameId: string} | {name: 'join'; roomId: string}

const ROOM_ID = /^[0-9A-Za-z]{1,40}~[0-9A-Za-z]{22}$/

/** Everything lives behind the #, so room ids are never sent to the web server. */
export const parseRoute = (hash: string): Route => {
  const [name = '', value = ''] = hash.replace(/^#\/?/, '').split('=')
  if (name === 'new') return {name: 'edit', gameId: null}
  if (name === 'edit' && value) return {name: 'edit', gameId: value}
  if (name === 'host' && value) return {name: 'host', gameId: value}
  if (name === 'join' && ROOM_ID.test(value)) return {name: 'join', roomId: value}
  return {name: 'games'}
}

export const formatRoute = (route: Route): string => {
  switch (route.name) {
    case 'games': return '#'
    case 'edit': return route.gameId === null ? '#new' : `#edit=${route.gameId}`
    case 'host': return `#host=${route.gameId}`
    case 'join': return `#join=${route.roomId}`
  }
}

export const joinLink = (roomId: string, base = location.href): string => new URL(formatRoute({name: 'join', roomId}), base).href

export const go = (route: Route): void => {
  location.hash = formatRoute(route)
}
