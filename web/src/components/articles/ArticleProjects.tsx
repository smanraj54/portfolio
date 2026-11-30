/**
 * <ArticleProjects> — the `projects` article: a project with no role or degree
 * to nest under, on a card of its own, with a link to the running thing.
 *
 * Every other project on the site sits inside the timeline entry that owns it,
 * because "MultiCreate" means nothing without "at Amazon" attached (§1). A
 * project built outside any employer and after the degrees has no such parent,
 * so it gets this card instead: on About, beside the person it is about, rather
 * than in a sixth section the plan rules out.
 *
 * It is drawn from the same parts as a nested project (./ProjectParts), so the
 * two read alike, plus the three things only this card has:
 *
 * 1. A link to the live site, as the card's one solid button. It is the reason
 *    the card exists, so it sits in the always-visible half rather than behind
 *    the disclosure: one click from the page a visitor lands on. Its accessible
 *    name is the visible label plus the project's name, for the reason the
 *    Highlights trigger gives — two cards would otherwise put two identical
 *    "Visit live site" links in a screen reader's links list.
 *
 * 2. A preview frame: plain browser chrome around a screenshot. The address in
 *    it is derived from the link, so it can never disagree with where the button
 *    goes. Until a screenshot exists (`image: null`) the frame holds a neutral
 *    placeholder, and only where the layout has a column for it to fill: stacked
 *    on a phone, a placeholder would be ~180px of gradient between the link and
 *    the highlights, saying nothing.
 *
 * 3. Its own `role` and `dates`, which a nested project inherits from the card
 *    around it. They sit where a role card puts the employer and the date badge.
 *
 * The two-column layout is a container query on the card, not a viewport
 * breakpoint, for the reason ArticleInfoList gives: the sidebar takes 280px out
 * of the pane at exactly `md`, so the viewport says little about the room the
 * card actually has.
 */
import clsx from 'clsx'
import {
  DiagramLink,
  Heading,
  MetricList,
  ProjectHighlights,
  TagList,
} from '@/components/articles/ProjectParts'
import { DateBadge } from '@/components/ui/DateBadge'
import { IconButton } from '@/components/ui/IconButton'
import { nowYearMonth } from '@/lib/dates'
import { Icon } from '@/lib/icons'
import { useScrollReveal } from '@/lib/reveal'
import { RichText } from '@/lib/richtext'
import type { HeadingLevel } from '@/components/articles/ProjectParts'
import type { ArticleOf, StandaloneProject, YearMonth } from '@/types/content'

export interface ArticleProjectsProps {
  article: ArticleOf<'projects'>
}

/**
 * The screenshot's reserved box: 16:10, the shape the frame is drawn at. Like
 * Avatar's attributes, these only have to hold the space until the stylesheet
 * lands — `aspect-16/10` and `object-cover` then size and crop whatever was
 * supplied, so a 16:9 capture loses a sliver rather than distorting.
 */
const PREVIEW_WIDTH = 1600
const PREVIEW_HEIGHT = 1000

function ProjectPreview({ project }: { project: StandaloneProject }) {
  const { image, link } = project

  // `link.href` is a parsed absolute https URL by the time it gets here
  // (content/parse.ts), so this cannot throw.
  const host = new URL(link.href).host

  return (
    <div
      className={clsx(
        // `border-control` for the reason every board card carries it: on the
        // card's own fill, a plain border draws no edge (theme.css).
        'self-start overflow-hidden rounded-board border border-control bg-card',
        image === null && 'hidden @3xl:block',
      )}
    >
      {/*
        The chrome is decoration. The button already names the destination, and
        the address here is not a link: it is `text-faint`, never the accent,
        because accent-coloured words are what this site teaches a visitor to
        click (§4.1).
      */}
      <div aria-hidden="true" className="flex h-7 items-center gap-1.5 border-b px-3">
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="size-2 shrink-0 rounded-full bg-control/60" />
        <span className="ml-2 min-w-0 truncate font-mono text-[0.6875rem] text-faint">
          {host}
        </span>
      </div>

      {image ? (
        <img
          src={image.src}
          alt={image.alt}
          width={PREVIEW_WIDTH}
          height={PREVIEW_HEIGHT}
          // Below the intro and the stat cards on every screen, so it is never
          // the LCP element and can wait for the scroll.
          loading="lazy"
          decoding="async"
          // The top of a page capture is its header and first row, which is the
          // part worth keeping when the frame crops.
          className="block aspect-16/10 w-full object-cover object-top"
        />
      ) : (
        /*
          The placeholder: theme tokens only, so it is neutral in both palettes,
          and an abstract glyph in the same ring the stat cards use. Nothing from
          the project's own site is drawn or fetched here.
        */
        <div
          aria-hidden="true"
          className="flex aspect-16/10 items-center justify-center bg-linear-to-br from-accent/10 via-board to-page"
        >
          <span className="inline-flex size-12 items-center justify-center rounded-full border border-control text-faint">
            <Icon name="layers" size={22} />
          </span>
        </div>
      )}
    </div>
  )
}

