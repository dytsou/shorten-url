export interface SlugRules {
  customLink: boolean
  maxLength: number
  reservedSlugs: string[]
}

// Injected by frontend/vite.config.ts from the same deployer config the Worker reads.
declare const __SLUG_RULES__: SlugRules

export const slugRules: SlugRules = __SLUG_RULES__
