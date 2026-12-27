# Buzzer

A buzzer for quiz nights, on your own phone or tablet. The whole screen is the button, and the fastest tap wins.

Phones talk to each other directly. There is no account, no app store and no server to run.

## How to play

1. Make a game on the host device. Give it a name and one or more outcomes. Each outcome has its own color and animation.
2. Open the room. Players scan the QR code and enter their name.
3. Start the game with the host device as:
   - **Host view:** only a screen. It shows who was first and what the outcome is.
   - **Join here:** the host plays along on the same device.
4. Tap as soon as you know the answer. The other screens dim.

With **one outcome** you play the classic way: the first tap wins, and the result appears right away. With **more outcomes** the app draws one every round. You can rule out the same outcome twice in a row.

### Good to know

- Start the next round with a tap in Host view, or with the **Next round** button in Join here.
- Players can join during the game. The **QR** button on the host brings the code back.
- Hold the screen to open the settings. In an open round every touch by a player counts as a tap, so then the settings stay closed.
- The device of the winner plays a sound. Players pick one in the settings, turn it off, record their own or upload one. An own sound is cut to 3 seconds and never leaves the device.
- No sound on an iPhone? Check the silent switch and the volume.
- Players can turn off the animations, before joining or in the settings. The app follows the reduced motion setting of the device until someone chooses.
- The button in the corner makes the app full screen. Some browsers, mainly on iPhone, do not support that and hide the button. There you can install the app instead.
- Everyone needs an internet connection to find the room. The same Wi-Fi network works best.

## Install the app

Installing is optional. The app then gets its own icon, opens full screen and starts without a connection. Playing still needs one.

- **Android and computers:** choose **Install app** on the first page. You only see this button in browsers that support it, such as Chrome and Edge.
- **iPhone and iPad:** open the share menu of the browser and choose **Add to Home Screen**.

On an iPhone or iPad, the installed app keeps its own games and settings, apart from the browser. A scanned QR code opens in the browser there. So install the app on the device of the host. Players do not need it.

## Development

You need Node 22 or later.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app with public relays |
| `npm run build` | Checks the types and builds to `dist` |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Plays full games in several browsers, over real peer-to-peer connections and a local relay |
| `npm run check` | Runs everything |

The first time, run `npx playwright install chromium` for the browser tests. Or set `CHROMIUM_PATH` to a browser you already have.

Every push to `main` is tested and then published to GitHub Pages. In the repository settings, set **Pages > Source** to **GitHub Actions**.

See [docs/architecture.md](docs/architecture.md) for how it works inside.
