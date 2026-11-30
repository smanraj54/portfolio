/**
 * The content contract.
 *
 * Content is compiled in as typed TS modules rather than fetched as JSON, so a
 * missing or misspelled field is a build error instead of a blank card at
 * runtime — and there are zero data round-trips at load (§3, §7).
 *
 * Any string field documented as "RichText" may contain the two authoring
 * tokens that `lib/richtext.tsx` understands:
 *   {{text}} → accent-coloured span
 *   [[text]] → <strong>
 * Strings stay plain text otherwise, so they remain safe to reuse verbatim in
 * the Phase 2 RAG corpus and never reach dangerouslySetInnerHTML.
 */
import type { IconName } from '@/lib/icons'

/* -------------------------------------------------------------------------- */
/* Dates                                                                      */
/* -------------------------------------------------------------------------- */

/** A calendar month. `month` is 1-12, so 1 = January. */
export interface YearMonth {
  year: number
  month: number
}

/** A span of months. A null `end` renders as "Present". */
export interface DateRange {
  start: YearMonth
  end: YearMonth | null
}

/* -------------------------------------------------------------------------- */
/* Profile                                                                    */
/* -------------------------------------------------------------------------- */

export interface SocialLink {
  id: string
  label: string
  /** Shown instead of `label` where there is room for the handle. */
  handle?: string
  href: string
  icon: IconName
}

export interface AvailabilityStatus {
  visible: boolean
  variant: 'open' | 'busy'
  message: string
}

/**
 * Where the subject of the site lives, stated once as parts.
 *
 * The parts are what `data/profile.json` authors; the two joined forms are
 * derived from them, so the city is written down exactly once and every place
 * that renders it picks the shape it needs rather than restating the words. A
 * consumer naming `full` or `cityRegion` is also saying which form it wants,
 * which a bare `location: string` could not.
 *
 * The same parts fill the `%city%`, `%region%` and `%country%` tokens available
 * in `data/sections.json` copy, and a node test holds the JSON-LD block in
 * `index.html` to them — static HTML cannot import this, so it is checked
 * instead.
 */
export interface Location {
  city: string
  /** Spelled out, e.g. "British Columbia" rather than "BC". */
  region: string
  country: string
  /** `city, region, country` — the long form, for a labelled row. */
  full: string
  /** `city, region` — the short form, for running prose. */
  cityRegion: string
}

export interface Profile {
  name: string
  /** RichText. e.g. "Manraj {{Singh}}" — the accent lands on the surname. */
  nameStylized: string
  /** Typed out in sequence in the hero; the first is rendered statically
   *  when the visitor prefers reduced motion (§7). */
  roles: string[]
  /** One line under the name in the sidebar. */
  tagline: string
  /** The single source for the city. Consumers pick `full` or `cityRegion`. */
  location: Location
  email: string
  /** E.164 for the tel: href. */
  phone: string
  /** Human formatting of `phone` for display. */
  phoneDisplay: string
  photo: string
  /** Alt text for the portrait. Never empty: the photo is meaningful content. */
  photoAlt: string
  /** Public résumé PDF, served from /public. Null hides the download button. */
  resumeUrl: string | null
  status: AvailabilityStatus
  socials: SocialLink[]
}

/* -------------------------------------------------------------------------- */
/* Articles — the units a section is built from                               */
/* -------------------------------------------------------------------------- */

/** A stat callout, e.g. "7.2" / "Years shipping backend systems". */
export interface Fact {
  id: string
  value: string
  label: string
  icon?: IconName
}

export interface InfoItem {
  id: string
  label: string
  /** RichText. */
  value: string
  icon?: IconName
  /** Renders the value as a link when set. */
  href?: string
  /**
   * Adds a copy button at the right of the row, which puts the value — with any
   * RichText stripped — on the clipboard.
   *
   * For rows whose value a visitor needs *as a string* rather than as a
   * destination: an email address gets typed into a form the site does not own,
   * whereas a `mailto:` link only helps someone whose mail client is the one the
   * browser will open. The two are not alternatives, so this does not replace the
   * `href`; both live in the same row.
   */
  copyable?: boolean
}