function ProjectCard({
  project,
  level,
  now,
}: {
  project: StandaloneProject
  level: HeadingLevel
  now: YearMonth
}) {
  const metrics = project.metrics ?? []
  const hasBullets = project.bullets.length > 0

  // The card carries the project id as its own fragment target, the way a
  // timeline entry carries its role's, so the panel takes a derived one.
  const highlightsId = `${project.id}-highlights`

  // The whole card is the row the observer watches, with the disclosure as its
  // last child, which is the geometry lib/reveal.ts assumes: the card's bottom
  // edge is the panel's. Destructured for the reason ProjectRow gives.
  const { ref, open, onOpenChange } = useScrollReveal({
    enabled: hasBullets,
    panelId: highlightsId,
  })

  return (
    <li
      ref={ref}
      id={project.id}
      // `@container` makes the card the query root for its own columns.
      className="@container rounded-board border border-control bg-board p-4 sm:p-5"
    >
      <div className="grid gap-5 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @3xl:gap-7">
        <div className="min-w-0">
          <Heading level={level} className="text-lg">
            {project.name}
          </Heading>

          <p className="mt-1 text-sm text-muted">{project.role}</p>

          {/* Time and figures share one row because they share one accent. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <DateBadge range={project.dates} now={now} />
            {metrics.length > 0 && <MetricList metrics={metrics} />}
          </div>

          <p className="mt-3 leading-relaxed text-muted">
            <RichText>{project.framing}</RichText>
          </p>

          {project.tags.length > 0 && <TagList tags={project.tags} />}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <IconButton
              href={project.link.href}
              icon="external"
              // Ignored while there are visible words (IconButton sets no
              // aria-label then, per WCAG 2.5.3), and the fallback if they ever
              // become conditional.
              label={project.link.label}
              variant="solid"
            >
              {project.link.label}
              {/* Starts with a comma, not a space: the name algorithm trims each
                  element's contribution, and a leading space here would be lost. */}
              <span className="sr-only">, {project.name}</span>
            </IconButton>
            {project.diagram && (
              <DiagramLink diagram={project.diagram} name={project.name} />
            )}
            {project.link.note && (
              <p className="text-xs leading-snug text-faint">{project.link.note}</p>
            )}
          </div>

          {project.hint && (
            <p className="mt-3 text-sm leading-relaxed text-muted">{project.hint}</p>
          )}

          {project.source && (
            <p className="mt-2 text-xs text-faint">
              <span className="font-mono tracking-wide">Source:</span> {project.source}
            </p>
          )}
        </div>

        <ProjectPreview project={project} />
      </div>

      {hasBullets && (
        <ProjectHighlights
          id={highlightsId}
          name={project.name}
          bullets={project.bullets}
          open={open}
          onOpenChange={onOpenChange}
          // A plain `border`: a rule between two parts of one card, which is
          // the job theme.css keeps that token for.
          className="mt-4 border-t pt-2"
        />
      )}
    </li>
  )
}

export function ArticleProjects({ article }: ArticleProjectsProps) {
  // Read once per render and threaded down, as ArticleTimeline does, so every
  // badge in one render measures against the same present.
  const now = nowYearMonth()

  // A blank title is no title: an empty <h2> is a heading with no name.
  const title = article.title?.trim() ? article.title : undefined
  const headingId = `${article.id}-title`

  // The cards take the h2 themselves when the article has no title of its own.
  const level: HeadingLevel = title === undefined ? 2 : 3

  return (
    <article id={article.id} aria-labelledby={title === undefined ? undefined : headingId}>
      {title !== undefined && (
        <h2 id={headingId} className="mb-4 text-xl lg:text-2xl">
          <RichText>{title}</RichText>
        </h2>
      )}

      {article.items.length > 0 && (
        <ul role="list" className="flex flex-col gap-4 sm:gap-5">
          {article.items.map((project) => (
            <ProjectCard key={project.id} project={project} level={level} now={now} />
          ))}
        </ul>
      )}
    </article>
  )
}
