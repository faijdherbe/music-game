import '@fontsource/big-shoulders-display/800.css'
import '@fontsource/big-shoulders-display/900.css'
import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/600.css'
import '@fontsource/instrument-sans/700.css'
import './styles.css'
import {browserClipStore} from './audio/clipStore.ts'
import {useWinnerSound, WinnerSound} from './audio/winnerSound.ts'
import {Installer} from './pwa/install.ts'
import {registerWorker} from './pwa/register.ts'
import type {Screen} from './screens/dom.ts'
import {editScreen} from './screens/edit.ts'
import {fullscreenButton} from './screens/fullscreen.ts'
import {gamesScreen} from './screens/games.ts'
import {hostScreen} from './screens/host.ts'
import {joinScreen} from './screens/join.ts'
import {go, parseRoute} from './screens/routes.ts'
import {openStore} from './storage/store.ts'
import {useMotion} from './visuals/motion.ts'

const app = document.getElementById('app')!
const store = openStore()
const installer = new Installer()
useMotion({read: () => store.calm(), write: calm => store.saveCalm(calm)})
useWinnerSound(new WinnerSound({read: () => store.sound(), write: choice => store.saveSound(choice)}, browserClipStore))
let current: Screen | null = null

const createScreen = (): Screen | null => {
  const route = parseRoute(location.hash)
  switch (route.name) {
    case 'games': return gamesScreen(store, installer)
    case 'edit': return editScreen(store, route.gameId)
    case 'join': return joinScreen(store, route.roomId)
    case 'host': {
      const game = store.game(route.gameId)
      if (game) return hostScreen(store, game)
      go({name: 'games'})
      return null
    }
  }
}

const render = (): void => {
  const next = createScreen()
  if (!next) return
  current?.destroy()
  current = next
  app.replaceChildren(next.element)
  window.scrollTo(0, 0)
}

window.addEventListener('hashchange', render)
const corner = fullscreenButton()
if (corner) document.body.append(corner)
render()
if (import.meta.env.PROD) void registerWorker()
