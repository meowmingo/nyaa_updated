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

Put `-` in front of a word to exclude it (`-web`, `-dub`). Words of the same kind are alternatives (`bd web`), different kinds must all match (`bd dub`).

Releases whose names show dual audio in a non-standard way (`DUAL`, `EN+JA`...) get a `[Dual Audio]` tag, so Seanime's own "Dubbed" filter finds them.
