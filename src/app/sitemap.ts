import { openCategories } from '@/lib/catalog/retired'
import type { MetadataRoute } from 'next'
import { cacheTag } from 'next/cache'
import { db } from '@/lib/db/client'
import { CATALOG_TAG, LAB_TAG, listMergedBatches, listMergedProducts } from '@/lib/catalog/merged'
import { catalog } from '@/lib/catalog/repository'
import { getAllStateLegality } from '@/lib/legality/state-pages'
import { ensureLiveStateRules } from '@/lib/compliance/live-state-rules'
import { STATE_RULES_TAG } from '@/lib/compliance/prisma-state-rules'
import { publishedLocations } from '@/lib/locations/locations'
import { CONTENT_TAG, listAllGuides, listAllPosts } from '@/lib/content/merged-content'
import { POLICIES } from '@/lib/content/policies'
import { ROUTES, absoluteUrl, url } from '@/lib/seo/routes'

/**
 * Sitemap.
 *
 * `lastModified` deliberately does NOT use `new Date()`.
 *
 * Stamping "now" on every URL on every request tells Google that the entire site
 * changed today, every day. Google ignores lastmod it does not trust, so a dishonest
 * value is strictly worse than none — it burns the signal we most want when we start
 * publishing state pages and refreshing content weekly. It also made this route
 * render dynamically on every crawler hit.
 *
 * Real per-entry dates arrive with the content models in Steps 15–17; until then a
 * stable release date is both honest and cacheable.
 */
// Moved to 2026-09-28: home, shop, about, FAQ and every policy were rewritten that day.
const RELEASE_DATE = new Date('2026-09-28T00:00:00Z')

/*
  Rewritten in this site's own words on 2026-11-03, when the last text shared with the
  parent build was replaced: the home page, the shop index, the FAQ and the trust pages.
  Each keeps this date until it genuinely changes again.
*/
const REWRITTEN_DATE = new Date('2026-11-03T00:00:00Z')
const REWRITTEN = new Set(['home', 'shop', 'faq', 'lab-results', 'contact', 'bulk', 'legal-disclaimer', 'shop-near-me'])

