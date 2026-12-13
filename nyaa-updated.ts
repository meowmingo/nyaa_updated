/// <reference path="./anime-torrent-provider.d.ts" />
/// <reference path="../goja_plugin_types/core.d.ts" />

// ---------------------------------------------------------------------------------------------
// Release filters: words typed in the search box that narrow the results.
//   bd / bluray   Blu-ray releases (remuxes included)    remux   remuxes only
//   web           web releases                            dvd     DVD releases
//   dub / dual    English audio (dubbed or dual audio)    german / ger / deutsch   German audio
//   hevc / x265 / av1
//   2160 / 4k / 1080 / 720 / 480
//   cached        only releases TorBox already has (instant)
//   dead          also show torrents without seeders      all     ignore the default words from the settings
// Put "-" in front of a word to exclude it instead ("-web", "-dub", "-cached").
// Other words still refine the title as before.
// ---------------------------------------------------------------------------------------------

type RFSource = "remux" | "bd" | "dvd" | "web" | ""

interface RFInfo {
    source: RFSource
    dual: boolean
    dub: boolean
    ger: boolean
    hevc: boolean
    av1: boolean
    res: number
}

interface RFWant {
    include: string[]
    exclude: string[]
}

interface RFQuery {
    text: string
    want: RFWant
}

const RF_WORDS: { [word: string]: string } = {
    "bd": "bd", "bluray": "bd", "blu-ray": "bd", "bdrip": "bd",
    "remux": "remux",
    "web": "web", "webdl": "web", "web-dl": "web", "webrip": "web",
    "dvd": "dvd",
    "dub": "dub", "dubbed": "dub", "dual": "dub", "dualaudio": "dub", "dual-audio": "dub",
    "german": "ger", "ger": "ger", "deutsch": "ger", "gerdub": "ger",
    "hevc": "hevc", "x265": "hevc", "h265": "hevc", "h.265": "hevc",
    "av1": "av1",
    "cached": "cached", "dead": "dead", "all": "all",
    "2160": "2160", "2160p": "2160", "4k": "2160",
    "1080": "1080", "1080p": "1080",
    "720": "720", "720p": "720",
    "480": "480", "480p": "480",
}

const RF_WEB_GROUPS = /^\[(?:SubsPlease|Erai-raws|HorribleSubs|ToonsHub|Tsundere-Raws|SubsPlus\+|Yameii|VARYG|ASW|DKB)\]/i

// Splits the search box text into filter words and the rest.
function rfParseQuery(query: string): RFQuery {
    const include: string[] = []
    const exclude: string[] = []
    const rest: string[] = []
    for (const raw of (query || "").trim().split(/\s+/)) {
        if (!raw) continue
        const neg = raw.startsWith("-") && raw.length > 1
        const word = (neg ? raw.slice(1) : raw).toLowerCase()
        const key = RF_WORDS[word]
        if (key) {
            (neg ? exclude : include).push(key)
        } else {
            rest.push(raw)
        }
    }
    return { text: rest.join(" "), want: { include: [...new Set(include)], exclude: [...new Set(exclude)] } }
}

function rfInfo(name: string, extra?: { dualAudio?: boolean }): RFInfo {
    const n = name || ""
    let source: RFSource = ""
    if (/\bremux\b|\bBDMV\b/i.test(n)) source = "remux"
    else if (/\b(?:BD(?:Rip)?|BRRip|Blu[\s._-]?Ray|BD\d{3,4}p?|UHD[\s._-]?BD)\b/i.test(n)) source = "bd"
    else if (/\bDVD(?:Rip|5|9)?\b|\bR2J\b/i.test(n)) source = "dvd"
    else if (/\bWEB(?:[\s._-]?(?:DL|Rip))?\b|\bWEB\d{3,4}p?\b/i.test(n) ||
        /\b(?:CR|AMZN|NF|DSNP|HIDIVE|HIDI|ADN|ABEMA|Baha|B-Global|Crunchyroll|Funimation|Netflix)\b/.test(n) ||
        RF_WEB_GROUPS.test(n) || /\(Weekly\)|\[Weekly\]/i.test(n)) source = "web"

    const dualMark = !!extra?.dualAudio ||
        /\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(n) ||
        /\bDUAL\b/.test(n) ||
        /\b(?:JA|JP|JPN|JAP|Japanese)\s*[+&\/]\s*(?:EN|ENG|English)\b/i.test(n) ||
        /\b(?:EN|ENG|English)\s*[+&\/]\s*(?:JA|JP|JPN|JAP|Japanese)\b/i.test(n)
    // A dub in another language (Mandarin, Spanish, French...) is not an English dub
    const otherDub = /\b(?:Mandarin|Chinese|Cantonese|Spanish|Latino|Castilian|Portuguese|Brazilian|French|German|Deutsch|Italian|Hindi|Tamil|Telugu|Russian|Arabic|Korean|Thai|Indonesian|Vietnamese|Polish|Turkish)[\s._-]*Dub/i.test(n)
    const french = /\b(?:VF|VFF|VFQ|VOSTFR|TRUEFRENCH)\b/.test(n) && !/\b(?:EN|ENG|English)\b/i.test(n)
    // German audio: "German Dub DL", "GerDub", "(German/Deutsch, Japanese Dubs)", "[DF]", "GER BD Remux", "German ver"
    const ger = /\bGer(?:man)?[\s._-]*(?:Dub(?:bed)?|DL)\b|\bGerDub\b|\bDeutsch\b|\[DF\]|\bGER[\s._-]*(?:BD|DL|Dub|Remux|[+&\/])|\b(?:JAP|JPN|JA)[\s._-]*[+&\/][\s._-]*GER\b|\bGerman[\s._-]*(?:Jap(?:anese)?|ver)\b/.test(n) ||
        /\bgerman[\s._-]*dub|\bdeutsch\b|\bgerdub\b/i.test(n) ||
        /\bAudio\b[^\]\)]*\bGER\b/i.test(n) ||
        (/\bGerman\b/i.test(n) && !/\bGerman[\s._-]*Sub/i.test(n))
    // Multi-audio releases that list other languages but not English don't have English audio
    const english = /\b(?:English|ENG|EN)\b/i.test(n)
    const dual = dualMark && !french && !(ger && !english)
    const dub = !otherDub && /\b(?:english[\s._-]*|en[\s._-]*)?dub(?:bed)?\b/i.test(n) && !(ger && !english)

    const hevc = /\b(?:HEVC|[xh][\s.]?265)\b/i.test(n)
    const av1 = /\bAV1\b/i.test(n)

    let res = 0
    const m = n.match(/\b(2160|1440|1080|720|576|540|480|360)[pi]\b/i) || n.match(/\b\d{3,4}x(2160|1440|1080|720|576|540|480|360)p?\b/i)
    if (m) res = parseInt(m[1])
    else if (/\b4K\b|\bUHD\b/i.test(n)) res = 2160

    return { source, dual, dub, ger, hevc, av1, res }
}

function rfHas(info: RFInfo, key: string): boolean {
    switch (key) {
        case "bd": return info.source === "bd" || info.source === "remux"
        case "remux": return info.source === "remux"
        case "web": return info.source === "web"
        case "dvd": return info.source === "dvd"
        case "dub": return info.dual || info.dub
        case "ger": return info.ger
        case "hevc": return info.hevc
        case "av1": return info.av1
        case "2160": case "1080": case "720": case "480": return info.res === parseInt(key)
    }
    return true
}

