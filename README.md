# Vein

Your own films, shows, music and audiobooks, on every screen. Vein is a media server you run at home, with apps for the web, iPhone, iPad and Apple TV. The server and shared app use [Blood](https://blood-lang.org) 0.0.27.

![Vein's home page: a film's picture fills the screen, with things to continue below](docs/images/home.jpg)

## What it does

**Host libraries.** Point Vein at folders of films, shows, home videos and music. It reads titles, years and episode numbers from file names and artists and albums from a song's tags, uses the NFO files and pictures you already have, and looks for changes on its own. Titles without a poster get one drawn for them, in colours taken from the film.

**Watch anywhere.** A device gets the original file whenever it can play it. If only the container or the sound is a problem, the picture is passed on untouched. Everything else is converted while you watch. Subtitles, several audio tracks, chapters, skipping intros and the next episode are all there, and every device knows where you stopped. Rest on the timeline, or drag along it, to see a small picture of what is there. Play faster or slower, set how large captions are, and look back through your own history.

**Listen.** Music has its own pages for artists, albums and songs. It keeps playing while you look around, one song follows another without a wait, and its words scroll along when a file has them. Shuffle an album, an artist or everything you own, line songs up, and use the buttons on your keyboard, headphones, lock screen or remote.

**Listen to books.** Give audiobooks their own library. Find a book by author, choose a chapter, change narration speed and resume on another device. Each audio file is one book. EPUB and PDF reading are not supported.

**Put things in order.** Films that belong to a series are gathered into collections by themselves, from the details beside them or from The Movie Database. Everyone can make playlists of films, episodes or songs, arrange them, and play them through or shuffled.

**Watch together.** Open a film as a room and send its link. Everyone in it sees the same moment, wherever they are, and anyone can pause it for all.

**Go from one screen to another.** Your phone is a remote for what plays on your TV. A film can go on somewhere else from where it is, and a title can be started on any device that has Vein open.

**Let an agent do it.** Vein has an MCP server built in, so Claude or another agent can find something to watch and put it on, keep your playlists, or look after the whole server. You decide how far each one may go. [Letting an agent in](docs/AGENTS.md) says how.

**Share.** Invite people with a link and choose which libraries they see, up to which age, and whether they may download. Send one title or album to someone without an account, with a link that ends when you say. See who is watching or listening, on what and how it reaches them, and stop it if you need to.

**Start without typing.** The Apple apps list the servers on your network by name. A TV then shows a short code: confirm it on your phone and the TV is in.

| | |
|---|---|
| ![A film's page](docs/images/title.jpg) | ![A library](docs/images/library.jpg) |
| ![A film playing](docs/images/player.jpg) | ![A song playing, with its words beside it](docs/images/music.jpg) |

![Vein on a phone: home, a film, and a remote for what plays on the TV](docs/images/phone.jpg)

![Vein on a TV: a white line shows which poster has focus](docs/images/tv.jpg)

## Moving from Plex

[Preview and import Plex libraries](docs/PLEX.md) without moving the media. Bring over the owner's watched marks and resume positions. Keep Plex available while checking the new library. Vein uses its own apps, user accounts and sharing permissions.

For [remote streaming](docs/REMOTE.md), use a private Tailscale network or an HTTPS reverse proxy. [Clerk sign-in](docs/CLERK.md) is optional.

## Start a server

You need [Blood 0.0.27](https://blood-lang.org) and ffmpeg.

```sh
scripts/build.sh      # makes build/vein and build/web
build/vein serve --host 127.0.0.1  # then open http://localhost:8420
```

Create the owner account locally first. The loopback address keeps setup private. For LAN discovery, restart without the host option on a trusted network after setup. To look around without any films of your own, `build/vein demo DIR` makes a small library of generated ones.

[Hosting Vein](docs/HOSTING.md) covers folders and file names, keeping it running, and reaching it from outside.

## Test on a second server

After building, run `scripts/package.sh` with Go 1.24 or later. This creates a macOS or Linux archive for the build machine's CPU. Extract into an empty directory on a matching system with ffmpeg and ffprobe installed. Run `./vein serve --host 127.0.0.1` there and follow [the remote setup guide](docs/REMOTE.md). The package excludes server data and local Clerk settings.

## Run the apps

**Web.** Any current browser, at the server's address.

**iPhone, iPad and Apple TV.** You need a Mac with Xcode. Open `apple/Vein.xcodeproj`, choose your team under Signing, and run *Vein* or *Vein TV* on your device. For a simulator without opening Xcode, run `scripts/apple.sh ios-sim` or `scripts/apple.sh tvos-sim`. The apps need iOS or tvOS 17.4.

## Before you rely on it

- **Blood is young.** The language calls itself pre-alpha, and its cryptography and TLS haven't been audited. Vein itself speaks plain HTTP. To reach it from outside your home, put it behind a proxy with HTTPS such as Caddy, or use a private network such as Tailscale.
- **The Apple apps haven't been on a real device yet.** They build for iPhone, iPad and Apple TV, and GitHub opens every main page of the iPhone and Apple TV apps in Apple's simulator when they change. A real device may still turn something up.
- **ffmpeg does the media work.** Vein decides what to do and speaks to players; ffmpeg reads, repackages and converts.
- **Not every line is Blood.** A web page can't start without JavaScript, so `web/static/shim.js` (about 400 lines) passes events and changes between the browser and the app. The build scripts use shell, the Plex importer uses Python and the optional Clerk verifier uses Go.
- **Looking up details is off until you add a key.** With a key from The Movie Database, Vein sends your titles' names and years there. This product uses the TMDB API but is not endorsed or certified by TMDB.

## How it's built

One app, written once, decides everything about what is on screen. Small hosts show it with a browser's elements or UIKit's views. [Architecture](docs/ARCHITECTURE.md) explains the parts.

| Folder | What's in it |
|---|---|
| `server` | Accounts, libraries, scanning, sharing and streaming |
| `app` | The app everyone sees: its state, pages and player |
| `stage` | The toolkit the app draws with: layout, styles, focus |
| `web`, `page` | The browser host, compiled to WebAssembly |
| `apple` | The iPhone, iPad and Apple TV host |
| `api` | What the server and the app say to each other |

`scripts/check.sh` runs the tests, the linter and a search for unused code, as GitHub does for each change.

## Licence

Vein is under the [Apache License 2.0](LICENSE). What you contribute to it is too, unless you say otherwise.

Parts by others keep their own licences, which [NOTICE](NOTICE) lists. The typefaces are [Archivo](https://github.com/Omnibus-Type/Archivo) and OpenMono, which Anomaly built on [Iosevka](https://github.com/be5invis/Iosevka) for Blood. Both are under the SIL Open Font License. `vendor/objc` comes from the Blood project, under the MIT licence.
