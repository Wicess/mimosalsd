import 'server-only'
import { absoluteUrl, url as siteUrl } from '@/lib/seo/routes'
import { getMergedProduct } from './merged'
import { displayImageFor } from './sample-images'

/**
 * A product as a push announcement or an email card shows it: name, photo, the
 * lowest in-stock price and its page.
 *
 * Read from the live catalogue every time it is used, never stored with the
 * announcement or the blast: a price written down once goes on being told after
 * it changes, and nothing would ever re-read it.
 */
export interface ProductCard {
  readonly slug: string
  readonly name: string
  /** Absolute https URL, or undefined when the product has no photo. */
  readonly imageUrl?: string
  readonly imageAlt: string
  /** Lowest price among in-stock variants (or all variants when none is in stock). */
  readonly fromCents?: number
  /** True when there is more than one price, so the card says "from". */
  readonly priceVaries: boolean
  /** Site path of the product page. */
  readonly path: string
  readonly url: string
  readonly isActive: boolean
}

export async function productCard(slug: string): Promise<ProductCard | undefined> {
  const product = await getMergedProduct(slug)
  if (!product) return undefined
  const image = displayImageFor(product)
  const inStock = product.variants.filter((v) => v.inStock)
  const prices = (inStock.length > 0 ? inStock : product.variants).map((v) => v.priceCents)
  const path = siteUrl.product(product.slug)
  return {
    slug: product.slug,
    name: product.name,
    imageUrl: image?.src.startsWith('https://') ? image.src : undefined,
    imageAlt: image?.alt ?? product.name,
    fromCents: prices.length > 0 ? Math.min(...prices) : undefined,
    priceVaries: new Set(prices).size > 1,
    path,
    url: absoluteUrl(path),
    isActive: product.isActive,
  }
}

/** Several cards in order, skipping any slug that no longer exists or is switched off. */
export async function productCards(slugs: readonly string[]): Promise<ProductCard[]> {
  const cards = await Promise.all(slugs.map((slug) => productCard(slug)))
  return cards.filter((c): c is ProductCard => Boolean(c?.isActive))
}
