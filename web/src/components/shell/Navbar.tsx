/**
 * The desktop nav pill, top right (§4.2).
 *
 * A documented addition to the plan's component list, which names only a TabBar:
 * the tab bar is mobile-only, so at `md` and up there would otherwise be no way
 * to change section. It sits in the right-hand column above the stage rather
 * than floating over it, so it can never overlap a section's heading.
 *
 * The theme toggle is beside the `<nav>` and not inside it — changing the theme
 * is not navigation, and putting it in the nav landmark would have a screen
 * reader announce it as a sixth destination.
 *
 * The spotlight link is the opposite case, and so it is inside: it *is* a
 * destination, the project's live site. It goes after the `<ul>` rather than
 * into it, though, so the list a screen reader counts stays the five sections,
 * and the link that leaves the site is announced as what it is, on its own.
 *
 * The row is a size container, and the pill gives way in two steps as the column
 * narrows: first the five section labels drop to their icons, then the spotlight
 * drops to its short label. A container query and not a breakpoint, because the
 * column's width depends on the sidebar as much as on the window: the same
 * 1024px window leaves this row 720px beside the full sidebar and 880px beside
 * the shrunk one. Before this the labelled pill was simply wider than the column
 * from 768px to about 950px beside the full sidebar, and spilled left over it.
 *
 * The labels are hidden with `sr-only`, not `hidden`, so every link keeps its
 * words as its name. With the full sidebar open, the same five labels are on
 * screen beside it anyway.
 */
import clsx from 'clsx'
import { SectionLink } from '@/components/shell/SectionLink'
import { SpotlightLink } from '@/components/shell/SpotlightLink'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { SECTIONS } from '@/content/sections'
import { spotlight } from '@/content/spotlight'

/**
 * The row widths where each step happens, in rem so they move with the text
 * they make room for. Each is what the row then has to hold, measured in Chrome
 * with the fonts loaded (the pill, the 8px gap, the 50px theme toggle), plus a
 * few pixels to spare:
 *
 *   labels + "Taabish Memories"   781 + 58 = 839px  → labels from 53rem (848px)
 *   icons  + "Taabish Memories"   427 + 58 = 485px  → full name from 31rem (496px)
 *   icons  + "Taabish"            356 + 58 = 414px  → fits the narrowest row, 464px
 *
 * So beside the full sidebar the labels show from a 1152px window and the full
 * name from 800px; beside the shrunk one, the labels from 992px. Re-measure if a
 * section label or the spotlight's label changes length.
 *
 * Spelled out in full rather than built from a number: Tailwind finds classes by
 * scanning the source for complete strings, and never sees one assembled at
 * runtime.
 */
const SECTION_LABEL_COLLAPSE = '@max-[53rem]:sr-only'
const SPOTLIGHT_REST_COLLAPSE = '@max-[31rem]:sr-only'

export function Navbar({ className }: { className?: string }) {
  return (
    <div className={clsx('@container flex items-center justify-end gap-shell', className)}>
      <nav aria-label="Sections" className="flex items-center gap-1 rounded-card border bg-card p-1.5">
        <ul role="list" className="flex items-center gap-1">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <SectionLink section={section} labelClassName={SECTION_LABEL_COLLAPSE} />
            </li>
          ))}
        </ul>
        {spotlight ? (
          <SpotlightLink
            spotlight={spotlight}
            layout="tab"
            restClassName={SPOTLIGHT_REST_COLLAPSE}
          />
        ) : null}
      </nav>

      <div className="flex items-center rounded-card border bg-card p-1.5">
        <ThemeToggle />
      </div>
    </div>
  )
}
