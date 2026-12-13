# Nyaa (Updated)

Seanime anime torrent provider. Install it in Seanime with this manifest URL:

```
https://raw.githubusercontent.com/meowmingo/nyaa_updated/main/nyaa-updated.json
```

## Filter words

Type these in the search box to narrow the results. Other words still refine the title.

| Word | Keeps |
|---|---|
| `bd` / `bluray` | Blu-ray releases (remuxes included). In an episode search, Blu-ray batches are shown too |
| `remux` | Remuxes only |
| `web` | Web releases |
| `dvd` | DVD releases |
| `dub` / `dual` | English audio (dubbed or dual audio) |
| `german` / `ger` / `deutsch` | German audio |
| `hevc` / `x265`, `av1` | Codec |
| `2160` / `4k`, `1080`, `720`, `480` | Resolution |
| `cached` | Only releases TorBox already has (instant). `-cached` hides them |
| `dead` | Also show torrents without seeders |
| `all` | Ignore the default words from the settings for this search |

Put `-` in front of a word to exclude it (`-web`, `-dub`). Words of the same kind are alternatives (`bd web`), different kinds must all match (`bd dub`).

Releases whose names show dual audio in a non-standard way (`DUAL`, `EN+JA`...) get a `[Dual Audio]` tag, so Seanime's own "Dubbed" filter finds them.

## Settings

- **Default filter words**: used whenever you don't type any filter word yourself (e.g. `german`, or `dub -web`). Type `all` to skip them once.
- **Hide torrents with fewer seeders than**: default 1, so torrents nobody is sharing are hidden. TorBox-cached ones always stay, since they play anyway.
- **Only show TorBox-cached results**: off by default.

When nothing comes up for a single episode (common for older shows), the season packs are shown instead; Seanime plays the right episode out of them.

## TorBox

If TorBox is set up in Seanime's Debrid settings, results TorBox already has get a ⚡ in front of the release group (the box on the left) and `[TorBox cached]` at the end of the name, and are listed first.

Your API key is **not** stored in this extension or its settings. At search time the extension asks your own Seanime (on your computer) for the TorBox setup, keeps the key in memory only, and sends it only to TorBox (`api.torbox.app`) in a request header, so it never appears in addresses or Seanime's logs. If Seanime has a server password set, this lookup is refused and the TorBox marks are simply skipped.

## Cached Badge plugin (optional)

A small Seanime plugin in `cached-badge/` that puts a green **Cached** badge (next to the pink "Highest quality" one) on every torrent result your debrid service already has. It works with every torrent provider, reads nothing from your account and sends nothing anywhere; it only changes how the result list looks. Install it like an extension with:

```
https://raw.githubusercontent.com/meowmingo/nyaa_updated/main/cached-badge/cached-badge.json
```
