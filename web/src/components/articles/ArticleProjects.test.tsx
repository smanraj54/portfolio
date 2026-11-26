/**
 * <ArticleProjects> — the standalone project card.
 *
 * What is pinned here, beyond "it renders":
 *
 *   - the heading level follows the article's title, by the timeline's rule;
 *   - the live link is the card's only link, opens a new tab without handing
 *     over the opener or the referrer, and is named after its project;
 *   - a project with no screenshot never renders an <img>, and one with a
 *     screenshot renders exactly that, with its alt;
 *   - the bullets sit behind the shared "Highlights" disclosure;
 *   - the card the site really ships links Taabish Memories to its live site
 *     and to nothing else.
 *
 * The scroll-driven reveal itself is lib/reveal.ts's to test, and
 * ArticleTimeline.test.tsx drives it through a fake observer. This file only
 * needs the disclosure to answer a click, which it does with the no-op observer
 * test/setup.ts installs.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import { ArticleProjects } from './ArticleProjects'
import { aboutArticles } from '@/content/about'
import type { Article, ArticleOf, StandaloneProject } from '@/types/content'

/* -------------------------------------------------------------------------- */
/* Fixtures                                                                   */
/* -------------------------------------------------------------------------- */

function makeProject(overrides: Partial<StandaloneProject> = {}): StandaloneProject {
  return {
    id: 'project-orchard',
    name: 'Orchard',
    role: 'Solo project: design and code',
    dates: { start: { year: 2025, month: 3 }, end: null },
    framing: 'A {{garden}} planner that runs at home.',
    tags: ['Rust', 'SQLite'],
    bullets: ['Syncs [[offline]].', 'Ships nightly.'],
    link: { href: 'https://orchard.example.com', label: 'Visit live site' },
    image: null,
    ...overrides,
  }
}

function makeArticle(
  items: StandaloneProject[],
  extra: { title?: string } = {},
): ArticleOf<'projects'> {
  return { kind: 'projects', id: 'test-projects', items, ...extra }
}

/** The article the site really ships, proven to still be a projects article. */
function projectsArticle(articles: Article[], id: string): ArticleOf<'projects'> {
  const found = articles.find((article) => article.id === id)
  if (found?.kind !== 'projects') throw new Error(`content has no projects article "${id}"`)
  return found
}

/** What a sighted visitor reads: hidden text removed. */
function visibleText(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.sr-only').forEach((node) => node.remove())
  return clone.textContent ?? ''
}

const LIVE_LINK = 'Visit live site, Orchard (opens in a new tab)'

/* -------------------------------------------------------------------------- */