export type Proficiency = 'Advanced' | 'Proficient' | 'Working' | 'Familiar'

/**
 * A single skill. Deliberately years + a 4-step label rather than a
 * percentage: the bar reads the same, but the number is defensible in an
 * interview (§6.4, resolved in §11 item 4).
 */
export interface Skill {
  name: string
  years: number
  level: Proficiency
}

export interface SkillGroup {
  id: string
  label: string
  icon: IconName
  /**
   * Absent means one column of the enclosing grid, which is what every group
   * with a normal number of rows wants. Only a group long enough to stretch its
   * row and leave a void beside its neighbour states it, and it then lays its
   * own rows out in two columns so the card ends up roughly as tall as the
   * others rather than twice as wide and just as tall.
   */
  wide?: boolean
  skills: Skill[]
}

/**
 * A project's architecture page: a static HTML page in `web/public/designs`,
 * served beside the app rather than routed inside it.
 *
 * Root-relative and ending in `.html`, which `content/parse.ts` enforces. A path
 * without the extension would miss the file and land on CloudFront's rewrite
 * to `index.html`, which renders the app's own fallback route instead of the
 * diagram; `content/designs.node.test.ts` checks that every one ships.
 */
export interface ProjectDiagram {
  /** e.g. "/designs/ticket-assist.html". */
  href: string
  /** The visible words on the link, e.g. "Architecture diagram". */
  label: string
}

/**
 * A project nested inside a role. Résumé projects live here rather than in a
 * top-level section (§1), so each one keeps the employer context that makes it
 * legible.
 */
export interface ProjectItem {
  /** Stable; becomes the Phase 2 RAG citation anchor. Never renumber. */
  id: string
  name: string
  /** One line: what it was and why it mattered. RichText. */
  framing: string
  tags: string[]
  /** Revealed by <Collapsible>. RichText each. */
  bullets: string[]
  /** Rendered in the amber data accent. Never clickable. */
  metrics?: { label: string; value: string }[]
  /** A link to the project's architecture page, shown beside its tags. */
  diagram?: ProjectDiagram
  /**
   * Phase 2 seam (§6.3). Matches a filename in `knowledge/` and will resolve
   * to a deep-dive route and RAG citation target. Unused in Phase 1.
   */
  knowledgeDoc?: string
}

export interface TimelineItem {
  id: string
  title: string
  organization: string
  /** Shown as a note beside the organisation, e.g. "Acquired by Synopsys". */
  organizationNote?: string
  location: string
  dates: DateRange
  /** 1-2 sentences. RichText. */
  summary: string
  tags: string[]
  /** Résumé projects for this role. */
  projects?: ProjectItem[]
  /** Free-standing bullets for roles with no distinct projects. RichText. */
  bullets?: string[]
}

/** Where a standalone project's live site is, and what the button says. */
export interface ProjectLink {
  /** Absolute `https://` URL. Always opens in a new tab. */
  href: string
  /** The visible words on the button, e.g. "Visit live site". */
  label: string
  /** One line beside the button, e.g. why the site may be unreachable. */
  note?: string
}

/**
 * Puts a standalone project's live site in the site chrome: a link of its own
 * colour after the five section links (the navbar pill above `md`, a row in the
 * mobile header below it). At most one project on the site may set it.
 */
export interface ProjectSpotlight {
  /** The visible words, e.g. "Taabish Memories". */
  label: string
  /**
   * What stays visible when the navbar is too narrow for `label`, e.g.
   * "Taabish". It must be the first word or words of `label`: the rest is kept
   * as screen-reader text, so the link's name is still the whole label and the
   * visible part is always where that name starts (WCAG 2.5.3).
   */
  shortLabel: string
}

/** The spotlit project as the shell renders it. */
export interface Spotlight extends ProjectSpotlight {
  /** The project's own `link.href`, so the live URL is written down once. */
  href: string
}

