#!/usr/bin/env node
/**
 * Renders the thumbnail each architecture page shows on its project row.
 *
 *   cd web && node scripts/design-previews.mjs
 *
 * For every `public/designs/<name>.html` this writes
 * `public/designs/previews/<name>-dark.webp` and `<name>-light.webp`: the
 * page's own SVG board, drawn with the page's own stylesheet in each theme, on
 * the same dotted backdrop the page frames it with. Run it again after editing
 * a board, or the row keeps showing the old drawing.
 *
 * The board is lifted out of the page rather than the page being screenshotted,
 * so the capture is the diagram alone, at its full extent, with no intro text,
 * toolbar or "Fit" zoom deciding what is in frame.
 *
 * No dependencies: it drives an installed Chrome in headless mode, which writes
 * webp itself. Set CHROME to point somewhere else.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = fileURLToPath(new URL('..', import.meta.url))
const PUBLIC = join(WEB, 'public')
const DESIGNS = join(PUBLIC, 'designs')
const OUT = join(DESIGNS, 'previews')

/** CSS px. The row shows it at ~300-400px, so this is 2.4-3x for sharp HiDPI. */
const WIDTH = 960
/** Breathing room around the board, matching the page's `.scroll` padding. */
const PAD = 16

const CHROME =
  process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/**
 * board.css loads the fonts from `/fonts/…`, which means nothing to a page
 * opened from disk. Inlined as data URLs, so the capture uses the site's real
 * type instead of a system fallback.
 */
const css = readFileSync(join(DESIGNS, 'board.css'), 'utf8').replace(
  /url\("\/fonts\/([^"]+)"\)/g,
  (_match, file) =>
    `url("data:font/woff2;base64,${readFileSync(join(PUBLIC, 'fonts', file)).toString('base64')}")`,
)

const work = mkdtempSync(join(tmpdir(), 'design-previews-'))
mkdirSync(OUT, { recursive: true })

try {
  for (const page of readdirSync(DESIGNS).filter((name) => name.endsWith('.html'))) {
    const name = page.replace(/\.html$/, '')
    const html = readFileSync(join(DESIGNS, page), 'utf8')

    // The board has no <svg> nested inside it, so the first close tag is its own.
    const svg = html.match(/<svg id="hld"[\s\S]*?<\/svg>/)?.[0]
    const viewBox = svg?.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/)
    if (!svg || !viewBox) throw new Error(`${page}: no <svg id="hld" viewBox="0 0 w h">`)

    const boardHeight = Math.round((WIDTH - 2 * PAD) * (Number(viewBox[2]) / Number(viewBox[1])))
    const height = boardHeight + 2 * PAD

    for (const theme of ['dark', 'light']) {
      const source = join(work, `${name}-${theme}.html`)
      const target = join(OUT, `${name}-${theme}.webp`)

      writeFileSync(
        source,
        `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>${css}
        html, body { margin: 0; overflow: hidden; }
        body {
          padding: ${PAD}px;
          background-color: var(--board);
          background-image: radial-gradient(var(--dots) 1px, transparent 1.2px);
          background-size: 22px 22px;
        }
        .hld { width: ${WIDTH - 2 * PAD}px; height: ${boardHeight}px; }
        </style></head><body>${svg}</body></html>`,
      )

      execFileSync(
        CHROME,
        [
          '--headless',
          '--hide-scrollbars',
          '--force-device-scale-factor=1',
          `--user-data-dir=${join(work, 'profile')}`,
          `--window-size=${WIDTH},${height}`,
          // Lets the inlined fonts finish decoding before the shot is taken.
          '--virtual-time-budget=3000',
          `--screenshot=${target}`,
          `file://${source}`,
        ],
        { stdio: 'pipe' },
      )
      console.log(`wrote public/designs/previews/${name}-${theme}.webp (${WIDTH}x${height})`)
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
