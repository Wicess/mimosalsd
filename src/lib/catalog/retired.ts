import { CATEGORIES } from './catalog.data'
import { catalog } from './repository'
import type { Category } from './types'

/**
 * Categories taken off the storefront (see `Category.retired`).
 *
 * This is a layer over the catalogue, not a change to it: the repository still knows
 * every category and product, so the compliance and pricing code behind them keeps
 * working and keeps its tests, and bringing a category back is removing one flag.
 * Everything a visitor, a crawler or the proxy sees goes through here.
 *
 * Products added straight to the database (not through the admin form) appear after the
 * next deploy, because the catalogue cache is only cleared by an admin save or a new build.
 */
export function isRetiredCategory(slug: string): boolean {
  return CATEGORIES.some((c) => c.slug === slug && c.retired === true)
}

/** The categories a visitor can see: navigation, the shop, the sitemap, llms.txt, the quote form. */
export function openCategories(): readonly Category[] {
  return catalog.listCategories().filter((c) => !c.retired)
}

/** One category, or undefined when it does not exist or has been retired (a real 404). */
export function getOpenCategory(slug: string): Category | undefined {
  const category = catalog.getCategory(slug)
  return category && !category.retired ? category : undefined
}
