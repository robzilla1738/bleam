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

`circulate.app` is plain data and functions. `step` takes a message, such as a tap, a reply from the server or the film's position, and returns a list of effects for the host to carry out. `view` returns the whole page as a tree. It never asks what time it is or opens a connection, so its tests run a sign-in or a whole evening of episodes in milliseconds.

It has three layouts, chosen from the kind of device and the room it has: a phone with a bar of tabs at its foot, a wide window with a bar along the top, and a TV where everything is reached by moving focus.

**Music** (`music`) is a queue in the app and one song in the host. Twenty seconds before a song ends the app opens the next one and hands its address over, so the host has it ready: the browser in a second audio element, an Apple device in the system's own queue. The host says when it has gone on to it, and only then does the app move to the next song. So the network has twenty seconds to be slow in before anyone hears it.

## Stage works out where things go

`stage` lays the tree out itself, the same everywhere, and compares it with the last one. A host only gets a list of small changes: add, move, repaint, remove. Because positions are worked out here and not by CSS or Auto Layout, the hosts stay small and the three apps agree to the pixel. The host's one part in layout is measuring text, with the fonts it draws with.

On a TV, `stage` also decides which item is nearest in the direction pressed, for browsers. On an Apple TV that is left to the system. For both it remembers what had focus on each page, so going back returns there.

## Two hosts

**Web.** The app is compiled to WebAssembly. `page` turns styles into CSS and icons into SVG. `web/static/shim.js` applies changes to the page, passes events in, and feeds video to the browser in pieces.

**Apple.** `apple` talks to UIKit through the Objective-C runtime from Blood; there is no Swift or Objective-C in it. `sys.blood` lists every class and method it uses. `main.blood` makes the classes UIKit calls. `draw.blood` turns nodes into views, `host.blood` passes events and carries out effects, and `film.blood` plays films and music. An iPhone or iPad shows Circulate's own controls over the film. An Apple TV uses the system's player for films, with Circulate's captions laid over it and its choices added to the player's bar.

## The server

**One program, two processes.** `circulate serve` watches over a worker that does everything, and starts it again if it ever falls over. Stopping the first also stops every ffmpeg the worker started.

**Being found** (`nearby`). The server answers multicast DNS questions for `_circulate._tcp` with its name and the address that whoever asks can reach. The Apple apps ask only while someone is choosing a server.

**Scanning** (`scan`, `names`, `nfo`, `probe`) turns folders into titles in a SQLite database. A file is recognised by its place, size and date, so a second scan only looks at what changed. `palette` and `paint` choose each title's two colours and draw what's missing.

**Streaming** (`decide`, `keyframes`, `fmp4`, `hls`, `stream`, `convert`) works like this:

1. The device says what it can play.
2. `decide` picks the least work that gives it something playable: the original file, the same picture in another container, or a conversion.
3. For the last two, `keyframes` reads the file's index to know where it can be cut, so the playlist lists every piece before any exist and seeking is exact.
4. ffmpeg makes pieces from wherever the viewer is, a little ahead of them, and starts again elsewhere when they jump.

**Music** (`songs`, `lyrics`, `scan/music`, `stream/music`) uses the same tables and rules as films: an artist holds albums, an album holds tracks. A song is always one whole file, either the original or a converted copy.

The first time a film or an episode plays, `strip` also makes small pictures of it for seeking, one title at a time and at low priority.

**Accounts** (`auth`). Passwords are kept as Argon2id hashes and sessions as hashes of their tokens. Each playback has its own secret address, which is what lets a player that can't send a token fetch it, and that ends with the playback.

**Collections and playlists** (`catalog/collections`) are the same thing: a collection belongs to the server and a playlist to a person. Films join a collection when their NFO file or The Movie Database names the series they're from.

Everything a person may see goes through a `Lens`, which knows their libraries and their age limit. No query for titles runs without one.

**Rooms** (`rooms`). People who watch together agree on one clock: the server says where the film is and whether it runs, and each app keeps its own player there, a little faster or slower when it is slightly off, with a jump when it is far off. The room waits for someone whose film isn't ready.

**Screens** (`screens`). Every open app keeps a request with the server. It is answered as soon as another device or an agent wants something of the app, or when one of them shows something else. The app says what it shows whenever that is more than time passing, and which orders it had heard by then, so whoever gave one learns what came of it.

**Agents** (`agents`, `routes/agents`, `routes/door`, `bridge`). `/mcp` speaks the Model Context Protocol with Blood's own `mcp` package. A tool is a name, its arguments and how far a key must reach to use it. Using one makes the same request an app would make, in the name of the key's owner, and goes through the same checks, so there is no second set of rules to keep right. An agent that only knows the address is let in with OAuth 2.1. Its question travels in the link its person opens, signed by the server, so nothing is kept for strangers.

**Ages** (`ages`) turns the marks titles carry (PG-13, 12A, FSK 16, TV-MA) into an age, once, whenever a library was scanned. An episode has its show's. Until a title's age is known, someone with a limit doesn't see it.