function rfActive(want: RFWant): boolean {
    return want.include.length > 0 || want.exclude.length > 0
}

// Words that aren't about the release name; handled by rfFinish
const RF_SPECIAL = ["cached", "dead", "all"]

function rfMatches(info: RFInfo, want: RFWant): boolean {
    // Words of the same kind are alternatives ("bd web" = either), different kinds must all match.
    const groups: { [g: string]: string[] } = {}
    for (const k of want.include) {
        if (RF_SPECIAL.includes(k)) continue
        const g = /^\d+$/.test(k) ? "res" : (k === "bd" || k === "remux" || k === "web" || k === "dvd") ? "src" : k
        ;(groups[g] = groups[g] || []).push(k)
    }
    for (const g in groups) {
        if (!groups[g].some(k => rfHas(info, k))) return false
    }
    for (const k of want.exclude) {
        if (RF_SPECIAL.includes(k)) continue
        if (rfHas(info, k)) return false
    }
    return true
}

// Adds standard tags Seanime's own filters can read ("Dubbed" filter, "Original + Dub" badge).
function rfTagName(name: string, info: RFInfo): string {
    let out = name
    if (info.dual && !/\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(out)) out += " [Dual Audio]"
    else if (!info.dual && info.dub && !/\bdub(?:bed)?\b/i.test(out)) out += " [Dub]"
    return out
}

// Search terms that make the site return more of the wanted releases (OR-group syntax).
function rfSearchTerms(want: RFWant): string {
    const terms: string[] = []
    const src = want.include.filter(k => k === "bd" || k === "remux" || k === "web" || k === "dvd")
    if (src.length === 1) {
        if (src[0] === "bd") terms.push("(BD|Blu-ray|BluRay|BDRip|Remux)")
        if (src[0] === "remux") terms.push("Remux")
        if (src[0] === "web") terms.push("(WEB|WEB-DL|WEBRip|CR|AMZN|NF|SubsPlease|Erai-raws)")
        if (src[0] === "dvd") terms.push("(DVD|DVDRip)")
    }
    if (want.include.includes("dub")) terms.push("(Dual|Dub|Dubbed|Multi-Audio)")
    if (want.include.includes("ger")) terms.push("(German|Deutsch|GerDub|GER)")
    return terms.join(" ")
}
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// SeaDex lookup: which Nyaa releases SeaDex lists for an AniList entry (best and alternatives).
// ---------------------------------------------------------------------------------------------

interface SDRelease {
    infoHash: string
    isBest: boolean
    dualAudio: boolean
    url: string
    releaseGroup: string
    created: string
    size: number
    fileNames: string[]
    tags: string[]
}

interface SDEntry {
    incomplete: boolean
    notes: string
    releases: SDRelease[]
}

const SD_DEFAULT_URL = "https://seadex.moe/api/collections/entries/records"
const SD_CACHE: { [id: number]: { at: number, entry: SDEntry | null } } = {}

async function sdFetchEntry(mediaId: number, baseUrl: string = SD_DEFAULT_URL): Promise<SDEntry | null> {
    if (!mediaId) return null
    const cached = SD_CACHE[mediaId]
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.entry

    const filter = encodeURIComponent(`alID="${mediaId}"`)
    const res = await fetch(`${baseUrl}?page=1&perPage=1&filter=${filter}&skipTotal=1&expand=trs`, { timeout: 10 })
    if (!res.ok) throw new Error(`SeaDex request failed with status ${res.status}`)
    const data = res.json() as any
    const item = data && data.items && data.items[0]
    let entry: SDEntry | null = null
    if (item) {
        const trs: any[] = (item.expand && item.expand.trs) || []
        entry = {
            incomplete: !!item.incomplete,
            notes: item.notes || "",
            releases: trs
                .filter(tr => tr.tracker === "Nyaa" && tr.url && tr.url.includes("nyaa.si") && tr.infoHash && tr.infoHash !== "<redacted>")
                .map(tr => ({
                    infoHash: String(tr.infoHash).toLowerCase(),
                    isBest: !!tr.isBest,
                    dualAudio: !!tr.dualAudio,
                    url: tr.url,
                    releaseGroup: tr.releaseGroup || "",
                    created: tr.created || "",
                    size: (tr.files || []).reduce((sum: number, f: any) => sum + (f.length || 0), 0),
                    fileNames: (tr.files || []).map((f: any) => f.name || f.path || ""),
                    tags: tr.tags || [],
                })),
        }
    }
    SD_CACHE[mediaId] = { at: Date.now(), entry }
    return entry
}

// Marks results that SeaDex lists as the best release (shows Seanime's "Highest quality" badge).
async function sdMarkBest(torrents: AnimeTorrent[], mediaId: number): Promise<void> {
    if (!torrents.length || !mediaId) return
    try {
        const entry = await sdFetchEntry(mediaId)
        if (!entry) return
        const best = new Set(entry.releases.filter(r => r.isBest).map(r => r.infoHash))
        for (const t of torrents) {
            if (t.infoHash && best.has(t.infoHash.toLowerCase())) t.isBestRelease = true
        }
    } catch (e) {
        console.warn("SeaDex lookup failed: " + (e as Error).message)
    }
}

function sdMagnet(infoHash: string, name: string): string {
    const trackers = [
        "http://nyaa.tracker.wf:7777/announce",
        "udp://open.stealth.si:80/announce",
        "udp://tracker.opentrackr.org:1337/announce",
        "udp://exodus.desync.com:6969/announce",
        "udp://tracker.torrent.eu.org:451/announce",
    ]
    return `magnet:?xt=urn:btih:${infoHash}&dn=${encodeURIComponent(name)}` + trackers.map(t => "&tr=" + encodeURIComponent(t)).join("")
}
// ---------------------------------------------------------------------------------------------

// Builds a result for a SeaDex release, reading the name, seeders and size from its Nyaa page.
async function sdBuildTorrent(r: SDRelease, fallbackTitle: string): Promise<AnimeTorrent> {
    let date = ""
    try {
        const d = new Date(r.created.replace(" ", "T"))
        if (!isNaN(d.getTime())) date = d.toISOString()
    } catch (e) { }
    const t: AnimeTorrent = {
        name: `[${r.releaseGroup}] ${fallbackTitle}`,
        date: date,
        size: r.size,
        formattedSize: "",
        seeders: -1,
        leechers: 0,
        downloadCount: 0,
        link: r.url,
        downloadUrl: r.url.replace("/view/", "/download/") + ".torrent",
        infoHash: r.infoHash,
        magnetLink: "",
        resolution: "",
        isBatch: true,
        episodeNumber: -1,
        releaseGroup: r.releaseGroup,
        isBestRelease: r.isBest,
        confirmed: true,
    }
    try {
        const res = await fetch(r.url, { timeout: 10 })
        if (res.ok) {
            const $ = LoadDoc(res.text())
            const pageTitle = $("h3.panel-title").first().text().trim()
            if (pageTitle) t.name = pageTitle
            $(".panel-body .row div.col-md-1").each((i, el) => {
                const label = el.text().trim()
                const value = el.next().text().trim()
                if (label === "Seeders:") t.seeders = parseInt(value) || 0
                else if (label === "Leechers:") t.leechers = parseInt(value) || 0
                else if (label === "Completed:" || label === "Downloads:") t.downloadCount = parseInt(value) || 0
                else if (label === "File size:") t.formattedSize = value
            })
        }
    } catch (e) {
        console.warn("SeaDex: Could not load " + r.url + ": " + (e as Error).message)
    }
    try {
        const metadata = $habari.parse(t.name)
        t.resolution = metadata.video_resolution || ""
    } catch (e) { }
    return t
}

