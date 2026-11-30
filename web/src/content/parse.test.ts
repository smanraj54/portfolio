/**
 * `parseStandaloneProjects` — the rules a standalone project's JSON is held to.
 *
 * The shipped content only ever exercises the passing path, so the rules that
 * exist to stop a bad edit are pinned here directly: the live link must be an
 * absolute https URL, a screenshot must be a path into `web/public` rather than
 * another site's image, and a spotlight's short label must be how its label
 * starts.
 */
import { describe, expect, it } from 'vitest'
import { ContentError, parseStandaloneProjects } from '@/content/parse'

function raw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'orchard',
    name: 'Orchard',
    role: 'Solo project',
    dates: { start: { year: 2025, month: 3 }, end: null },
    framing: 'A garden planner.',
    tags: ['Rust'],
    bullets: ['Syncs offline.'],
    link: { href: 'https://orchard.example.com', label: 'Visit live site' },
    image: null,
    ...overrides,
  }
}

const parse = (project: Record<string, unknown>) =>
  parseStandaloneProjects([project], 'test.json .projects')

describe('parseStandaloneProjects', () => {
  it('parses the full shape and leaves absent optional keys absent', () => {
    const [project] = parse(raw())

    expect(project).toMatchObject({
      id: 'orchard',
      role: 'Solo project',
      dates: { start: { year: 2025, month: 3 }, end: null },
      link: { href: 'https://orchard.example.com', label: 'Visit live site' },
      image: null,
    })
    for (const key of ['hint', 'source', 'metrics']) expect(project).not.toHaveProperty(key)
    expect(project.link).not.toHaveProperty('note')
  })

  it.each([
    ['plain http', 'http://orchard.example.com'],
    ['a relative path', '/orchard'],
    ['a bare host', 'orchard.example.com'],
    ['a scheme with nothing after it', 'https://'],
  ])('refuses %s as the live link, naming the field', (_case, href) => {
    expect(() =>
      parse(raw({ link: { href, label: 'Visit live site' } })),
    ).toThrow(
      new ContentError(
        `content/data: test.json .projects[0].link.href must be an absolute https:// URL, got ${JSON.stringify(href)}`,
      ),
    )
  })

  it('requires the image key, and says null is allowed', () => {
    const project = raw()
    delete project.image

    expect(() => parse(project)).toThrow(/\.image must be null, or an object with `src` and `alt`/)
  })

  it.each([
    ['an absolute URL', 'https://elsewhere.example.com/shot.webp'],
    ['a protocol-relative URL', '//elsewhere.example.com/shot.webp'],
    ['a path relative to the page', 'projects/shot.webp'],
  ])('refuses %s as a screenshot, so nothing is hot-linked', (_case, src) => {
    expect(() => parse(raw({ image: { src, alt: 'A screenshot' } }))).toThrow(
      /\.image\.src must be a root-relative path into web\/public/,
    )
  })

  it('requires alt text with a screenshot', () => {
    expect(() =>
      parse(raw({ image: { src: '/projects/orchard-cover.webp', alt: ' ' } })),
    ).toThrow(/\.image\.alt must be a non-empty string/)
  })

  it('keeps the base project rules, such as at least one bullet', () => {
    expect(() => parse(raw({ bullets: [] }))).toThrow(/\.bullets must be a non-empty array/)
  })

  it('reads a spotlight, and leaves it absent when the key is', () => {
    expect(parse(raw())[0]).not.toHaveProperty('spotlight')

    const [project] = parse(raw({ spotlight: { label: 'Orchard Planner', shortLabel: 'Orchard' } }))
    expect(project.spotlight).toEqual({ label: 'Orchard Planner', shortLabel: 'Orchard' })
  })

  it('accepts a short label that is the whole label', () => {
    const [project] = parse(raw({ spotlight: { label: 'Orchard', shortLabel: 'Orchard' } }))
    expect(project.spotlight?.shortLabel).toBe('Orchard')
  })

  it.each([
    ['a later word', 'Planner'],
    ['half a word', 'Orch'],
    ['more than the label', 'Orchard Planner Pro'],
    ['other words', 'Visit'],
  ])('refuses %s as the short label, so the visible words start the name', (_case, shortLabel) => {
    expect(() => parse(raw({ spotlight: { label: 'Orchard Planner', shortLabel } }))).toThrow(
      new ContentError(
        `content/data: test.json .projects[0].spotlight.shortLabel must be the first word or words of .label ("Orchard Planner"), got ${JSON.stringify(shortLabel)}`,
      ),
    )
  })

  it('requires both spotlight labels', () => {
    expect(() => parse(raw({ spotlight: { label: 'Orchard' } }))).toThrow(
      /\.spotlight\.shortLabel must be a non-empty string/,
    )
    expect(() => parse(raw({ spotlight: { label: ' ', shortLabel: 'Orchard' } }))).toThrow(
      /\.spotlight\.label must be a non-empty string/,
    )
  })
})

/*
 * `diagram` belongs to every project, nested or standalone, so it is parsed by
 * the shared project rules; the standalone parser is just the entry point here.
 */
describe('a project diagram', () => {
  const withDiagram = (diagram: unknown) => parse(raw({ diagram }))

  it('reads a path to a page in web/public/designs, and stays absent when the key is', () => {
    const [project] = withDiagram({ href: '/designs/orchard.html', label: 'Architecture diagram' })
    expect(project.diagram).toEqual({
      href: '/designs/orchard.html',
      label: 'Architecture diagram',
    })
    expect(parse(raw())[0]).not.toHaveProperty('diagram')
  })

  it.each([
    ['an absolute URL', 'https://orchard.example.com/designs/orchard.html'],
    ['a protocol-relative URL', '//orchard.example.com/designs/orchard.html'],
    ['a path with no extension, which CloudFront would answer with the app', '/designs/orchard'],
    ['a page outside /designs', '/projects/orchard.html'],
    ['a nested path', '/designs/old/orchard.html'],
  ])('refuses %s, naming the field', (_case, href) => {
    expect(() => withDiagram({ href, label: 'Architecture diagram' })).toThrow(
      new ContentError(
        `content/data: test.json .projects[0].diagram.href must be a path to a page in web/public/designs, like "/designs/name.html", got ${JSON.stringify(href)}`,
      ),
    )
  })

  it('requires a label', () => {
    expect(() => withDiagram({ href: '/designs/orchard.html' })).toThrow(
      /\.diagram\.label must be a non-empty string/,
    )
  })
})
