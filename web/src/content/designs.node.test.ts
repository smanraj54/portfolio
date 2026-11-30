/**
 * Holds the architecture pages in `web/public/designs` to the content that
 * links them, and to the two rules they were published under.
 *
 * 1. Every `diagram.href` in the content points at a page that ships, and every
 *    page there is linked from a project. CloudFront answers a missing path with
 *    `index.html` at 200 (PROJECT_CONTEXT.md §4), so a typo would render the app
 *    instead of the diagram with no error anywhere; and a page nothing links to
 *    is one nobody remembers to keep true.
 *
 * 2. The pages load nothing from another origin. They are part of this site and
 *    use its self-hosted fonts, the same as the app.
 *
 * 3. No employer-internal system names. The Explore Brand Selection page was
 *    redrawn from an internal diagram, with every internal service, data store,
 *    team and table name swapped for a plain description. The names are checked
 *    by SHA-256 of each lowercased word, so this test does not publish the very
 *    words it keeps off the site. To add one, append the hash of the lowercased
 *    word: `printf '%s' word | shasum -a 256`.
 *
 * A node test rather than a jsdom one because it compares the JSON against the
 * disk, as `about.node.test.ts` does for the project screenshots.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const resolve = (relative: string): string =>
  fileURLToPath(new URL(relative, import.meta.url))

interface RawProject {
  id: string
  diagram?: { href: string; label: string }
}

const readJson = (name: string): unknown =>
  JSON.parse(readFileSync(resolve(`./data/${name}`), 'utf8'))

const experience = readJson('experience.json') as { roles: { projects?: RawProject[] }[] }
const education = readJson('education.json') as { degrees: { projects?: RawProject[] }[] }
const about = readJson('about.json') as { projects: RawProject[] }

/** Every project on the site, wherever it nests. */
const projects: RawProject[] = [
  ...experience.roles.flatMap((role) => role.projects ?? []),
  ...education.degrees.flatMap((degree) => degree.projects ?? []),
  ...about.projects,
]

const linked = projects.filter(
  (project): project is RawProject & { diagram: NonNullable<RawProject['diagram']> } =>
    project.diagram !== undefined,
)

const DESIGNS_DIR = resolve('../../public/designs')
const pages = readdirSync(DESIGNS_DIR).filter((name) => name.endsWith('.html'))
/** The pages plus the stylesheet and script they share. */
const files = readdirSync(DESIGNS_DIR).filter((name) => /\.(html|css|js)$/.test(name))
const read = (name: string): string => readFileSync(`${DESIGNS_DIR}/${name}`, 'utf8')

/** Lowercased words, hashed. Never the words themselves; see the header. */
const INTERNAL_NAME_HASHES = new Set([
  '754eb57a10ffe2148f31f48e7badb4e7744c153a610b767376c46ee6c27530b0',
  'b1a704873bce26f990e54e2cb3fcf70f88d74e97ccc2fe706db0b1e598d3f4b4',
  '672f9af93ebffb90101a9ee0a61ad3e1dc53c1461727c256fe0c61769a7037ab',
  'cdf30c6b345276278bedc7bcedd9d5582f5b8e0c1dd858f46ef4ea231f92731d',
  '6cced0ee8e89fcb5e0ea5889e9938e3c9852f4543c453d4f1eb746de0f1dd792',
  '2c6a093063d428d7a214da66a501228296c037daed5d1f4e8b792c68cc0644f4',
  '18a5014246a814ff34554c720a762ac0bebb2f022ea8e436b6339ffe02344d1c',
  '0766383c997e4dea10f04aa2854a891ebbd85d3f1ea9956f634c6386ad91e8f2',
  '0c4243c45502e6c965536517cc132e91c66ebfe8155a47aaa6cfdeab35b24664',
  '81628bd7112dfcce95b74d65df635d330e142e1ff435050f58c386f1fa35eec2',
  '4da64b1c49fbebe4998eb0c43bd3838369ac274e2e2b0bff00db9a79390b6ae3',
  'b8b42d30bdeb0fda93dadac5bcd6888975644b277000f9885d939c27226bec4c',
])

const sha256 = (word: string): string => createHash('sha256').update(word).digest('hex')

describe('architecture pages agree with the content that links them', () => {
  it('has diagrams to check', () => {
    // Guards the loops below from passing over an empty list.
    expect(linked.length).toBeGreaterThan(0)
  })

  it('points every diagram link at a page that ships', () => {
    for (const project of linked) {
      expect(
        existsSync(resolve(`../../public${project.diagram.href}`)),
        `${project.id}: web/public${project.diagram.href} does not exist`,
      ).toBe(true)
    }
  })

  it('ships a dark and a light preview for every page', () => {
    // The project row shows `previews/<name>-<theme>.webp` (DiagramPreview in
    // ProjectParts.tsx). A missing one would be a broken image in that theme
    // only, which is easy to never see. `node scripts/design-previews.mjs`.
    for (const page of pages) {
      const name = page.replace(/\.html$/, '')
      for (const theme of ['dark', 'light']) {
        expect(
          existsSync(`${DESIGNS_DIR}/previews/${name}-${theme}.webp`),
          `web/public/designs/previews/${name}-${theme}.webp is missing; run node scripts/design-previews.mjs`,
        ).toBe(true)
      }
    }
  })

  it('links every page in web/public/designs from a project', () => {
    const hrefs = new Set(linked.map((project) => project.diagram.href))
    for (const page of pages) {
      expect(hrefs.has(`/designs/${page}`), `/designs/${page} is not linked from any project`).toBe(
        true,
      )
    }
  })
})

describe('architecture pages stay publishable', () => {
  it('loads nothing from another origin', () => {
    const external = /(?:\b(?:src|href)\s*=\s*["']?|url\(\s*["']?)(?:[a-z]+:)?\/\//i
    for (const file of files) {
      expect(read(file), `designs/${file} references another origin`).not.toMatch(external)
    }
  })

  it('names no employer-internal system', () => {
    for (const file of files) {
      const words = new Set(read(file).toLowerCase().split(/[^a-z0-9]+/))
      const found = [...words].filter((word) => INTERNAL_NAME_HASHES.has(sha256(word)))
      expect(found, `designs/${file} contains internal names`).toEqual([])
    }
  })
})