// ---------------------------------------------------------------------------------------------
// Settings-based extras: default filter words, hiding dead torrents, TorBox cached marks.
//
// TorBox: the API key is NOT stored in this extension. It is read at search time from Seanime's
// own Debrid settings (the local Seanime server), kept in memory only, and sent only to TorBox.
// ---------------------------------------------------------------------------------------------

const QOL_TB_API = "https://api.torbox.app/v1/api"
const QOL_CACHE: { key?: { at: number, value: string }, hashes: { [h: string]: { at: number, cached: boolean } } } = { hashes: {} }

function qolPref(name: string, fallback: string): string {
    try {
        const v = $getUserPreference(name)
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim()
    } catch (e) { }
    return fallback
}

// Typed filter words replace the default words from the settings; "all" turns the defaults off.
function qolParseQuery(query: string): RFQuery {
    const typed = rfParseQuery(query)
    if (typed.want.include.includes("all")) return typed
    if (typed.want.include.length || typed.want.exclude.length) return typed
    const defaults = rfParseQuery(qolPref("defaultWords", ""))
    return { text: typed.text, want: defaults.want }
}

async function qolTorBoxKey(): Promise<string> {
    const k = QOL_CACHE.key
    if (k && Date.now() - k.at < 5 * 60 * 1000) return k.value
    let value = ""
    try {
        const base = qolPref("seanimeUrl", "http://127.0.0.1:43211").replace(/\/+$/, "")
        const res = await fetch(base + "/api/v1/debrid/settings", { timeout: 5 })
        if (res.ok) {
            const body = res.json() as any
            const d = body && body.data
            if (d && d.enabled && String(d.provider).toLowerCase() === "torbox" && d.apiKey) value = String(d.apiKey)
        }
    } catch (e) { }
    QOL_CACHE.key = { at: Date.now(), value }
    return value
}

// Returns the set of info hashes TorBox has cached (empty if TorBox isn't set up in Seanime).
async function qolTorBoxCached(hashes: string[]): Promise<Set<string> | null> {
    const wanted = [...new Set(hashes.map(h => (h || "").toLowerCase()).filter(h => /^[a-f0-9]{40}$/.test(h)))]
    if (!wanted.length) return new Set()
    const key = await qolTorBoxKey()
    if (!key) return null
    const now = Date.now()
    const todo = wanted.filter(h => !(QOL_CACHE.hashes[h] && now - QOL_CACHE.hashes[h].at < 10 * 60 * 1000))
    for (let i = 0; i < todo.length; i += 100) {
        const batch = todo.slice(i, i + 100)
        try {
            const res = await fetch(`${QOL_TB_API}/torrents/checkcached?hash=${batch.join(",")}&format=list`, {
                headers: { "Authorization": "Bearer " + key },
                timeout: 10,
            })
            if (!res.ok) continue
            const body = res.json() as any
            const found = new Set<string>(((body && body.data) || []).map((it: any) => String(it.hash || "").toLowerCase()))
            for (const h of batch) QOL_CACHE.hashes[h] = { at: now, cached: found.has(h) }
        } catch (e) {
            console.warn("TorBox cache check failed: " + (e as Error).message)
        }
    }
    return new Set(wanted.filter(h => QOL_CACHE.hashes[h] && QOL_CACHE.hashes[h].cached))
}

// Applies "cached"/"-cached", and hides dead torrents
// (fewer seeders than the setting), unless TorBox has them cached or "dead" was typed.
async function qolFinish(torrents: AnimeTorrent[], want: RFWant): Promise<AnimeTorrent[]> {
    const onlyCached = want.include.includes("cached") || qolPref("onlyCached", "false") === "true"
    const noCached = want.exclude.includes("cached")
    const showDead = want.include.includes("dead")
    const minSeeders = parseInt(qolPref("minSeeders", "1")) || 0
    const isDead = (t: AnimeTorrent) => !showDead && t.seeders >= 0 && t.seeders < minSeeders

    // Ask TorBox as little as possible (Seanime checks the list itself after every search):
    // everything only for "cached"/"-cached", otherwise just the dead torrents that would be hidden
    const toCheck = (onlyCached || noCached) ? torrents : torrents.filter(isDead)
    const cached = toCheck.length ? await qolTorBoxCached(toCheck.map(t => t.infoHash || "")) : new Set<string>()

    const out: AnimeTorrent[] = []
    for (const t of torrents) {
        const isCached = !!cached && !!t.infoHash && cached.has(t.infoHash.toLowerCase())
        if (cached && onlyCached && !isCached) continue
        if (noCached && isCached) continue
        // seeders -1 means unknown (not scraped), keep those; cached ones play anyway
        if (isDead(t) && !isCached) continue
        out.push(t)
    }
    return out
}

// Puts SeaDex's best release(s) for this anime at the top of every search ("Highest quality"),
// even when it's a season pack and batches are off. When TorBox is set up in Seanime, only
// releases TorBox has cached are added; without TorBox they're added as long as someone seeds them.
async function qolPinBest(results: AnimeTorrent[], media: AnimeSmartSearchOptions["media"], want: RFWant): Promise<AnimeTorrent[]> {
    if (!media || !media.id || qolPref("pinBest", "true") !== "true") return results
    let entry: SDEntry | null = null
    try {
        entry = await sdFetchEntry(media.id)
    } catch (e) {
        return results
    }
    if (!entry) return results
    // SeaDex's best Nyaa release; when the best one is on a private tracker, its listed alternatives
    // (the same ones the "Best releases" toggle and the "Highest quality" badge show)
    const best = entry.releases.filter(r => r.isBest).length ? entry.releases.filter(r => r.isBest) : entry.releases
    if (!best.length) return results

    const cached = await qolTorBoxCached(best.map(r => r.infoHash))
    const title = media.romajiTitle || media.englishTitle || ""
    const pinned: AnimeTorrent[] = []
    let rest = results
    for (const r of best) {
        if (cached && !cached.has(r.infoHash)) continue
        const already = rest.find(t => (t.infoHash || "").toLowerCase() === r.infoHash)
        let t: AnimeTorrent
        if (already) {
            rest = rest.filter(x => x !== already)
            t = already
        } else {
            t = await sdBuildTorrent(r, title)
            if (rfActive(want) && !rfMatches(rfInfo(t.name, { dualAudio: r.dualAudio }), want)) continue
            if (!cached && t.seeders === 0) continue
            t.name = rfTagName(t.name, rfInfo(t.name, { dualAudio: r.dualAudio }))
        }
        t.isBestRelease = true
        pinned.push(t)
    }
    return pinned.concat(rest)
}


interface ProviderConfig {
    baseUrl: string
    category: string
}

interface RawTorrent {
    name: string
    link: string
    downloadUrl: string
    date: string
    seeders: string
    leechers: string
    downloads: string
    infoHash: string
    size: string
    metadata: $habari.Metadata
}

