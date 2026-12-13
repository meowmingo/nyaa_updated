/// <reference path="../../goja_plugin_types/plugin.d.ts" />

// Cached Badge: adds a green "Cached" badge (like the pink "Highest quality" one) to torrent results
// that your debrid service (e.g. TorBox) already has. Seanime already knows this and shows a small
// speedometer icon in the corner of those results; this plugin only makes it a clear green badge.
// It reads nothing from your account and sends nothing anywhere: it only changes how the page looks.

function init() {
    $ui.register((ctx) => {
        // The row with "Highest quality", seeders and size, inside results that have Seanime's cached icon
        const ROW = "[data-torrent-preview-item]:has([data-torrent-preview-item-debrid-cached-badge]) [data-torrent-preview-item-subcontent] > div"

        const BADGE_CSS = [
            "order:-1", "display:inline-flex", "align-items:center", "gap:0.35rem",
            "background:#15803d", "color:#ffffff", "border-radius:var(--radius-md, 0.5rem)",
            "font-size:0.8rem", "font-weight:600", "line-height:1", "padding:0.35rem 0.6rem",
            "white-space:nowrap", "letter-spacing:0.01em",
        ].join(";")

        const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>'

        async function addBadge(row) {
            try {
                const existing = await row.queryOne("[data-green-cached-badge]")
                if (existing) return
                const badge = await ctx.dom.createElement("span")
                badge.setAttribute("data-green-cached-badge", "true")
                badge.setAttribute("title", "Instantly available on your debrid service")
                badge.setCssText(BADGE_CSS)
                badge.setInnerHTML(ICON + "<span>Cached</span>")
                row.append(badge)
            } catch (e) {
                console.error("Cached Badge: " + e)
            }
        }

        ctx.dom.onReady(() => {
            ctx.dom.observe(ROW, (rows) => {
                for (const row of rows) addBadge(row)
            })
        })
    })
}
