# Brief: add "Taabish Memories" to the portfolio

You are working in the codebase of my portfolio site, https://manrajsingh.ca.
Add one project, **Taabish Memories**, whose live site is
https://taabish.manrajsingh.ca. Recruiters should be able to read about it here
and click through to it.

**You decide** where it goes and how it looks: which section, its order among the
other projects, whether it is featured, and whether it gets a card, a case-study
page, or both. Follow the site's existing components, data files, styles and
conventions. Weigh it against the other projects using the facts below. Do not
copy any styling from the Taabish site.

Everything you need about the project is in this file. You cannot reach its
source code (the repository is private).

---

## 1. Facts

| | |
| --- | --- |
| Name | Taabish Memories |
| Live URL | https://taabish.manrajsingh.ca |
| Source code | Private repository. Do not link to GitHub. If the site shows a source label, use "Private repo, walkthrough on request" |
| Type | Full-stack web app, self-hosted, with local AI |
| Role | Solo project: design, frontend, backend, infrastructure, deployment and operations |
| Status | Live in production, version 4.11.2, actively developed |
| Started | November 2026 |
| Scale of work | 160+ commits, 160 test files, a TypeScript monorepo of four packages (frontend, backend, infrastructure, shared contract) |

## 2. Copy you can use

Edit it to fit the site's voice and length limits. Do not add claims that are
not here.

**Tagline (one line)**
> A self-hosted family photo and video journal: a cloud frontend, a home server, and local AI.

**Short description (card, about 40 words)**
> A private photo and video journal for a child's early years. The React site runs on AWS, while the photos, the database and the AI models stay on a computer at home. Permissions are enforced on every path, including the AI.

**Long description (case study, about 120 words)**
> Taabish Memories is a photo and video journal for recording a child's life and sharing chosen moments with family. The static React frontend is served from S3 and CloudFront. The API, SQLite database, media archive and AI models run on a Mac at home, reached through a WireGuard relay that passes the encrypted connection through unread, so family photos never pass through a cloud provider. Visitors sign in with Google. Three visibility levels for each memory and seven user roles decide who sees what, and the server enforces those rules on feeds, search, signed media links, AI retrieval and face data. Uploads from a phone are resumable and verified end to end. Local models describe photos for search, find similar memories and answer questions with cited sources.

**Highlights (pick 3–6)**
- **Split deployment.** AWS serves only the application files. A home server owns the media, metadata and AI inference, and the home machine has no open inbound ports.
- **Permissions enforced on the server everywhere.** Three visibility levels and seven roles apply to the feed, search, single reads, HMAC-signed expiring media URLs, AI context and people data. Tests cover every role.
- **Phone uploads that recover.** Files go up in resumable 8 MB pieces and are verified end to end, with SHA-256 duplicate detection, retries and cancellation. Each piece takes the fastest route: home Wi-Fi, a direct WebRTC connection or the public tunnel.
- **Local AI.** Ollama models describe photos and videos for search and alt text. sqlite-vec stores vectors for "more like this". Chat answers stream with cited memory cards, and each account has an hourly usage allowance.
- **Faces stay on the machine.** Face detection runs locally with ONNX Runtime (YuNet and SFace) in a supervised worker thread. Trusted family members name people through a shared workflow.
- **Production operations.** A push to main deploys through a self-hosted GitHub Actions runner. A failed health check rolls the deploy back. The project also has additive migrations, structured logs, consistent SQLite snapshots and an owner kill switch.
- **A themed, mobile-first UI.** It has four themes, two of them seasonal: Autumn with falling leaves drawn on a canvas, and Winter with snow and a snow globe you can drag or shake with your phone. Each theme has light, dark and automatic modes, and the UI is built for keyboard and screen-reader use.

**Tech tags** (use the most relevant 8–12 if space is short)
TypeScript · React 19 · Vite · Tailwind CSS v4 · TanStack Query · Hono · Node.js 24 · SQLite · sqlite-vec · sharp · ffmpeg · WebRTC · Ollama · ONNX Runtime · AWS CDK · S3 · CloudFront · Route 53 · WireGuard · HAProxy · Caddy · GitHub Actions · Vitest · Google Sign-In

**Link label**: "Visit live site" (or the site's existing equivalent)

## 3. What a recruiter sees after clicking

- Without signing in, a visitor sees the **public** memories (8 photos as of
  2026-11-26), the age timeline, search, tag and milestone filters, and the photo
  viewer. Blurred placeholder tiles hint that more memories exist for signed-in
  family.
- The **palette button** in the header switches themes. Winter's snow globe and
  Autumn's lantern are the most fun to try. A hint like "Try the theme switcher
  in the header" is a good call to action.
- The AI chat, "More like this" and People buttons are visible but locked, and
  open a Google sign-in prompt. Recruiters are not expected to sign in.
- **It runs on a home computer.** If that machine is asleep or offline, the site
  shows an offline screen. Next to the link, add a short note, for example:
  "Served from a home server, so it may occasionally be offline."

## 4. Rules

1. **Link only to https://taabish.manrajsingh.ca**, opening in a new tab with
   `rel="noopener noreferrer"`. Never link, embed or mention the API host or any
   other address behind the site.
2. **No photos from the site.** It is a real child's journal. Do not hot-link,
   download, scrape or iframe its images. If the layout needs an image, use a
   placeholder (a neutral gradient or an abstract icon) and leave a clearly
   named slot, for example `taabish-memories-cover.webp`, for a screenshot I
   will supply.
3. **No personal details.** Do not publish the child's date or time of birth,
   age, family names or relationships, or any email address.
4. **Do not tell visitors to sign in.** The signed-out view is the demo. Signing
   in shows family photos and sends me an email.
5. **Do not overclaim.** Do not call it open source. Do not claim automatic face
   recognition: faces are detected, but matching known people is deliberately
   turned off. Do not quote traffic, uptime or user numbers.
6. If the portfolio uses an accent color for each project, use `#9E2A2B`
   (Autumn, the theme currently on) or `#3B6FB6` (Lullaby, the default theme).
   Use either only if the site's design system allows it.

## 5. Done when

- The project appears where you judged it belongs, using the site's existing
  patterns, and renders correctly on phone and desktop widths in light and dark
  mode if the site has both.
- The link opens https://taabish.manrajsingh.ca in a new tab.
- No GitHub link, no API address, no photos from the site, and none of the
  personal details listed in §4.3 are on the page.
- The page passes the site's own build, lint and tests.
- Tell me where you put the project and why, and which image slot needs a
  screenshot from me.
