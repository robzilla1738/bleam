# Bring a Plex library into Vein

Run the importer once on the machine that hosts both servers. Plex keeps running and the importer only reads its [library API](https://developer.plex.tv/pms/). Vein scans the same media folders in place. After the import, Vein can run on its own.

You need Python 3.9 or later for the import. Start Vein and create your owner account first. Back up Vein's data folder if you already use it.

## Preview

From the Vein repository, run

```fish
python3 scripts/plex_import.py
```

Enter your [temporary Plex token](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/) at the hidden prompt. Use the Plex account whose progress belongs to the Vein owner. The script also accepts an existing `PLEX_TOKEN` environment variable.

The preview prints Plex library IDs, names, kinds, folders and the number of saved positions or watched marks available to import. It makes no requests to Vein. Check that the folders are correct **as seen by the Vein server**.

- Use `--section 2` to select one library. Repeat for more. By default all supported libraries are included.
- Use `--books 7` to treat Plex music library 7 as audiobooks. Vein treats each audio file as a book. This option changes the type only. Add `--section 7` to import just that library.
- Use `--map /data=/Volumes/Media` for a different mount point. For Windows source paths, use forward slashes, as in `--map D:/Films=/Volumes/Films`. The longest matching folder prefix wins. Give each library its own folder.
- For separate servers, use `--plex` and `--vein` with HTTPS addresses. Plain HTTP works on loopback only. Defaults are `http://127.0.0.1:32400` and `http://127.0.0.1:8420`.

## Import

Repeat the preview command with the same options and add `--apply`. For example, to import library 2 and audiobook library 7 from a different mount point, run

```fish
python3 scripts/plex_import.py --section 2 --section 7 --books 7 --map /data=/Volumes/Media --apply
```

Open the printed Vein link in a browser signed in as the owner and enter the displayed code. The importer signs out its temporary Vein device when it finishes. A first scan may take time. You can interrupt and rerun with the same options.

## What carries over

- Vein creates libraries for movies, shows, home videos, music and audiobooks. It reuses a matching kind and exact set of folders. Overlapping or conflicting libraries are skipped for review.
- For videos and audiobooks, Vein preserves the watched mark or resume position, play count and last viewing time where available. A resume position takes precedence when a title has been played before. Existing Vein progress always wins.
- Matching uses the exact file path. The script skips ambiguous versions, multipart titles and missing filenames. Vein reports unmatched files, including positions beyond a file's duration. Check mount paths, scanner support and the server log before retrying.
- Vein builds metadata from the media and its sidecars. Individual viewing events, music listening history, playlists, custom artwork stored only in Plex, other accounts and sharing rules stay in Plex.

Before retiring Plex, compare library counts, test a resumed episode and check each household member's access in Vein.