interface SmartQuery {
    query: string
    sortBy: string
}

type Torrent = AnimeTorrent & { metadata: $habari.Metadata }

//@ts-ignore
class Provider {
    canSmartSearch = true
    supportsAdult = false

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    async getLatest(): Promise<AnimeTorrent[]> {
        try {
            const url = this.buildURL("")
            console.log("nyaa: Fetching latest from " + url)
            const res = await fetch(url)
            const rssText = res.text()
            const rawTorrents = this.parseRSSFeed(rssText)
            const torrents = rawTorrents.map(t => this.toAnimeTorrent(t))
            console.log("nyaa: Found " + torrents.length + " latest torrents")
            return torrents
        } catch (error) {
            console.error("nyaa: Error fetching latest: " + (error as Error).message)
            return []
        }
    }

    async search(options: AnimeSearchOptions): Promise<AnimeTorrent[]> {
        try {
            const parsed = qolParseQuery(options.query)
            const text = parsed.text || (options.media ? (options.media.romajiTitle || options.media.englishTitle || "") : "")
            const terms = rfSearchTerms(parsed.want)
            const query = [text, terms].filter(Boolean).join(" ")
            const url = this.buildURL(query, "seeders", parsed.want.include.includes("ger"))
            console.log("nyaa: Searching for " + query)
            const res = await fetch(url)
            const rssText = res.text()
            const rawTorrents = this.parseRSSFeed(rssText)
            let torrents = this.finish(rawTorrents.map(t => this.toAnimeTorrent(t)), parsed.want, "")
            if (options.media) await sdMarkBest(torrents, options.media.id)
            torrents = await qolFinish(torrents, parsed.want)
            console.log("nyaa: Found " + torrents.length + " torrents")
            return torrents
        } catch (error) {
            console.error("nyaa: Error searching: " + (error as Error).message)
            return []
        }
    }

    async smartSearch(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        // Filter words ("bd", "dub", "-web"...) narrow the results, the rest refines the title
        const parsed = qolParseQuery(options.query)
        options = { ...options, query: parsed.text }
        const episodeMode = !options.batch && !options.bestReleases && !this.isMovie(options.media)

        // Blu-ray releases mostly come as batches; Seanime can stream one episode out of a batch
        const wantsDisc = parsed.want.include.includes("bd") || parsed.want.include.includes("remux")
        let results: AnimeTorrent[]
        if (episodeMode && wantsDisc) {
            const [episodes, batches] = await Promise.all([
                this.smartSearchFiltered(options, parsed.want),
                this.smartSearchFiltered({ ...options, batch: true }, parsed.want),
            ])
            results = [...episodes, ...batches.filter(b => !episodes.some(e => e.infoHash && e.infoHash === b.infoHash))]
        } else {
            results = await this.smartSearchFiltered(options, parsed.want)
        }
        let final = await qolFinish(results, parsed.want)

        // No single-episode release (common for older shows): show the season packs instead
        if (episodeMode && !wantsDisc && final.length === 0) {
            console.log("nyaa: No episode releases, falling back to batches")
            final = await qolFinish(await this.smartSearchFiltered({ ...options, batch: true }, parsed.want), parsed.want)
        }
        if (!options.bestReleases) final = await qolPinBest(final, options.media, parsed.want)
        return final
    }

    private isMovie(media: Media): boolean {
        return media.format === "MOVIE" && (media.episodeCount || 0) === 1
    }

    private async smartSearchFiltered(options: AnimeSmartSearchOptions, want: RFWant): Promise<AnimeTorrent[]> {
        try {
            const parsed = { want }
            const terms = rfSearchTerms(want)

            if (options.bestReleases) {
                return this.finish(await this.bestReleases(options), parsed.want, options.resolution)
            }

            const queries: (SmartQuery & { all?: boolean })[] = this.buildSmartSearchQueries(options).map(q => terms ? { ...q, query: q.query + " " + terms } : q)
            // German releases are mostly in Nyaa's "Non-English-translated" category, which the normal
            // search skips. One extra search across all categories brings them in (setting, on by default),
            // so the German filter chip and badge have something to show.
            const wantsGerman = want.include.includes("ger")
            if (!wantsGerman && !want.exclude.includes("ger") && queries.length && qolPref("includeGerman", "true") === "true") {
                // German release names rarely carry the year, so use a query without the added year
                const base = queries.find(q => !/\b(?:19|20)\d{2}\b/.test(q.query)) || queries[0]
                queries.push({ query: base.query + " (German|Deutsch|GerDub|GER)", sortBy: "seeders", all: true })
            }
            if (!queries || queries.length === 0) {
                console.warn("nyaa: Smart search: no queries generated")
                return []
            }

            console.log("nyaa: Executing " + queries.length + " smart search queries")

            // execute all queries in parallel
            const fetchPromises = queries.map(async (q) => {
                try {
                    const url = this.buildURL(q.query, q.sortBy, wantsGerman || !!q.all)
                    console.log("nyaa: [" + q.sortBy + "] " + q.query)
                    const res = await fetch(url)
                    const rssText = res.text()
                    return this.parseRSSFeed(rssText)
                } catch (e) {
                    console.error("nyaa: Query failed: " + (e as Error).message)
                    return [] as RawTorrent[]
                }
            })

            const results = await Promise.all(fetchPromises)
            const allRaw = results.flat()

            // deduplicate
            const uniqueMap = new Map<string, RawTorrent>()
            for (const t of allRaw) {
                if (t.downloadUrl && !uniqueMap.has(t.downloadUrl)) {
                    uniqueMap.set(t.downloadUrl, t)
                }
            }

            let torrents = [...uniqueMap.values()].map(t => this.toAnimeTorrent(t))
            uniqueMap.clear()

            console.log("nyaa: " + torrents.length + " unique torrents before filtering")

            // post-filtering
            const matched = this.filterSmartResults(torrents, options).map(({ metadata, ...t }) => t as AnimeTorrent)
            const filtered = this.finish(matched, parsed.want, options.resolution)
            await sdMarkBest(filtered, options.media.id)

            console.log("nyaa: " + filtered.length + " torrents after filtering")
            return filtered
        } catch (error) {
            console.error("nyaa: Smart search error: " + (error as Error).message)
            return []
        }
    }

    async getTorrentInfoHash(torrent: AnimeTorrent): Promise<string> {
        return torrent.infoHash || ""
    }

    async getTorrentMagnetLink(torrent: AnimeTorrent): Promise<string> {
        try {
            const res = await fetch(torrent.link)
            const html = res.text()
            const $ = LoadDoc(html)

            let magnetLink = ""
            $("a.card-footer-item, a[href^=\"magnet:\"]").each((i: number, el) => {
                const href = el.attr("href")
                if (href && href.startsWith("magnet:")) {
                    magnetLink = href
                    return false
                }
            })

            if (!magnetLink) {
                throw new Error("Magnet link not found on page")
            }
            return magnetLink
        } catch (error) {
            console.error("nyaa: Error fetching magnet link: " + (error as Error).message)
            throw new Error("Could not fetch magnet link for: " + torrent.name)
        }
    }

    getSettings(): AnimeProviderSettings {
        return {
            canSmartSearch: this.canSmartSearch,
            smartSearchFilters: ["batch", "episodeNumber", "resolution", "query", "bestReleases"],
            supportsAdult: false,
            type: "main",
        }
    }

