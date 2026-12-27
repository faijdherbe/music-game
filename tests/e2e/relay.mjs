import {createWsRelayServer} from '@trystero-p2p/ws-relay/server'

// Local relay, so the tests and development never depend on public servers.
const port = Number(process.env.RELAY_PORT ?? 8787)
createWsRelayServer({port})
console.log(`Relay is listening on port ${port}`)
