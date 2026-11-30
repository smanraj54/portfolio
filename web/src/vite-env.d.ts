/// <reference types="vite/client" />

/**
 * Typed build-time configuration. Every one of these is inlined into the
 * bundle and therefore public by definition, so none of them may be a secret.
 */
interface ImportMetaEnv {
  /** Production origin, no trailing slash. Falls back to a default in lib/site.ts. */
  readonly VITE_SITE_ORIGIN?: string

  /**
   * The portfolio API on the home server, e.g.
   * https://<machine>.<tailnet>.ts.net/portfolio-api — no trailing slash needed.
   * Unset, the contact form shows the "email me" notice instead.
   */
  readonly VITE_CONTACT_API_URL?: string

  /** "true" resolves the contact form locally without sending mail. */
  readonly VITE_CONTACT_FAKE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
