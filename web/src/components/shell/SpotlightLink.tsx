/**
 * The spotlit project's link in the site chrome (content/spotlight.ts): the last
 * tab in the navbar pill, straight after "Contact me", and a full-width row in
 * the mobile header. It opens the project's live site in a new tab.
 *
 * It has to be noticed without competing with the five sections beside it, so
 * everything that sets it apart is quiet, and the one moving part stops:
 *
 *   - its own colour, `--color-spotlight`, which nothing else on the site uses
 *     (theme.css says why there is a third colour, and gives its ratios);
 *   - a hairline ring in the portrait monogram's own gradient, so the colour
 *     reads as part of the brand rather than as an alert;
 *   - a sparkle in front, and an up-right arrow behind that says it leaves the
 *     site and nudges toward the corner on hover;
 *   - a soft glint that crosses it twice shortly after load and then never
 *     again, and not at all under `prefers-reduced-motion`.
 *
 * A plain `<a>` rather than a `SectionLink`: it is not a section, so it has no
 * `aria-current` and no route. Rather than an `IconButton`, because neither its
 * box nor its two-part label fits one, but it follows the same naming rule as
 * IconButton's labelled links: the visible words are the name, and the new-tab
 * warning is appended as hidden text, never as an `aria-label` that would
 * replace them (WCAG 2.5.3).
 */
import clsx from 'clsx'
import { Icon } from '@/lib/icons'
import type { Spotlight } from '@/types/content'

/** The wording IconButton and ArticleInfoList append to every external link. */
const NEW_TAB_NOTE = 'opens in a new tab'

export interface SpotlightLinkProps {
  spotlight: Spotlight
  /** `tab` sits in the navbar pill; `banner` spans the mobile header. */
  layout: 'tab' | 'banner'
  /**
   * Classes for the words of `label` after `shortLabel`. The navbar passes a
   * container query that turns them into screen-reader text when the bar is
   * narrow, so only the short form shows while the name stays the whole label.
   */
  restClassName?: string
  className?: string
}

const LAYOUT = {
  /*
   * SectionLink's `inline` box less the 1px ring on each side, so the sixth tab
   * is the same 36px tall as the five before it and its sparkle sits the same
   * 12px in from its edge. `nowrap` because a tab that wraps doubles the height
   * of the whole pill; the navbar shortens the label before that could happen.
   */
  tab: 'gap-2 px-[11px] py-[7px] whitespace-nowrap',
  /*
   * A row link: full width, the arrow pushed to the far edge. 40px, the same
   * height as the sidebar's section rows, and comfortably over the 24px of
   * WCAG 2.2 SC 2.5.8.
   */
  banner: 'h-10 w-full gap-2 px-3',
} as const satisfies Record<SpotlightLinkProps['layout'], string>

export function SpotlightLink({ spotlight, layout, restClassName, className }: SpotlightLinkProps) {
  // The parser guarantees `label` is `shortLabel`, or `shortLabel` + " " + more.
  const rest = spotlight.label.slice(spotlight.shortLabel.length).trim()

  return (
    <a
      href={spotlight.href}
      target="_blank"
      rel="noreferrer noopener"
      className={clsx(
        // `spotlight` (theme.css) owns the colour, the ring, the tint and the
        // glint; the utilities here are only geometry.
        'spotlight group flex items-center rounded-board text-sm font-medium',
        LAYOUT[layout],
        className,
      )}
    >
      <Icon name="sparkles" size={16} className="shrink-0" />
      {/*
        The bare spaces are load-bearing, as in IconButton: the name algorithm
        joins sibling elements with no separator, so without them the name would
        read "TaabishMemories(opens in a new tab)". A trailing space before a
        hidden span collapses at the end of the line, so the short form shows no
        gap after it.
      */}
      <span className={clsx('min-w-0', layout === 'banner' && 'flex-1 truncate')}>
        {spotlight.shortLabel}
        {rest ? (
          <>
            {' '}
            <span className={restClassName}>{rest}</span>
          </>
        ) : null}
      </span>{' '}
      <span className="sr-only">({NEW_TAB_NOTE})</span>
      <Icon
        name="arrowUpRight"
        size={14}
        className={clsx(
          'shrink-0 transition-transform duration-[var(--duration-fade)]',
          'group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
        )}
      />
    </a>
  )
}