describe('<ArticleProjects>', () => {
  it('renders the optional title as an h2 and names the region with it', () => {
    render(<ArticleProjects article={makeArticle([makeProject()], { title: 'Side {{work}}' })} />)

    expect(screen.getByRole('heading', { level: 2, name: 'Side work' })).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveAccessibleName('Side work')
    expect(screen.getByRole('heading', { level: 3, name: 'Orchard' })).toBeInTheDocument()
  })

  it('moves the project up to the h2 when the article has no title', () => {
    render(<ArticleProjects article={makeArticle([makeProject()])} />)

    expect(screen.getByRole('heading', { level: 2, name: 'Orchard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })

  it('anchors the card by the project id', () => {
    const { container } = render(<ArticleProjects article={makeArticle([makeProject()])} />)

    expect(container.querySelector('article#test-projects li#project-orchard')).not.toBeNull()
  })

  describe('the live link', () => {
    it('opens the live site in a new tab, without the opener or the referrer', () => {
      render(<ArticleProjects article={makeArticle([makeProject()])} />)

      const link = screen.getByRole('link', { name: LIVE_LINK })
      expect(link).toHaveAttribute('href', 'https://orchard.example.com')
      expect(link).toHaveAttribute('target', '_blank')
      // Tokens, not a string: `rel` is an unordered set.
      expect(link.getAttribute('rel')?.split(/\s+/).sort()).toEqual(['noopener', 'noreferrer'])
    })

    it('shows only its label, and gives the project name to assistive tech', () => {
      render(<ArticleProjects article={makeArticle([makeProject()])} />)

      // The visible words lead the accessible name (WCAG 2.5.3), so "click Visit
      // live site" still works for voice control.
      expect(visibleText(screen.getByRole('link', { name: LIVE_LINK })).trim()).toBe('Visit live site')
    })

    it('gives two cards two distinguishable links', () => {
      render(
        <ArticleProjects
          article={makeArticle([
            makeProject(),
            makeProject({
              id: 'project-quarry',
              name: 'Quarry',
              link: { href: 'https://quarry.example.com', label: 'Visit live site' },
            }),
          ])}
        />,
      )

      expect(screen.getByRole('link', { name: LIVE_LINK })).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: 'Visit live site, Quarry (opens in a new tab)' }),
      ).toHaveAttribute('href', 'https://quarry.example.com')
    })

    it('is the only link on the card', () => {
      render(
        <ArticleProjects
          article={makeArticle([
            makeProject({
              source: 'Private repo, walkthrough on request',
              hint: 'Try the theme switcher.',
              link: {
                href: 'https://orchard.example.com',
                label: 'Visit live site',
                note: 'May be offline.',
              },
            }),
          ])}
        />,
      )

      // The source line in particular is words, never a repository link.
      expect(screen.getAllByRole('link')).toHaveLength(1)
    })
  })

  it('states the role, an open-ended start and the figures as label/value pairs', () => {
    const { container } = render(
      <ArticleProjects
        article={makeArticle([
          makeProject({ metrics: [{ label: 'Commits', value: '160+' }] }),
        ])}
      />,
    )

    expect(screen.getByText('Solo project: design and code')).toBeInTheDocument()
    expect(container.querySelector('time')).toHaveAttribute('dateTime', '2025-03')
    expect(container.textContent).toContain('Present')

    const pair = screen.getByText('Commits').closest('div')
    expect(pair?.querySelector('dt')).toHaveTextContent('Commits')
    expect(pair?.querySelector('dd')).toHaveTextContent('160+')
  })

  it('renders the framing through RichText and names the tag row', () => {
    render(<ArticleProjects article={makeArticle([makeProject()])} />)

    expect(screen.getByText('garden')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('{{')

    const tags = screen.getByRole('list', { name: 'Tags' })
    expect(within(tags).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Rust',
      'SQLite',
    ])
  })

  it('renders the note, the hint and the source when they are given', () => {
    render(
      <ArticleProjects
        article={makeArticle([
          makeProject({
            link: {
              href: 'https://orchard.example.com',
              label: 'Visit live site',
              note: 'Served from a home server.',
            },
            hint: 'Try the theme switcher.',
            source: 'Private repo, walkthrough on request',
          }),
        ])}
      />,
    )

    expect(screen.getByText('Served from a home server.')).toBeInTheDocument()
    expect(screen.getByText('Try the theme switcher.')).toBeInTheDocument()
    expect(screen.getByText(/Private repo, walkthrough on request/)).toHaveTextContent(
      'Source: Private repo, walkthrough on request',
    )
  })

  it('leaves out the note, the hint and the source when they are not', () => {
    const { container } = render(<ArticleProjects article={makeArticle([makeProject()])} />)

    expect(container.textContent).not.toContain('Source:')
    // The role and the framing are then the card's only paragraphs, so an
    // optional field rendered empty would show up as a third.
    expect(container.querySelectorAll('p')).toHaveLength(2)
  })

  describe('the preview frame', () => {
    it('draws a decorative placeholder, never an image, while there is no screenshot', () => {
      const { container } = render(<ArticleProjects article={makeArticle([makeProject()])} />)

      expect(container.querySelector('img')).toBeNull()
      expect(screen.queryByRole('img')).toBeNull()

      // The address is derived from the link and hidden from assistive tech,
      // since the button already names the destination.
      const host = screen.getByText('orchard.example.com')
      expect(host.closest('[aria-hidden="true"]')).not.toBeNull()
    })

    it('shows a supplied screenshot with its alt, reserving a 16:10 box and loading lazily', () => {
      render(
        <ArticleProjects
          article={makeArticle([
            makeProject({
              image: { src: '/projects/project-orchard-cover.webp', alt: 'The Orchard planner' },
            }),
          ])}
        />,
      )

      const image = screen.getByRole('img', { name: 'The Orchard planner' })
      expect(image).toHaveAttribute('src', '/projects/project-orchard-cover.webp')
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(Number(image.getAttribute('width')) / Number(image.getAttribute('height'))).toBe(1.6)
    })
  })

  it('keeps the bullets behind the shared Highlights disclosure', async () => {
    const user = userEvent.setup()
    render(<ArticleProjects article={makeArticle([makeProject()])} />)

    const trigger = screen.getByRole('button', { name: 'Highlights show details for Orchard' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    const panel = document.getElementById(trigger.getAttribute('aria-controls') ?? '')
    expect(panel?.id).toBe('project-orchard-highlights')
    expect(panel).toHaveTextContent('Syncs offline.')

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
  })

  it('has no structural accessibility violations, with and without a screenshot', async () => {
    const { container } = render(
      <ArticleProjects
        article={makeArticle(
          [
            makeProject({
              metrics: [{ label: 'Commits', value: '160+' }],
              hint: 'Try the theme switcher.',
              source: 'Private repo, walkthrough on request',
            }),
            makeProject({
              id: 'project-quarry',
              name: 'Quarry',
              link: { href: 'https://quarry.example.com', label: 'Visit live site' },
              image: { src: '/projects/project-quarry-cover.webp', alt: 'The Quarry dashboard' },
            }),
          ],
          { title: 'Personal projects' },
        )}
      />,
    )

    // jsdom computes no layout and loads no stylesheet, so this is structure
    // only — names, ids, ARIA validity, heading order — as in the contact form's
    // suite. Contrast lives in theme.css's measured figures.
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
        region: { enabled: false },
      },
    })

    expect(results.passes.length, 'axe evaluated no rules').toBeGreaterThan(0)
    expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual(
      [],
    )
  })
})

describe('the projects article the site ships', () => {
  const article = projectsArticle(aboutArticles, 'about-projects')

  it('links Taabish Memories to its live site in a new tab, and to nothing else', () => {
    render(<ArticleProjects article={article} />)

    const link = screen.getByRole('link', {
      name: 'Visit live site, Taabish Memories (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', 'https://taabish.manrajsingh.ca')
    expect(link).toHaveAttribute('target', '_blank')

    // One link per card: no repository link, and no address behind the site.
    expect(screen.getAllByRole('link')).toHaveLength(article.items.length)
  })

  it('sits on About between the stat cards and the at-a-glance rows', () => {
    expect(aboutArticles.map((entry) => entry.id)).toEqual([
      'about-intro',
      'about-facts',
      'about-projects',
      'about-quick-facts',
    ])
  })
})
