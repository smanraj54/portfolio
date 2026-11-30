/**
 * The pieces a project is drawn from, wherever it sits.
 *
 * Two renderers show projects: <ArticleTimeline> nests them inside the role or
 * degree that owns them, and <ArticleProjects> gives a standalone one a card of
 * its own. Both build a project from the same parts — a heading whose level is
 * derived, a tag row, amber metrics, an optional architecture-page link or
 * preview window, and the "Highlights" disclosure — so they
 * live here once rather than twice. A project should read the same on either
 * card, and two copies of the metric list's 320px argument are two places for
 * it to drift.
 *
 * Presentational only: no state and no effects. The scroll-driven reveal is
 * wired by each caller, because the element it observes is the caller's row.
 */
import clsx from 'clsx'
import { Collapsible } from '@/components/ui/Collapsible'
import { IconButton } from '@/components/ui/IconButton'
import { Tag } from '@/components/ui/Tag'
import { Icon } from '@/lib/icons'
import { RichText } from '@/lib/richtext'
import type { ReactNode } from 'react'
import type { ProjectDiagram, ProjectItem } from '@/types/content'

export type HeadingLevel = 2 | 3 | 4

const HEADING_TAGS = {
  2: 'h2',
  3: 'h3',
  4: 'h4',
} as const satisfies Record<HeadingLevel, string>

/**
 * A heading whose level is a value rather than a literal.
 *
 * The level has to be derived, not fixed. The section pane owns the page's
 * <h1>, and an article's own `title` owns the <h2> — but an article may omit
 * that title, because the section heading already says it and repeating it
 * would be the same words twice. A hardcoded <h3> would then leave the h2 slot
 * empty and skip a level for everyone navigating by heading, so the entries take
 * the h2 themselves when it is free.
 */
export function Heading({
  level,
  className,
  children,
}: {
  level: HeadingLevel
  className?: string
  children: ReactNode
}) {
  const HeadingTag = HEADING_TAGS[level]
  return <HeadingTag className={className}>{children}</HeadingTag>
}

/**
 * The chip row for `tags`.
 *
 * Named generically on purpose: the same field carries technologies on a role
 * and coursework on a degree, so anything more specific would be a lie in one
 * of the two sections. It is named at all because an unlabelled list of mono
 * jargon is announced as a bare run of six list items with no clue what they
 * have in common.
 */
export function TagList({ tags }: { tags: string[] }) {
  return (
    <ul role="list" aria-label="Tags" className="mt-3 flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag}>
          <Tag>{tag}</Tag>
        </li>
      ))}
    </ul>
  )
}

/** Résumé bullets, at either level. RichText each, per the content contract. */
export function BulletList({
  bullets,
  className,
}: {
  bullets: string[]
  className?: string
}) {
  return (
    // No margin of its own, so the two callers can each set their own without
    // a same-property fight they would lose to Tailwind's emission order.
    //
    // The one list in the codebase with no explicit `role="list"`: `list-disc`
    // puts the marker back, and it is the missing marker — not the tag — that
    // makes WebKit drop the list semantics (see theme.css).
    <ul
      className={clsx(
        'list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-faint',
        className,
      )}
    >
      {bullets.map((bullet, index) => (
        // Index keys: bullets are static prose that is never reordered or
        // filtered at runtime, and the strings themselves are paragraphs.
        <li key={index}>
          <RichText>{bullet}</RichText>
        </li>
      ))}
    </ul>
  )
}

/**
 * `metrics` as a description list.
 *
 * A <dl> rather than two spans because the label has to be announced with the
 * value — "-84%" on its own is not a fact — and dt/dd is the only association
 * that survives without inventing aria-labels for numbers. Amber via the Tag
 * `data` variant (§4.1); the label beside it is what keeps the meaning off the
 * colour channel, and nothing here is clickable.
 */
