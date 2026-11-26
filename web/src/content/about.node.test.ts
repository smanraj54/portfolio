/**
 * Holds the project screenshots named in `data/about.json` to the files in
 * `web/public`.
 *
 * A standalone project's preview frame shows its screenshot once `image` is
 * set, and a placeholder while it is null. The failure worth guarding is the
 * quiet one: CloudFront answers any missing path with `index.html` at 200
 * (PROJECT_CONTEXT.md §4), so an `image.src` with a typo in it ships an <img>
 * fed an HTML page — a broken image, with no error anywhere to say so.
 *
 * Each project has one conventional slot, `public/projects/<id>-cover.webp`,
 * which is what lets the check run in both directions: a set `image` must point
 * at a file that exists, and a file sitting in its slot must not be ignored
 * while the JSON still says null. The second half is what tells whoever drops
 * the screenshot in the one edit they still have to make.
 *
 * A node test rather than a jsdom one because it compares the JSON against the
 * disk, as `profile.node.test.ts` does for `index.html`. The JSON is read raw
 * rather than imported so a slot can be checked even when its `image` is null.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const resolve = (relative: string): string =>
  fileURLToPath(new URL(relative, import.meta.url))

const about = JSON.parse(readFileSync(resolve('./data/about.json'), 'utf8')) as {
  projects: { id: string; image: { src: string; alt: string } | null }[]
}

/** The path the page would request a project's screenshot by. */
const slotFor = (id: string): string => `/projects/${id}-cover.webp`

/** Where a root-relative path is served from: `web/public`. */
const onDisk = (src: string): string => resolve(`../../public${src}`)

describe('about.json project screenshots agree with web/public', () => {
  it('has projects to check', () => {
    // Guards the two loops below from passing over an empty list.
    expect(about.projects.length).toBeGreaterThan(0)
  })

  it('points every screenshot that is set at a file that ships', () => {
    for (const project of about.projects) {
      if (project.image === null) continue
      expect(
        existsSync(onDisk(project.image.src)),
        `${project.id}: web/public${project.image.src} does not exist`,
      ).toBe(true)
    }
  })

  it('leaves no screenshot in its slot while the JSON still says null', () => {
    for (const project of about.projects) {
      if (project.image !== null) continue
      const slot = slotFor(project.id)
      expect(
        existsSync(onDisk(slot)),
        `${project.id}: web/public${slot} is there but "image" is still null — ` +
          `set it to { "src": "${slot}", "alt": "…" } in about.json`,
      ).toBe(false)
    }
  })
})
