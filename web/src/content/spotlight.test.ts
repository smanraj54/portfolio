/**
 * `findSpotlight` — which project the site chrome links to, and the one rule
 * about it: no more than one. Plus what the shipped content resolves to, since
 * that link is on every page.
 */
import { describe, expect, it } from 'vitest'
import { aboutArticles } from '@/content/about'
import { ContentError } from '@/content/parse'
import { SECTIONS } from '@/content/sections'
import { findSpotlight, spotlight } from '@/content/spotlight'
import type { SectionDef, SectionId, StandaloneProject } from '@/types/content'

function project(id: string, overrides: Partial<StandaloneProject> = {}): StandaloneProject {
  return {
    id,
    name: id,
    framing: 'A garden planner.',
    tags: ['Rust'],
    bullets: ['Syncs offline.'],
    role: 'Solo project',
    dates: { start: { year: 2025, month: 3 }, end: null },
    link: { href: `https://${id}.example.com`, label: 'Visit live site' },
    image: null,
    ...overrides,
  }
}

/** A real section with its articles swapped for one projects article. */
function sectionWith(id: SectionId, items: StandaloneProject[]): SectionDef {
  const base = SECTIONS.find((section) => section.id === id)
  if (!base) throw new Error(`no section "${id}"`)
  return { ...base, articles: [{ kind: 'projects', id: `${id}-projects`, items }] }
}

const LIT = { spotlight: { label: 'Orchard Planner', shortLabel: 'Orchard' } }

describe('findSpotlight', () => {
  it('is null when no project sets it', () => {
    expect(findSpotlight([sectionWith('about', [project('orchard')])])).toBeNull()
  })

  it("resolves the labels and the project's own link", () => {
    expect(
      findSpotlight([sectionWith('about', [project('plots'), project('orchard', LIT)])]),
    ).toEqual({
      label: 'Orchard Planner',
      shortLabel: 'Orchard',
      href: 'https://orchard.example.com',
    })
  })

  it('finds it in any section, not only About', () => {
    expect(
      findSpotlight([
        sectionWith('about', [project('plots')]),
        sectionWith('experience', [project('orchard', LIT)]),
      ])?.href,
    ).toBe('https://orchard.example.com')
  })

  it('refuses a second spotlight, naming both projects', () => {
    expect(() =>
      findSpotlight([
        sectionWith('about', [project('orchard', LIT)]),
        sectionWith('experience', [project('plots', LIT)]),
      ]),
    ).toThrow(
      new ContentError(
        'content/data: at most one project may set "spotlight", but 2 do: orchard, plots',
      ),
    )
  })
})

describe('the shipped spotlight', () => {
  it('links to the live site the About card links to, from the same field', () => {
    const projects = aboutArticles.flatMap((article) =>
      article.kind === 'projects' ? article.items : [],
    )
    const lit = projects.find((item) => item.spotlight)

    expect(lit?.id).toBe('taabish-memories')
    expect(spotlight).toEqual({
      label: 'Taabish Memories',
      shortLabel: 'Taabish',
      href: 'https://taabish.manrajsingh.ca',
    })
    expect(spotlight?.href).toBe(lit?.link.href)
  })
})
