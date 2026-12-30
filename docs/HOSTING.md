# Hosting Circulate

## Folders and file names

Give each library its own folder. A library holds films, shows, home videos or music.

```
Films/
  Night Ferry (2020)/
    Night Ferry (2020).mkv
    Night Ferry (2020).en.srt
    poster.jpg
    fanart.jpg
  Glasshouse (2024).mp4
Shows/
  Harbour Lights (2021)/
    Season 01/
      Harbour Lights - S01E01 - The Keeper.mkv
```

Common release names work too. What Circulate uses, in this order:

1. `.nfo` files beside the video, as Kodi and Jellyfin write them.
2. The file's and folder's names. Adding `{tmdb-603}` to a name says exactly which title it is.
3. The Movie Database, if you added a key in the server's settings. It only fills gaps.

Pictures called `poster`, `folder` or `cover`, and `fanart`, `backdrop` or `background`, are used when the folder holds one title. `<video name>-poster.jpg` always is. Next comes a cover inside the video file. Without any of these, Circulate takes a frame from the film and draws a poster.

You can also correct a title, its year and its description on its own page.

### Music

```
Music/
  Maren Holt/
    artist.jpg
    Slow Rooms (2022)/
      cover.jpg
      01 - Low Water.flac
      01 - Low Water.lrc
      02 - Ember.flac
  Songs for the Last Train/
    CD 1/
      01 - Paper Cartographers - Platform Nine.mp3
```

- **Artists, albums and numbers** come from each file's tags. Where a tag is missing, Circulate uses the names of the file and its folders, in the forms above.
- **An album by several artists** goes under Various Artists, unless its tags say who the album is by.
- **Covers** are pictures called `cover`, `folder`, `front` or `album` beside the songs, or else the one inside a file. An artist's picture is `artist`, `folder`, `poster` or `photo` in their folder, or else their newest album's cover.
- **Words** come from a `.lrc` or `.txt` file with the song's name, or from its tags. With the times of an `.lrc` file they scroll along.

A song in a format a device can't play is converted once, and the copy is kept for two weeks after it was made.

## The command

```
circulate serve [--data DIR] [--web DIR] [--host IP] [--port N]
circulate mcp --server ADDRESS [--key K]  connect an agent that starts its servers itself
circulate password NAME [--data DIR]     set a new password for someone who forgot theirs
circulate inspect FILE                   what Circulate finds in a media file
circulate demo DIR                       a small generated library to try things with
```

The port is 8420 unless you say otherwise. Accounts, history and pictures live in the data folder: `~/.local/share/circulate`, or `~/Library/Application Support/Circulate` on a Mac. Back that folder up. Circulate never writes to your media folders.

To install it, copy `build/circulate` and the folder `build/web` to one place, side by side.

## Keeping it running on Linux

`/etc/systemd/system/circulate.service`:

```ini
[Unit]
Description=Circulate media server
After=network-online.target
Wants=network-online.target

[Service]
User=circulate
ExecStart=/opt/circulate/circulate serve --data /var/lib/circulate
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then run `sudo systemctl enable --now circulate`. The user it runs as needs to be able to read your media.

## Being found on your network

The Apple apps list servers by name, so nobody has to type an address on a TV. For that, Circulate answers multicast DNS on UDP port 5353, next to whatever else on the machine does. If a server doesn't show up:

- A firewall may be closing UDP port 5353.
- Many routers keep devices on a guest network apart from the others.
- In a container, it needs the host's network. A container's own network doesn't pass multicast on.

Typing the address always works. A server started with `--host 127.0.0.1` doesn't announce itself, and *Apps on your network* in its settings turns this off for any other.

## Limiting what someone sees

When you invite someone, or later under People, choose the libraries they can open and the ages their titles may be meant for. Titles above that age don't show up anywhere for them, search and shared collections included.

Circulate reads the age from the mark in a title's details, such as PG-13, TV-14, 12A or FSK 16. Marks that only advise count as the age their makers suggest: PG is 8, for example. Home videos and other titles without a mark stay hidden from someone with a limit, unless you turn on "Show titles without an age mark". You can give a title its mark yourself with Edit details on its page.

## Reaching it from outside

Circulate speaks plain HTTP, and it trusts that whatever is in front of it handles HTTPS. Two good ways:

- **A private network** such as Tailscale. Nothing is open to the internet, and each device you add can reach the server by name.
- **A proxy with HTTPS** such as Caddy. This is its whole configuration:

  ```
  films.example.com {
      reverse_proxy localhost:8420
  }
  ```

  Run Circulate with `--host 127.0.0.1` so only the proxy can reach it.

Then set *Address for links* in the server's settings, so invitations, shared titles and agents get the right address.

## Converting video

Circulate uses a Mac's, NVIDIA's or Intel's video encoder when ffmpeg can reach one, and the processor otherwise. If a server is slow, lower *Convert video to at most* in its settings. Files that play as they are aren't affected.