/*
  WHAT THIS SITE IS ABOUT, TOLD TO THE CRAWLER IN ORDER AND PRIORITY.

  Root bark for natural dyeing is the subject this site writes about and the one its
  guides, articles and state pages are built on, so its category and products lead the
  file and carry the highest priorities. Every other line is still listed, indexable and
  linked; it simply comes after, at a lower priority. Bing allocates crawl by crawl
  value, so the order and weights are a request about where to spend it first.
*/
const FOCUS_CATEGORY = 'mimosa-hostilis'
const FOCUS_PRIORITY = { category: 1.0, product: 0.95 } as const
const OTHER_PRIORITY = { category: 0.6, product: 0.5 } as const

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache: remote'
  /*
    Both tags: publishing a product drops this entry, and so does publishing or
    unpublishing a post or guide. With only the catalogue tag, an article written
    in the admin would be live, linked and notified to IndexNow — and missing from
    the sitemap until something unrelated happened to invalidate it.
  */
  cacheTag(CATALOG_TAG, CONTENT_TAG, STATE_RULES_TAG, LAB_TAG)
  // The legality entries take their lastmod from each rule's review date, so they
  // have to be the LIVE rules — a lastmod from the seed is a date that is not true.
  await ensureLiveStateRules()

  /*
   * Policy pages carry their own reviewed date, so they get it. Bing treats lastmod
   * as a freshness signal it can verify, and a real date on a page that genuinely
   * changed is worth more than a uniform one across everything — which is the same
   * argument the comment above makes against `new Date()`.
   */
  const policyDates = new Map(
    // The later of the review date and the 2026-11-03 rewrite: the page changed that day.
    POLICIES.map((p) => [url.policy(p.slug), new Date(Math.max(Date.parse(p.lastReviewedAt), REWRITTEN_DATE.getTime()))] as const),
  )

  const staticEntries = Object.values(ROUTES)
    .filter((r) => r.inSitemap && !r.pattern.includes('['))
    // The locations hub is noindex until a real location is published (rule 12).
    .filter((r) => r.id !== 'locations-hub' || publishedLocations().length > 0)
    .map((r) => ({
      url: absoluteUrl(r.pattern),
      lastModified: policyDates.get(r.pattern) ?? (REWRITTEN.has(r.id) ? REWRITTEN_DATE : RELEASE_DATE),
      changeFrequency: r.changeFrequency,
      priority: r.priority,
    }))

  const merged = await listMergedProducts()
  // An empty category renders noindex (shop/[category]), so it is not submitted either.
  const categoryEntries = openCategories().filter((c) => merged.some((p) => p.categorySlug === c.slug)).map((c) => ({
    url: absoluteUrl(url.category(c.slug)),
    lastModified: RELEASE_DATE,
    changeFrequency: ROUTES.category.changeFrequency,
    priority: c.slug === FOCUS_CATEGORY ? FOCUS_PRIORITY.category : OTHER_PRIORITY.category,
    focus: c.slug === FOCUS_CATEGORY,
  }))

  /*
    The MERGED catalogue, so a product posted from the admin panel is listed and a
    deactivated one is not. Tagged below, so posting or editing refreshes this.

    A posted product has no `lastModified`. Its dates are not in the merged shape,
    and the authored release date would predate the product itself. A sitemap
    date that is wrong is worse than none: search engines stop trusting all of them.
  */
  /*
    The real date a posted product last changed, from its own row: the merged shape
    carries no date, but the database does. An authored product keeps the release date.
  */
  const postedDates = new Map(
    (await db.postedProduct.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }).catch(() => [])).map(
      (r) => [r.slug, r.updatedAt] as const,
    ),
  )
  const productEntries = merged.map((p) => ({
    url: absoluteUrl(url.product(p.slug)),
    ...(postedDates.get(p.slug)
      ? { lastModified: postedDates.get(p.slug) }
      : catalog.getProduct(p.slug)
        ? { lastModified: RELEASE_DATE }
        : {}),
    changeFrequency: ROUTES.product.changeFrequency,
    priority: p.categorySlug === FOCUS_CATEGORY ? FOCUS_PRIORITY.product : OTHER_PRIORITY.product,
    focus: p.categorySlug === FOCUS_CATEGORY,
  }))

  const batchEntries = (await listMergedBatches()).map((b) => ({
    url: absoluteUrl(url.labBatch(b.batchCode)),
    lastModified: new Date(b.testedAt),
    changeFrequency: ROUTES.labBatch.changeFrequency,
    priority: ROUTES.labBatch.priority,
  }))

  /**
   * Only PUBLISHABLE state pages are submitted.
   *
   * A page without a reviewed statute renders `noindex`, and submitting a noindex URL
   * in a sitemap is a contradiction Google notices — it erodes trust in the whole
   * file. The gate lives in one place (`isPublishable`), and both the meta robots tag
   * and this list read it, so the two can never disagree.
   */
  const stateEntries = getAllStateLegality()
    .filter((s) => s.isPublishable)
    .map((s) => ({
      url: absoluteUrl(url.legalityState(s.slug)),
      lastModified: new Date(s.lastReviewedAt),
      changeFrequency: ROUTES.legalityState.changeFrequency,
      priority: ROUTES.legalityState.priority,
    }))

  // Only locations that physically exist and have a claimed GBP.
  const locationEntries = publishedLocations().map((l) => ({
    url: absoluteUrl(url.location(l.slug)),
    lastModified: RELEASE_DATE,
    changeFrequency: ROUTES.location.changeFrequency,
    priority: ROUTES.location.priority,
  }))

  /*
    Content carries REAL dates — this is where an honest lastmod earns its keep.

    Merged, so admin-published pieces are listed beside the authored ones. If the
    database is unreachable while this is built, the lists degrade to authored
    content only — the same trade the product entries above make: a sitemap missing
    a few entries until the next refresh is better than one that fails to generate.
  */
  const [allPosts, allGuides] = await Promise.all([listAllPosts(), listAllGuides()])
  const postEntries = allPosts.map((p) => ({
    url: absoluteUrl(url.blogPost(p.slug)),
    lastModified: new Date(p.updatedAt),
    changeFrequency: ROUTES.blogPost.changeFrequency,
    priority: ROUTES.blogPost.priority,
  }))

  const guideEntries = allGuides.map((g) => ({
    url: absoluteUrl(url.guide(g.slug)),
    lastModified: new Date(g.updatedAt),
    changeFrequency: ROUTES.guide.changeFrequency,
    priority: ROUTES.guide.priority,
  }))

  const focus = <T extends { focus: boolean }>(xs: T[], want: boolean) =>
    xs.filter((x) => x.focus === want).map((x) => {
      const entry: Omit<T, 'focus'> & { focus?: boolean } = { ...x }
      delete entry.focus
      return entry
    })
  const homeUrl = absoluteUrl(ROUTES.home.pattern)
  const home = staticEntries.filter((e) => e.url === homeUrl)
  const otherStatic = staticEntries.filter((e) => e.url !== homeUrl)

  // Root bark first, then what is written about it, then everything else.
  return [
    ...home,
    ...focus(categoryEntries, true),
    ...focus(productEntries, true),
    ...guideEntries,
    ...postEntries,
    ...stateEntries,
    ...otherStatic,
    ...locationEntries,
    ...focus(categoryEntries, false),
    ...focus(productEntries, false),
    ...batchEntries,
  ]
}
