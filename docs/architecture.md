# Architecture

## Overview

The app is a static site. The host device runs the game, and the other devices follow it.

| Folder | Contents |
| --- | --- |
| `src/domain` | The rules: games, drawing an outcome, judging taps, phases. No browser or network code. |
| `src/play` | The host that runs rounds, and the player that follows them. |
| `src/network` | Peer-to-peer connection and clock synchronization. |
| `src/storage` | Games and settings in the browser. |
| `src/audio` | Built-in sounds, recording and uploading, and playback for the winner. |
| `src/pwa` | Installing the app, and the service worker that makes it start offline. |
| `src/visuals` | Colors, animations and the canvas renderer. |
| `src/screens` | The pages and the full-screen play area. |

## Connection

Devices connect with WebRTC through [Trystero](https://github.com/dmotz/trystero). Public relays only introduce the devices to each other. After that, game data goes directly between them.

- The room id ends with the user id of the host. Trystero only accepts shared state that the host has signed.
- The room id sits behind the `#` in the link, so it is never sent to the web server.
- The host keeps the same room after a reload.
- Trystero is pinned to an exact version. Versions often do not work together, so all devices need the same one.

To use your own relay instead of the public ones, start it with `npm run relay` on a server and build with `VITE_RELAY_URL=wss://your-relay.example`.

There is no TURN server. On networks that block direct connections a device cannot join. The app then suggests using the same Wi-Fi network.

## Who was first?

The order in which messages arrive says little, because every connection has its own delay.

1. Each player measures the difference with the host clock a few times. The measurement with the shortest round trip counts.
2. A tap is timed at the moment of the touch, and sent as a time on the host clock.
3. After the first tap, the host waits 150 ms for others.
4. The earliest time wins. An exact tie is settled at random.

The host ignores taps from another round or from before the start. It limits times that lie in the future or too far back. A player with technical skills could still cheat a little, so do not use this for serious prizes.

## Phases

The host shares one state with a few moments in time. Every device works out the phase from that state and the synchronized clock, so all screens change together.

`lobby` > `starting` > `ready` > `revealing` > `result` > `starting`

A game with one outcome skips `revealing`.

## Sound

- The four built-in sounds are calculated in `src/audio/synth.ts`. There are no audio files, so there are no licenses to track.
- Only the device of the winner plays a sound, once the host has decided.
- Browsers allow sound only after a touch, so every touch unlocks the audio again.
- An own sound becomes mono, loses the silence around it, is cut to 3 seconds and gets the same peak level as the others. It is stored in IndexedDB and never sent.
- The microphone is released as soon as a recording ends, is cancelled or when a round starts.

## Installing and updates

- The build ends with `src/pwa/plugin.ts`. It writes `sw.js` with a list of all files and a version based on their contents.
- The service worker stores those files together, one cache per version. It removes older versions.
- The page itself comes from the network first, because all devices in a room need the same version. Without an answer in 4 seconds, the stored page opens.
- The service worker only handles files of the app itself. Connections to relays and players do not pass through it.
- `npm run dev` does not use the service worker. Use `npm run build` and `npm run preview` to try it.

## Animations

- While waiting, the animations of all outcomes take turns, in the colors of all outcomes. That way the screen gives nothing away.
- During the draw the color and animation change with every step. The steps slow down and never go much faster than three per second, because fast full-screen flashes can trigger seizures.
- Every color has a darkest and a lightest shade. A unit test checks that the text stays readable on both.
- With animations off, the app draws still images. The draw shows "Drawing..." instead of changing colors. The result appears at the same moment as on other screens.

To add an animation, add its id in `src/domain/types.ts` and its drawing function in `src/visuals/animations.ts`.