    // Applies the filter words, the resolution and the standard name tags.
    private finish(torrents: AnimeTorrent[], want: RFWant, resolution: string): AnimeTorrent[] {
        const res = parseInt((resolution || "").replace(/\D/g, "")) || 0
        const out: AnimeTorrent[] = []
        for (const t of torrents) {
            const info = rfInfo(t.name)
            if (rfActive(want) && !rfMatches(info, want)) continue
            // The resolution is part of the search text, but the text can match elsewhere in a name
            if (res && info.res && info.res !== res) continue
            t.name = rfTagName(t.name, info)
            out.push(t)
        }
        return out
    }

    // "Best releases": the Nyaa releases SeaDex lists for this entry.
    private async bestReleases(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        let entry: SDEntry | null = null
        try {
            entry = await sdFetchEntry(options.media.id)
        } catch (e) {
            console.error("nyaa: SeaDex lookup failed: " + (e as Error).message)
            return []
        }
        if (!entry) return []
        const releases = entry.releases.filter(r => r.isBest).length ? entry.releases.filter(r => r.isBest) : entry.releases
        const results = await Promise.all(releases.map(async r => {
            const t: AnimeTorrent = {
                name: `[${r.releaseGroup}] ${options.media.romajiTitle || options.media.englishTitle || ""}`,
                date: r.created ? new Date(r.created.replace(" ", "T")).toISOString() : "",
                size: r.size,
                formattedSize: "",
                seeders: -1,
                leechers: 0,
                downloadCount: 0,
                link: r.url,
                downloadUrl: r.url.replace("/view/", "/download/") + ".torrent",
                infoHash: r.infoHash,
                magnetLink: "",
                resolution: "",
                isBatch: true,
                episodeNumber: -1,
                releaseGroup: r.releaseGroup,
                isBestRelease: r.isBest,
                confirmed: true,
            }
            try {
                const res = await fetch(r.url, { timeout: 10 })
                if (res.ok) {
                    const $ = LoadDoc(res.text())
                    const title = $("h3.panel-title").first().text().trim()
                    if (title) t.name = title
                    $(".panel-body .row div.col-md-1").each((i, el) => {
                        const label = el.text().trim()
                        const value = el.next().text().trim()
                        if (label === "Seeders:") t.seeders = parseInt(value) || 0
                        else if (label === "Leechers:") t.leechers = parseInt(value) || 0
                        else if (label === "Completed:" || label === "Downloads:") t.downloadCount = parseInt(value) || 0
                        else if (label === "File size:") t.formattedSize = value
                    })
                }
            } catch (e) {
                console.warn("nyaa: Could not load " + r.url + ": " + (e as Error).message)
            }
            const metadata = $habari.parse(t.name)
            t.resolution = metadata.video_resolution || ""
            t.name = rfTagName(t.name, rfInfo(t.name, { dualAudio: r.dualAudio }))
            return t
        }))
        return results
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private buildSmartSearchQueries(opts: AnimeSmartSearchOptions): SmartQuery[] {
        const { media, query: userQuery, batch, episodeNumber, resolution } = opts

        // user-provided query takes priority
        if (userQuery) {
            const q = resolution ? `${userQuery} ${resolution}` : userQuery
            return [{ query: q, sortBy: "seeders" }]
        }

        // Gather all known titles
        const allTitles = [
            media.romajiTitle || "",
            media.englishTitle || "",
            ...(media.synonyms || []),
        ].filter(Boolean)

        if (allTitles.length === 0) return []

        // normalize titles
        const processed = $scannerUtils.buildSmartSearchTitles(allTitles)
        const titles: string[] = processed.titles || []
        const season = processed.season > 0 ? processed.season : 0
        const part = processed.part > 0 ? processed.part : 0

        if (titles.length === 0) return []

        // shorter titles are less restrictive -> higher
        // Latin-script titles first: release names on Nyaa are almost always romaji/English,
        // so a short Chinese/Japanese synonym ("龙与虎") would otherwise become the main search title
        const latin = (t: string) => /[a-z]/i.test(t) ? 0 : 1
        const sorted = [...titles].sort((a, b) => latin(a) - latin(b) || a.length - b.length)

        // Very short titles ("X", "K", "Ib") match almost anything on Nyaa; add the year
        // ("X 1996") as the main search, and keep the bare title as the alternative
        const year = media.startDate && media.startDate.year ? media.startDate.year : 0
        const mainShort = [media.romajiTitle || "", media.englishTitle || ""].filter(Boolean)
            .every(t => t.replace(/[^a-z0-9]/gi, "").length <= 3)
        if (year && mainShort && sorted.length && sorted[0].length <= 3) {
            sorted.unshift(`${sorted[0]} ${year}`)
        }

        const isMovie = media.format === "MOVIE" && (media.episodeCount || 0) === 1
        const canBatch = media.status === "FINISHED" && (media.episodeCount || 0) > 0

        let queries: SmartQuery[]

        if (batch && canBatch && !isMovie) {
            queries = this.buildBatchQueries(sorted, season, part, media, resolution)
        } else if (isMovie) {
            queries = this.buildMovieQueries(sorted, resolution)
        } else {
            queries = this.buildEpisodeQueries(sorted, season, part, episodeNumber, media, resolution)
        }

        // deduplicate and cap at 5
        const seen = new Set<string>()
        const unique: SmartQuery[] = []
        for (const q of queries) {
            const key = q.query + "|" + q.sortBy
            if (!seen.has(key)) {
                seen.add(key)
                unique.push(q)
            }
            if (unique.length >= 5) break
        }

        return unique
    }

    // Build queries for single episode searches.
    //
    // 1. Shortest title + episode (broadest catch)
    // 2. Season + episode (if season > 1)
    // 3. Part + episode (if part > 1)
    // 4. Alternative title + episode (different language/variant)
    // 5. Absolute episode number (if has absoluteSeasonOffset)
    private buildEpisodeQueries(
        sorted: string[], season: number, part: number,
        episodeNumber: number, media: Media, resolution: string
    ): SmartQuery[] {
        const queries: SmartQuery[] = []
        const resStr = resolution ? ` ${resolution}` : " (360|480|720|1080)"
        const epGroup = this.buildEpisodeGroup(episodeNumber, season)
        const primary = sorted[0]
        const secondary = sorted.length > 1 ? sorted[1] : ""
        const hasAbsoluteOffset = (media.absoluteSeasonOffset || 0) > 0

        // exact phrase OR-group
        const exactGroup = this.buildExactTitleGroup(media)
        if (exactGroup) {
            queries.push({ query: `${exactGroup}${epGroup}${resStr}`, sortBy: "seeders" })
        }

        // shortest normalized title + episode
        queries.push({ query: `${primary} ${epGroup}${resStr}`, sortBy: "seeders" })

        // season qualified if season > 1
        if (season > 1) {
            const seasonQ = $scannerUtils.buildSeasonQuery(primary, season)
            queries.push({ query: `${seasonQ} ${epGroup}${resStr}`, sortBy: "seeders" })
        }

        // part qualified if part > 1
        if (part > 1) {
            const partQ = $scannerUtils.buildPartQuery(primary, part)
            queries.push({ query: `${partQ} ${epGroup}${resStr}`, sortBy: "seeders" })
        }

        // alternative title + episode
        if (secondary) {
            queries.push({ query: `${secondary} ${epGroup}${resStr}`, sortBy: "seeders" })
        }

        // absolute episode number
        if (hasAbsoluteOffset) {
            const absEp = episodeNumber + (media.absoluteSeasonOffset || 0)
            const absEpGroup = this.buildEpisodeGroup(absEp, 0, true)
            queries.push({ query: `${primary} ${absEpGroup}${resStr}`, sortBy: "seeders" })
        }

        return queries
    }

    // Build queries for batch searches.
    //
    // 1. Title + explicit batch keywords (Batch, Complete, episode ranges)
    // 2. Season + batch terms (if season > 1)
    // 3. Title + quality/disc terms common in batches
    // 4. Alternative title + batch terms
    // 5. Title-only search sorted by size
    private buildBatchQueries(
        sorted: string[], season: number, part: number,
        media: Media, resolution: string
    ): SmartQuery[] {
        const queries: SmartQuery[] = []
        const resStr = resolution ? ` ${resolution}` : " (360|480|720|1080)"
        const primary = sorted[0]
        const secondary = sorted.length > 1 ? sorted[1] : ""
        const batchTerms = this.buildBatchTerms(media)
        const discTerms = " (BD|Blu-ray|BDRip|Remux|HEVC|x265|10bit|Dual-Audio)"

        // exact phrase OR-group (if it exists) + batch keywords
        const exactGroup = this.buildExactTitleGroup(media)
        if (exactGroup) {
            queries.push({ query: `${exactGroup}${batchTerms}${resStr}`, sortBy: "size" })
        }

        // shortest normalized title + explicit batch keywords, sorted by size
        queries.push({ query: `${primary}${batchTerms}${resStr}`, sortBy: "size" })

        // season + batch or disc terms
        if (season > 1) {
            const seasonQ = $scannerUtils.buildSeasonQuery(primary, season)
            queries.push({ query: `${seasonQ}${batchTerms}${resStr}`, sortBy: "size" })
            queries.push({ query: `${seasonQ}${discTerms}${resStr}`, sortBy: "size" })
        } else if (part > 1) {
            const partQ = $scannerUtils.buildPartQuery(primary, part)
            queries.push({ query: `${partQ}${batchTerms}${resStr}`, sortBy: "size" })
        }

        // title + disc/quality terms
        queries.push({ query: `${primary}${discTerms}${resStr}`, sortBy: "size" })

        // alternative title + batch terms
        if (secondary) {
            queries.push({ query: `${secondary}${batchTerms}${resStr}`, sortBy: "size" })
        }

        // title-only search sorted by size
        queries.push({ query: `${primary}${resStr}`, sortBy: "size" })

        return queries
    }

    // Build queries for movie searches (no episode number)
    private buildMovieQueries(sorted: string[], resolution: string): SmartQuery[] {
        const queries: SmartQuery[] = []
        const resStr = resolution ? ` ${resolution}` : " (360|480|720|1080)"
        const primary = sorted[0]
        const secondary = sorted.length > 1 ? sorted[1] : ""

        queries.push({ query: `${primary}${resStr}`, sortBy: "seeders" })
        if (secondary) {
            queries.push({ query: `${secondary}${resStr}`, sortBy: "seeders" })
        }
        // Also try with common quality terms
        queries.push({ query: `${primary} (BD|Blu-ray|BDRip|HEVC)${resStr}`, sortBy: "seeders" })

        return queries
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    // Post-filter results for accuracy
    // verify episode number (relative or absolute), season, title
    // verify batch status, season, title match
    // verify title match
    private filterSmartResults(torrents: Torrent[], opts: AnimeSmartSearchOptions): Torrent[] {
        const { media, batch, episodeNumber } = opts
        const isMovie = media.format === "MOVIE" && (media.episodeCount || 0) === 1
        const expectedSeason = this.getExpectedSeason(media)
        const hasAbsoluteOffset = (media.absoluteSeasonOffset || 0) > 0
        const absEp = hasAbsoluteOffset ? episodeNumber + (media.absoluteSeasonOffset || 0) : -1
        const minDate = this.getMediaMinDate(media)

        if (batch) {
            return this.filterBatchResults(torrents, media, expectedSeason, minDate)
        }

        if (isMovie) {
            return torrents.filter(t => {
                if (!this.torrentMatchesMedia(t.name, media, 0.6, t.metadata)) return false
                if (!this.torrentAfterDate(t, minDate)) return false
                return true
            })
        }

        // Single episode filtering
        return torrents.filter(t => {
            const ep = t.episodeNumber ?? -1

            // must have an episode number
            if (ep < 0) return false

            // episode must match (relative OR absolute)
            if (ep !== episodeNumber && (absEp < 0 || ep !== absEp)) return false

            // title verification w strict threshold
            // same-franchise wrong entries (e.g. different KnY seasons)
            if (!this.torrentMatchesMedia(t.name, media, 0.75, t.metadata)) return false

            // reject torrents released before the anime started
            if (!this.torrentAfterDate(t, minDate)) return false

            // skip season verification for absolute numbering (spans seasons)
            // and skip when expectedSeason is 0 (unknown/undetected)
            if (!hasAbsoluteOffset && expectedSeason > 0) {
                const torrentSeason = this.getTorrentSeason(t.name, t.metadata)

                if (expectedSeason > 1) {
                    if (torrentSeason > 0 && torrentSeason !== expectedSeason) return false
                } else {
                    // season 1: reject if torrent explicitly indicates season 2+
                    if (torrentSeason > 1) return false
                }
            }

            // Part verification
            const expectedPart = this.getExpectedPart(media)
            if (expectedPart > 0) {
                const torrentPart = this.getTorrentPart(t.name, t.metadata)
                // If torrent explicitly indicates a different part, reject
                if (torrentPart > 0 && torrentPart !== expectedPart) return false
            } else {
                // Media has no part — reject torrents that explicitly indicate a part
                // (e.g. media is "Re:Zero" but torrent says "Part 2")
                const torrentPart = this.getTorrentPart(t.name, t.metadata)
                if (torrentPart > 1) return false
            }

            return true
        })
    }

    // Filter batch results specifically.
    // must be a batch AND must match the anime title.
    private filterBatchResults(torrents: Torrent[], media: Media, expectedSeason: number, minDate: number): Torrent[] {
        return torrents.filter(t => {
            const ep = t.episodeNumber ?? -1
            const containsComplete = this.torrentContainsCompleteKeywords(t.name)

            // must be a batch (multi-episode range or no-episode with title match)
            const isBatch = t.isBatch || (ep === -1 && this.torrentMatchesMedia(t.name, media, 0.6, t.metadata))
            if (!isBatch) return false

            // must not be a single episode
            if (ep > 0) return false

            // title must match the anime (batch titles are often shortened)
            if (!this.torrentMatchesMedia(t.name, media, 0.6, t.metadata)) return false

            // reject torrents from before the anime started airing
            if (!this.torrentAfterDate(t, minDate)) return false

            // complete series -> probably the correct one
            if (containsComplete) {
                return true
            }

            // season verification for batches, only when we detected a season
            if (expectedSeason > 0) {
                const torrentSeason = this.getTorrentSeason(t.name, t.metadata)
                const multiSeasonRange = this.getMultiSeasonRange(t.name)

                if (multiSeasonRange) {
                    // multi-season pack: expected season must be within the range
                    if (expectedSeason < multiSeasonRange[0] || expectedSeason > multiSeasonRange[1]) return false
                } else if (expectedSeason > 1) {
                    // expecting season > 1: reject if torrent has a different season
                    // OR has no season indicator (no-season batch = almost certainly S1?)
                    if (torrentSeason !== expectedSeason && !containsComplete) return false
                } else {
                    // season 1: reject if torrent explicitly indicates season 2+
                    if (torrentSeason > 1 && !containsComplete) return false
                }
            }

            // Part verification for batches
            const expectedPart = this.getExpectedPart(media)
            if (expectedPart > 0) {
                const torrentPart = this.getTorrentPart(t.name, t.metadata)
                // If torrent explicitly indicates a different part, reject (unless complete)
                if (torrentPart > 0 && torrentPart !== expectedPart && !containsComplete) return false
            } else {
                // Media has no part — reject batches that explicitly indicate a part > 1
                // (e.g. searching for full "Re:Zero" but torrent says "Part 2")
                // unless it's marked as complete
                const torrentPart = this.getTorrentPart(t.name, t.metadata)
                if (torrentPart > 1 && !containsComplete) return false
            }

            return true
        })
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private getMediaMinDate(media: Media): number {
        if (!media.startDate || !media.startDate.year) return 0
        const year = media.startDate.year
        const month = (media.startDate.month || 1) - 1 // JS months are 0-indexed
        const day = media.startDate.day || 1
        const startDate = new Date(year, month, day)
        // Subtract 3 months as delta
        startDate.setMonth(startDate.getMonth() - 3)
        return startDate.getTime()
    }

    // returns true if no minDate is set (0) or if the torrent is after the date
    private torrentAfterDate(torrent: AnimeTorrent, minDate: number): boolean {
        if (minDate <= 0) return true // no date constraint
        if (!torrent.date) return true // no date info on torrent, allow it
        try {
            const torrentTime = new Date(torrent.date).getTime()
            if (isNaN(torrentTime)) return true // can't parse, allow it
            return torrentTime >= minDate
        } catch {
            return true
        }
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private getExpectedSeason(media: Media): number {
        const titles = [
            media.romajiTitle || "",
            media.englishTitle || "",
            ...(media.synonyms || []),
        ].filter(Boolean)

        for (const t of titles) {
            const s = $scannerUtils.extractSeasonNumber(t)
            if (s > 0) return s
        }
        return 0
    }

    // extract season number from a torrent name
    private getTorrentSeason(torrentName: string, metadata: $habari.Metadata): number {
        // check habari season_number first
        if (metadata.season_number && metadata.season_number.length > 0) {
            const s = parseInt(metadata.season_number[0])
            if (s > 0) return s
        }

        // fallback to comprehensive extraction
        return $scannerUtils.extractSeasonNumber(torrentName)
    }

    private getExpectedPart(media: Media): number {
        const titles = [
            media.romajiTitle || "",
            media.englishTitle || "",
            ...(media.synonyms || []),
        ].filter(Boolean)

        for (const t of titles) {
            const p = $scannerUtils.extractPartNumber(t)
            if (p > 0) return p
        }
        return 0
    }

    // extract part number from a torrent name
    private getTorrentPart(torrentName: string, metadata: $habari.Metadata): number {
        if (metadata.part_number && metadata.part_number.length > 0) {
            // If multiple parts detected (e.g. "Part 1 & 2"), return -1 to signal multi-part
            if (metadata.part_number.length > 1) return -1
            const p = parseInt(metadata.part_number[0])
            if (p > 0) return p
        }

        // fallback to comprehensive extraction
        return $scannerUtils.extractPartNumber(torrentName)
    }

    // verify that a torrent name matches the anime using weighted token matching
    // using 0.75 for episode search (strict, can rejects wrong series)
    // and 0.6 for batch search (allows shortened titles)
    private torrentMatchesMedia(torrentName: string, media: Media, threshold: number, metadata: $habari.Metadata): boolean {
        const parsedTitle = metadata.title || metadata.formatted_title || ""
        if (!parsedTitle) return false

        const mediaTitles = [
            media.romajiTitle || "",
            media.englishTitle || "",
            ...(media.synonyms || []),
        ].filter(Boolean)

        // Very short titles ("X", "K"): the release name has to start with one of the anime's
        // titles, or "Hunter x Hunter" would count as "X"
        // (only when the main titles themselves are that short, not an abbreviation among the synonyms)
        const mainTitles = [media.romajiTitle || "", media.englishTitle || ""].filter(Boolean)
        if (mainTitles.length && mainTitles.every(t => t.replace(/[^a-z0-9]/gi, "").length <= 3)) {
            const simple = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
            const name = simple(torrentName.replace(/^\s*(?:\[[^\]]*\]\s*)+/, ""))
            return mediaTitles.some(t => { const st = simple(t); return st && (name === st || name.startsWith(st + " ")) })
        }

        for (const mediaTitle of mediaTitles) {
            const ratio = $scannerUtils.compareTitles(parsedTitle, mediaTitle)
            if (ratio >= threshold) return true
        }

        return false
    }


    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private torrentContainsCompleteKeywords(name: string): boolean {
        return /\bcomplete\s+series\b/i.test(name)
    }

    // extract the season range from a multi-season batch torrent name
    // returns [startSeason, endSeason] if detected
    // e.g. "Season 1-3", "Seasons 1~4", "S01-S03", "S1-4", "Complete Series"
    private getMultiSeasonRange(name: string): [number, number] | null {
        let m = name.match(/\bseasons?\s*(\d+)\s*[-~]\s*(\d+)/i)
        if (m) {
            const s = parseInt(m[1]), e = parseInt(m[2])
            if (e > s && s >= 1) return [s, e]
        }

        // "S01-S03", "S1~S3", "S1-4" (second S is optional)
        m = name.match(/\bS(\d{1,2})\s*[-~]\s*S?(\d{1,2})\b/i)
        if (m) {
            const s = parseInt(m[1]), e = parseInt(m[2])
            if (e > s && s >= 1) return [s, e]
        }

        if (/\bcomplete\s+series\b/i.test(name)) return [1, 99]

        return null
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private buildExactTitleGroup(media: Media): string {
        let titles = [media.romajiTitle || "", media.englishTitle || "", ...(media.synonyms || [])].filter(Boolean)
        const season = this.getExpectedSeason(media)

        titles = titles.map(t => {
            let clean = t.replace(/:/g, " ").replace(/-/g, " ").trim()
            clean = clean.replace(/×/g, " x ").replace(/＊/g, " * ")
            clean = clean.replace(/[()[\]{}|"'~?\\^!]/g, "") // remove syntax breakers
            clean = clean.replace(/\s+/g, " ")
            clean = clean.toLowerCase()
            if (season !== 0) {
                clean = clean.replace(/\biii\b/gi, "").replace(/\bii\b/gi, "")
            }
            return clean.trim()
        }).filter(Boolean)

        titles = [...new Set(titles)].slice(0, 3)
        if (titles.length === 0) return ""

        return `(${titles.map(t => `"${t}"`).join("|")})`
    }

    // Build an episode number OR group.
    // e.g. "05", "E05", "EP05", "EP5", "E05v2", "05v2", "S02E05"
    private buildEpisodeGroup(ep: number, season?: number, isAbsolute: boolean = false): string {
        const padded = this.zeropad(ep)
        let terms = [`${padded}`, `E${padded}`, `EP${padded}`, `EP${ep}`]

        if (!isAbsolute) {
            const actualSeason = (season && season > 0) ? season : 1;
            const sPadded = this.zeropad(actualSeason)
            terms.push(`S${sPadded}E${padded}`)
        }

        terms = [...new Set(terms)]
        return `(${terms.join("|")})`
    }

    // Build batch search terms — explicit keywords and episode ranges.
    private buildBatchTerms(media: Media): string {
        const epCount = this.zeropad(media.episodeCount || 0)
        const parts = [
            `"Batch"`,
            `"Complete"`,
            `"01 - ${epCount}"`,
            `"01-${epCount}"`,
            `"01 ~ ${epCount}"`,
            `"01~${epCount}"`,
            `"E01-E${epCount}"`,

            // `"S1-2"`, `"S01-02"`, `"S01 - 02"`, `"S01-S02"`, `"S01 - S02"`, `"S01 ~ S02"`, `"S01 ~ 02"`, `"S01~S02"`,
            // `"S1-3"`, `"S01-03"`, `"S01 - 03"`, `"S01-S03"`, `"S01 - S03"`, `"S01 ~ S03"`, `"S01 ~ 03"`, `"S01~S03"`, `"S1+S2+S3"`, `"S01+S02+S03"`,
            // `"S1-4"`, `"S01-04"`, `"S01 - 04"`, `"S01-S04"`, `"S01 - S04"`, `"S01 ~ S04"`, `"S01 ~ 04"`, `"S01~S04"`, `"S1+S2+S3+S4"`, `"S01+S02+S03+S04"`,
            // `"S1-5"`, `"S01-05"`, `"S01 - 05"`, `"S01-S05"`, `"S01 - S05"`, `"S01 ~ S05"`, `"S01 ~ 05"`, `"S01~S05"`,
        ]
        return ` (${(media.episodeCount ? parts : parts.slice(0, 2)).join("|")})`
    }

    private zeropad(v: number): string {
        const s = String(v)
        return s.length < 2 ? "0" + s : s
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private getProviderSettings(): ProviderConfig {
        let url: string = $getUserPreference("apiUrl") || "nyaa.si"
        if (!url.startsWith("http")) {
            url = "https://" + url
        }
        return {
            baseUrl: url.replace(/\/$/, ""),
            category: $getUserPreference("category") || "1_2",
        }
    }

    private buildURL(query: string, sortBy: string = "seeders", allCategories: boolean = false): string {
        const settings = this.getProviderSettings()
        const baseUrl = settings.baseUrl
        // Many German releases are listed under "Non-English-translated", so search all anime then
        const category = allCategories ? "1_0" : settings.category
        const queryString = `page=rss&q=${encodeURIComponent(query)}&c=${category}&f=0&s=${sortBy}&o=desc`
        return `${baseUrl}/?${queryString}`
    }

    private parseRSSFeed(rssText: string): RawTorrent[] {
        const torrents: RawTorrent[] = []

        // The feed escapes characters ("Journey&#39;s End", "&amp;")
        const decode = (v: string): string => v
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
            .replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

        const getTagContent = (xml: string, tag: string): string => {
            const regex = new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`)
            const match = xml.match(regex)
            return match ? decode(match[1].trim()) : ""
        }

        const getNyaaTagContent = (xml: string, tag: string): string => {
            const regex = new RegExp(`<nyaa:${tag}[^>]*>([^<]*)</nyaa:${tag}>`)
            const match = xml.match(regex)
            return match ? match[1].trim() : ""
        }

        const itemRegex = /<item>([\s\S]*?)<\/item>/g
        let match

        while ((match = itemRegex.exec(rssText)) !== null) {
            const itemXml = match[1]
            const name = getTagContent(itemXml, "title")
            if (!name) continue
            const metadata = $habari.parse(name)
            torrents.push({
                name: name,
                link: getTagContent(itemXml, "guid"),
                downloadUrl: getTagContent(itemXml, "link"),
                date: getTagContent(itemXml, "pubDate"),
                seeders: getNyaaTagContent(itemXml, "seeders"),
                leechers: getNyaaTagContent(itemXml, "leechers"),
                downloads: getNyaaTagContent(itemXml, "downloads"),
                infoHash: getNyaaTagContent(itemXml, "infoHash"),
                size: getNyaaTagContent(itemXml, "size"),
                metadata: metadata,
            })
        }

        return torrents
    }

    //////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

    private toAnimeTorrent(t: RawTorrent): Torrent {
        const seeders = parseInt(t.seeders) || 0
        const leechers = parseInt(t.leechers) || 0
        const downloads = parseInt(t.downloads) || 0

        let formattedDate = ""
        try {
            const parsedDate = new Date(t.date)
            if (!isNaN(parsedDate.getTime())) {
                formattedDate = parsedDate.toISOString()
            }
        } catch (e) { }

        let sizeInBytes = 0
        const sizeMatch = t.size.match(/([\d.]+)\s*([KMGT]?i?B)/i)
        if (sizeMatch) {
            const sz = parseFloat(sizeMatch[1])
            const unit = sizeMatch[2].toUpperCase()
            if (unit.endsWith("IB")) {
                if (unit.startsWith("M")) sizeInBytes = sz * Math.pow(1024, 2)
                else if (unit.startsWith("G")) sizeInBytes = sz * Math.pow(1024, 3)
                else if (unit.startsWith("T")) sizeInBytes = sz * Math.pow(1024, 4)
                else sizeInBytes = sz * 1024
            } else {
                if (unit.startsWith("M")) sizeInBytes = sz * Math.pow(1000, 2)
                else if (unit.startsWith("G")) sizeInBytes = sz * Math.pow(1000, 3)
                else if (unit.startsWith("T")) sizeInBytes = sz * Math.pow(1000, 4)
                else sizeInBytes = sz * 1000
            }
        }

        let episode = -1
        if (t.metadata.episode_number && t.metadata.episode_number.length >= 1) {
            episode = parseInt(t.metadata.episode_number[0]) || -1
        }

        let isBatchByGuess = false
        if (t.metadata.episode_number && t.metadata.episode_number.length > 1) {
            const first = parseInt(t.metadata.episode_number[0]) || 0
            const last = parseInt(t.metadata.episode_number[t.metadata.episode_number.length - 1]) || 0
            if (last > first && (last - first) <= 50) {
                isBatchByGuess = true
            }
        }

        if (isBatchByGuess) {
            episode = -1
        }

        return {
            name: t.name,
            date: formattedDate,
            size: Math.round(sizeInBytes),
            formattedSize: t.size,
            seeders: seeders,
            leechers: leechers,
            downloadCount: downloads,
            link: t.link,
            downloadUrl: t.downloadUrl,
            infoHash: t.infoHash,
            magnetLink: "",
            resolution: t.metadata.video_resolution || "",
            isBatch: isBatchByGuess,
            episodeNumber: episode,
            releaseGroup: t.metadata.release_group || "",
            isBestRelease: false,
            confirmed: false,
            metadata: t.metadata,
        }
    }

}