/** A screenshot for a standalone project's preview frame. */
export interface ProjectImage {
  /** Root-relative path into `web/public`, e.g. "/projects/x-cover.webp". */
  src: string
  /** Required, and non-empty: a screenshot is content, not decoration. */
  alt: string
}

/**
 * A project that stands on its own: no role paid for it and no degree it came
 * out of, so there is nothing in the timeline to nest it under.
 *
 * It is a `ProjectItem` plus the two things a nested project inherits from its
 * parent card, since there is no parent: who did the work (`role`, where a role
 * card shows the employer) and when (`dates`). It also carries what no nested
 * project has, because none of them can be opened: a `link` to the running
 * thing.
 */
export interface StandaloneProject extends ProjectItem {
  /** Plain text, e.g. "Solo project: design, frontend, …". */
  role: string
  /** A null `end` renders as "Present". */
  dates: DateRange
  link: ProjectLink
  /** Also link to `link.href` from the site chrome. */
  spotlight?: ProjectSpotlight
  /** Plain text. What to try once there. */
  hint?: string
  /**
   * Plain text, and deliberately never a link: e.g. "Private repo, walkthrough
   * on request".
   */
  source?: string
  /**
   * The screenshot in the preview frame. Null until a real one exists: the frame
   * then draws a neutral placeholder rather than pointing at a missing file,
   * which CloudFront would answer with a 200 `text/html` page.
   */
  image: ProjectImage | null
}

/**
 * The article union. `kind` is the discriminant `ArticleBody` switches on, so
 * each component's props are exact and a typo in `kind` fails the build.
 */
export type Article =
  | { kind: 'text'; id: string; title?: string; body: string[]; portrait?: string }
  | { kind: 'facts'; id: string; title?: string; items: Fact[] }
  | {
      kind: 'timeline'
      id: string
      title?: string
      items: TimelineItem[]
      sort?: 'asc' | 'desc'
    }
  | { kind: 'skills'; id: string; title?: string; groups: SkillGroup[] }
  | { kind: 'projects'; id: string; title?: string; items: StandaloneProject[] }
  | { kind: 'infoList'; id: string; title?: string; items: InfoItem[] }
  | {
      kind: 'contactForm'
      id: string
      title?: string
      /** Offered in place of the form when the home server cannot be reached. */
      fallbackEmail: string
    }

export type ArticleKind = Article['kind']

/** Narrows the union to one member, so each article component types its props
 *  as `ArticleOf<'timeline'>` without restating the shape. */
export type ArticleOf<K extends ArticleKind> = Extract<Article, { kind: K }>

/* -------------------------------------------------------------------------- */
/* Sections                                                                   */
/* -------------------------------------------------------------------------- */

export type SectionId = 'about' | 'education' | 'skills' | 'experience' | 'contact'

/**
 * How a section arranges its articles (§6.4).
 *
 * A property of the *section*, not of an article: an article renderer cannot know
 * whether it is one of two things sharing a row, and the Contact brief — "form
 * left, direct channels right" — is a statement about the pair.
 *
 * `stack`  one column at every width, each article full-width. The default, and
 *          what all four other sections want: a timeline or a skills grid already
 *          manages its own internal columns and has nothing to sit beside.
 * `split`  two equal columns from `lg` up, one column below it, in source order.
 *          Only Contact uses it. `lg` rather than `md` because that is where
 *          ArticleSkills also stages its grid, and because below it the pane's
 *          content box is too narrow to halve.
 */
export type SectionLayout = 'stack' | 'split'

export interface SectionDef {
  id: SectionId
  /** Route path. Exactly one section owns '/'. */
  path: string
  navLabel: string
  /** Small line above the title, shown at lg and up. e.g. "Hello, world". */
  titlePrefix: string
  /** RichText. The full title, shown at lg and up. */
  titleLong: string
  /** Plain text. Substituted for `titleLong` below lg, and used as the
   *  document title on navigation (§7). */
  titleShort: string
  /** Meta description for this route. */
  description: string
  icon: IconName
  /** Absent means `stack`; only a section that needs `split` states it. */
  layout?: SectionLayout
  articles: Article[]
}
