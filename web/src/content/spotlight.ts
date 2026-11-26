/**
 * The one project the site chrome links to directly: the navbar's last tab above
 * `md`, and a row under the identity strip below it (components/shell/
 * SpotlightLink.tsx).
 *
 * It is chosen in the content, by the project that sets `spotlight` in its JSON,
 * rather than named here. The project already states its live URL in
 * `link.href`, so the chrome reads that, and the address the card's button opens
 * and the address the nav opens cannot drift apart.
 *
 * Searched across every section, not just About, so moving the project to
 * another section's `projects` article keeps its place in the nav. "At most one"
 * is enforced here, at module load, for the same reason every other content rule
 * is enforced in `parse.ts`: a second spotlight is a content mistake, and it
 * should fail the build with the ids involved rather than quietly lose one of
 * the two.
 */
import { ContentError } from '@/content/parse'
import { SECTIONS } from '@/content/sections'
import type { SectionDef, Spotlight } from '@/types/content'

export function findSpotlight(sections: readonly SectionDef[]): Spotlight | null {
  const lit = sections.flatMap((section) =>
    section.articles.flatMap((article) =>
      article.kind === 'projects' ? article.items.filter((project) => project.spotlight) : [],
    ),
  )

  if (lit.length > 1) {
    throw new ContentError(
      `content/data: at most one project may set "spotlight", but ${lit.length} do: ` +
        lit.map((project) => project.id).join(', '),
    )
  }

  const [project] = lit
  if (!project?.spotlight) return null

  return { ...project.spotlight, href: project.link.href }
}

/** Null when no project sets `spotlight`; the chrome then renders nothing. */
export const spotlight = findSpotlight(SECTIONS)
