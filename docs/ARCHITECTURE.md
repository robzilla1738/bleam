# Architecture

```
            ┌──────────── app ────────────┐
 events ──▶ │ step(message) ─▶ effects    │ ──▶ requests, playback, saved values
            │ view()        ─▶ a tree     │
            └─────────────┬───────────────┘
                          ▼
                        stage            layout, and what changed since last time
                          │
             ┌────────────┴────────────┐
             ▼                         ▼
        web (page, shim)             apple
        elements in a browser        views in UIKit
```

## The app does no input or output

`bleam.app` is plain data and functions. `step` takes a message, such as a tap, a reply from the server or the film's position, and returns a list of effects for the host to carry out. `view` returns the whole page as a tree. It never asks what time it is or opens a connection, so its tests run a sign-in or a whole evening of episodes in milliseconds.

It has three layouts, chosen from the kind of device and the room it has: a phone with a bar of tabs at its foot, a wide window with a bar along the top, and a TV where everything is reached by moving focus.

## Stage works out where things go

`stage` lays the tree out itself, the same everywhere, and compares it with the last one. A host only gets a list of small changes: add, move, repaint, remove. Because positions are worked out here and not by CSS or Auto Layout, the hosts stay small and the three apps agree to the pixel. The host's one part in layout is measuring text, with the fonts it draws with.

On a TV, `stage` also decides which item is nearest in the direction pressed, for browsers. On an Apple TV that is left to the system. For both it remembers what had focus on each page, so going back returns there.

## Two hosts

**Web.** The app is compiled to WebAssembly. `page` turns styles into CSS and icons into SVG. `web/static/shim.js` applies changes to the page, passes events in, and feeds video to the browser in pieces.

**Apple.** `apple` talks to UIKit through the Objective-C runtime from Blood; there is no Swift or Objective-C in it. `sys.blood` lists every class and method it uses. `main.blood` makes the classes UIKit calls. `draw.blood` turns nodes into views, `host.blood` passes events and carries out effects, and `film.blood` plays films. An iPhone or iPad shows Bleam's own controls over the film. An Apple TV uses the system's player, with Bleam's captions laid over it and its choices added to the player's bar.

## The server

**One program, two processes.** `bleam serve` watches over a worker that does everything, and starts it again if it ever falls over. Stopping the first also stops every ffmpeg the worker started.

**Scanning** (`scan`, `names`, `nfo`, `probe`) turns folders into titles in a SQLite database. A file is recognised by its place, size and date, so a second scan only looks at what changed. `palette` and `paint` choose each title's two colours and draw what's missing.

**Streaming** (`decide`, `keyframes`, `fmp4`, `hls`, `stream`, `convert`) works like this:

1. The device says what it can play.
2. `decide` picks the least work that gives it something playable: the original file, the same picture in another container, or a conversion.
3. For the last two, `keyframes` reads the file's index to know where it can be cut, so the playlist lists every piece before any exist and seeking is exact.
4. ffmpeg makes pieces from wherever the viewer is, a little ahead of them, and starts again elsewhere when they jump.

**Accounts** (`auth`). Passwords are kept as Argon2id hashes and sessions as hashes of their tokens. Each playback has its own secret address, which is what lets a player that can't send a token fetch it, and that ends with the playback.

Everything a person may see goes through a `Lens`, which knows their libraries. No query for titles runs without one.
