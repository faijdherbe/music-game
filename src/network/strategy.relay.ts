import {createUserIdentity, exportUserIdentity, importUserIdentity, joinRoom, roles} from '@trystero-p2p/ws-relay'

/** Finds peers through your own WebSocket relay. */
export const relayConfig = {urls: [String(import.meta.env.VITE_RELAY_URL)]}
export {createUserIdentity, exportUserIdentity, importUserIdentity, joinRoom, roles}
