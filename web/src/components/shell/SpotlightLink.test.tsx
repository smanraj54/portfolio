/**
 * SpotlightLink — the chrome's link to the spotlit project's live site.
 *
 * What is pinned: where it goes and how (a new tab, with no referrer and no
 * opener), what it is called whatever is on screen (the whole label, then the
 * new-tab warning), and that only the words after the short label take the
 * class the navbar uses to hide them when it is narrow. How it looks lives in
 * theme.css's `.spotlight` rules; jsdom loads no stylesheet, so that part was
 * checked in a browser, and theme.node.test.ts pins the rules themselves.
 */
import { render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import { SpotlightLink } from '@/components/shell/SpotlightLink'
import type { Spotlight } from '@/types/content'

const ORCHARD: Spotlight = {
  label: 'Orchard Planner',
  shortLabel: 'Orchard',
  href: 'https://orchard.example.com',
}

describe('SpotlightLink', () => {
  it('opens the live site in a new tab, with no referrer and no opener', () => {
    render(<SpotlightLink spotlight={ORCHARD} layout="tab" />)

    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', 'https://orchard.example.com')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')?.split(' ').sort()).toEqual(['noopener', 'noreferrer'])
  })

  it('is named by the whole label and the new-tab warning, in both layouts', () => {
    const { unmount } = render(
      <SpotlightLink spotlight={ORCHARD} layout="tab" restClassName="narrow" />,
    )
    // The bare spaces in the markup are what keep this from reading
    // "OrchardPlanner(opens in a new tab)".
    expect(
      screen.getByRole('link', { name: 'Orchard Planner (opens in a new tab)' }),
    ).toBeInTheDocument()
    unmount()

    render(<SpotlightLink spotlight={ORCHARD} layout="banner" />)
    expect(
      screen.getByRole('link', { name: 'Orchard Planner (opens in a new tab)' }),
    ).toBeInTheDocument()
  })

  it('gives the narrow-bar class to the words after the short label, and only those', () => {
    render(<SpotlightLink spotlight={ORCHARD} layout="tab" restClassName="narrow" />)

    const rest = screen.getByText('Planner')
    expect(rest).toHaveClass('narrow')
    // The short label sits outside it, so it is what stays on screen, and the
    // two together still read as the whole label.
    const label = rest.parentElement
    expect(label).not.toHaveClass('narrow')
    expect(label).toHaveTextContent(/^Orchard Planner$/)
  })

  it('renders no second part when the short label is the whole label', () => {
    render(
      <SpotlightLink
        spotlight={{ ...ORCHARD, label: 'Orchard' }}
        layout="tab"
        restClassName="narrow"
      />,
    )

    expect(screen.getByRole('link', { name: 'Orchard (opens in a new tab)' })).toBeInTheDocument()
    expect(document.querySelector('.narrow')).toBeNull()
  })

  it('keeps both glyphs out of the name', () => {
    const { container } = render(<SpotlightLink spotlight={ORCHARD} layout="banner" />)

    const glyphs = container.querySelectorAll('svg')
    expect(glyphs).toHaveLength(2)
    for (const glyph of glyphs) expect(glyph).toHaveAttribute('aria-hidden', 'true')
  })

  it('carries the class theme.css styles it by, and the row layout spans its parent', () => {
    const { unmount } = render(<SpotlightLink spotlight={ORCHARD} layout="tab" />)
    expect(screen.getByRole('link')).toHaveClass('spotlight')
    expect(screen.getByRole('link')).not.toHaveClass('w-full')
    unmount()

    render(<SpotlightLink spotlight={ORCHARD} layout="banner" className="mt-2" />)
    expect(screen.getByRole('link')).toHaveClass('spotlight', 'w-full', 'mt-2')
  })

  it('has no axe violations in either layout', async () => {
    const { container } = render(
      <>
        <SpotlightLink spotlight={ORCHARD} layout="tab" restClassName="narrow" />
        <SpotlightLink spotlight={{ ...ORCHARD, href: 'https://plots.example.com' }} layout="banner" />
      </>,
    )

    // Structure only, as in the other suites: jsdom has no layout or
    // stylesheet, so contrast is the measured figures in theme.css.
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