export function MetricList({
  metrics,
}: {
  metrics: NonNullable<ProjectItem['metrics']>
}) {
  return (
    <dl className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {metrics.map((metric) => (
        // The wrapping <div> is what groups a pair: it is the only element
        // permitted between <dl> and its children, and without it a screen
        // reader hears one list of alternating labels and values.
        //
        // `flex-wrap` is the pair's only reflow affordance, and it is load
        // bearing at 320px. The value is a <Tag>, which is `whitespace-nowrap`,
        // so the chip's width is its whole string and it can neither break nor
        // shrink: MultiCreate's "50ms DynamoDB / 250ms S3" is ~180px of mono
        // against ~206px of card content at that width, which the label and gap
        // beside it then exceed. Wrapping drops the chip under its label instead
        // of pushing it out of the card. (`whitespace-normal` on the Tag is not
        // the fix: Tailwind emits `.whitespace-nowrap` after it, so the plain
        // class loses the cascade.)
        <div key={metric.label} className="flex flex-wrap items-baseline gap-1.5">
          <dt className="text-xs text-faint">{metric.label}</dt>
          <dd>
            <Tag variant="data">{metric.value}</Tag>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The link to a project's architecture page, as a button: the standalone
 * card's form. A nested row shows <DiagramPreview> instead.
 *
 * Outlined rather than solid: on a standalone card the solid button is the live
 * site, the one thing that card exists to send a visitor to, and this must not
 * compete with it. It sits in the always-visible half of a row, above the
 * Highlights disclosure, so it can be found without opening anything.
 *
 * Same-tab, because the page is part of this site and has its own way back.
 * IconButton only opens a new tab for an absolute http(s) URL, and the parser
 * accepts only a root-relative `/designs/…` path here.
 *
 * The accessible name is the visible label plus the project's name, for the
 * reason the Highlights trigger gives: two rows would otherwise put two
 * identical "Architecture diagram" links in a screen reader's links list.
 */
export function DiagramLink({
  diagram,
  name,
  className,
}: {
  diagram: ProjectDiagram
  name: string
  className?: string
}) {
  return (
    <IconButton
      href={diagram.href}
      icon="layers"
      label={diagram.label}
      variant="outline"
      className={className}
    >
      {diagram.label}
      {/* Starts with a comma, not a space: the name algorithm trims each
          element's contribution, and a leading space would be lost. */}
      <span className="sr-only">, {name}</span>
    </IconButton>
  )
}

/**
 * Where `scripts/design-previews.mjs` writes a page's thumbnail for one theme:
 * `/designs/ticket-assist.html` → `/designs/previews/ticket-assist-dark.webp`.
 * The parser has already held `href` to `/designs/<name>.html`, and
 * content/designs.node.test.ts checks that both files ship for every page.
 */
function diagramPreviewSrc(href: string, theme: 'dark' | 'light'): string {
  return href.replace(/^\/designs\/(.+)\.html$/, `/designs/previews/$1-${theme}.webp`)
}

/**
 * A project's architecture page, shown as a window onto it: a thumbnail of the
 * board itself, framed like the live-site preview on a standalone card, with
 * the link's words in a bar beneath.
 *
 * It replaces <DiagramLink> on a nested row. That button sat under the framing
 * and a row of five to eight tags, so a visitor met it last, just before the
 * disclosure. The row puts this beside the heading instead, or right under it
 * when there is no room for a column (ArticleTimeline's ProjectRow), so the
 * drawing is the first thing seen about the project. A dense board says "there
 * is a real design behind this" faster than a label can.
 *
 * The whole window is one link. The thumbnail is decorative (`alt=""`: the bar
 * names the destination, and a description of a diagram that is one click away
 * would be a worse copy of it) and the chrome is hidden, so the accessible name
 * is exactly DiagramLink's: the visible label plus the project's name.
 *
 * Two images, one per theme, swapped with the same `light:` variant the rest of
 * the site uses rather than by reading the theme in script, so this stays
 * presentational. Both are lazy, and browsers do not fetch a lazy image that is
 * `display: none`, so a visitor downloads only the one their theme shows.
 */
export function DiagramPreview({
  diagram,
  name,
  className,
}: {
  diagram: ProjectDiagram
  name: string
  className?: string
}) {
  const image = 'block size-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]'

  return (
    <a
      href={diagram.href}
      className={clsx(
        // `border-control` for the reason every board card carries it: on the
        // card's own fill, a plain border draws no edge (theme.css).
        'group block overflow-hidden rounded-board border border-control bg-card',
        'transition-[border-color,box-shadow] duration-[var(--duration-fade)]',
        'hover:border-accent hover:ring-3 hover:ring-accent/20',
        className,
      )}
    >
      {/* Window chrome, as on ArticleProjects' preview. Decoration, and in
          `text-faint`, never the accent: the bar below is what says "click". */}
      <span aria-hidden="true" className="flex h-7 items-center gap-1.5 border-b px-3">
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="ml-2 min-w-0 truncate font-mono text-[0.6875rem] text-faint">
          high-level design
        </span>
        <span className="ml-auto shrink-0 font-mono text-[0.625rem] tracking-wider text-faint uppercase">
          Interactive
        </span>
      </span>

      {/* 16:10, the shape the live-site preview uses. Cropped from the top: a
          board reads from its upper left, and what falls off the bottom is the
          legend and the shared-services strip. */}
      <span className="relative block aspect-16/10 overflow-hidden bg-board">
        <img
          src={diagramPreviewSrc(diagram.href, 'dark')}
          alt=""
          width={960}
          height={600}
          loading="lazy"
          decoding="async"
          className={clsx(image, 'light:hidden')}
        />
        <img
          src={diagramPreviewSrc(diagram.href, 'light')}
          alt=""
          width={960}
          height={600}
          loading="lazy"
          decoding="async"
          className={clsx(image, 'hidden light:block')}
        />
        {/* Fades the crop into the bar, so the cut edge does not read as a
            rendering fault. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-card to-transparent"
        />
      </span>

      <span className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-accent">
        <Icon name="layers" size={16} className="shrink-0" />
        <span>
          {diagram.label}
          {/* Inside the label's span rather than a flex item of its own, and
              starting with a comma, as in DiagramLink. (Chrome still reads a
              space before the comma, because `sr-only` is absolutely
              positioned; speech does not voice it.) */}
          <span className="sr-only">, {name}</span>
        </span>
        <Icon
          name="arrowRight"
          size={16}
          className="ml-auto shrink-0 transition-transform duration-[var(--duration-fade)] group-hover:translate-x-1"
        />
      </span>
    </a>
  )
}

/**
 * A project's bullets behind the "Highlights" disclosure.
 *
 * Controlled, so the scroll position and the trigger are the same state rather
 * than two that can disagree — a row the visitor closed stays closed until it
 * leaves the band. The caller owns that state through `useScrollReveal`, because
 * the element the observer watches is the caller's whole row, not this.
 *
 * `id` becomes the panel's DOM id, so it must be unique site-wide; project ids
 * already are, and content/sections.test.ts asserts it.
 */
export function ProjectHighlights({
  id,
  name,
  bullets,
  open,
  onOpenChange,
  className,
}: {
  id: string
  /** The project's name, which completes the trigger's accessible name. */
  name: string
  bullets: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
}) {
  return (
    <Collapsible
      id={id}
      className={className}
      open={open}
      onOpenChange={onOpenChange}
      summary={<span className="font-mono text-xs text-muted">Highlights</span>}
      // The visible word is the same on every row, so the hidden half of the
      // name carries the project: nine buttons all called "Highlights show
      // details" leave a voice-control user guessing which one opens, and a
      // screen reader's button list unusable.
      label={`show details for ${name}`}
    >
      <BulletList bullets={bullets} />
    </Collapsible>
  )
}
