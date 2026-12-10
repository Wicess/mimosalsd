import { BRAND } from '@/lib/brand'

/**
 * The company's phone number, set in Admin → Settings like the company email.
 *
 * It is shown to people ("+1 (414) 398-9648") and handed to machines in E.164
 * ("+14143989648") for `tel:` links and schema.org's `telephone`. Both are derived
 * from the ONE number the owner types, so the two can never disagree.
 *
 * US numbers only: the shop is US-only (CLAUDE.md rule 14), and a number that is not
 * a ten-digit US one is almost always a typo that would end up on every contact link.
 *
 * Pure, so client code, the proxy and tests can use it.
 */

export const COMPANY_PHONE_KEY = 'company.phone'

export interface CompanyPhone {
  /** What a person reads: +1 (414) 398-9648 */
  readonly display: string
  /** What a tel: link and structured data want: +14143989648 */
  readonly e164: string
}

/** Used until a number is saved in the admin, and wherever the database cannot be reached. */
export const DEFAULT_COMPANY_PHONE: CompanyPhone = { display: BRAND.phone, e164: BRAND.phoneE164 }

/**
 * A usable US number, or null. Accepts any common way of typing one: spaces, dashes,
 * dots, brackets, a leading +1 or 1. The area code and the exchange cannot begin with
 * 0 or 1 in the North American numbering plan, which is what rejects "123-456-7890".
 */
export function normaliseCompanyPhone(raw: unknown): CompanyPhone | null {
  if (typeof raw !== 'string' || raw.length > 40) return null
  if (!/^[\d\s().+-]+$/.test(raw.trim())) return null
  const digits = raw.replace(/\D/g, '')
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if (national.length !== 10 || !/^[2-9]\d{2}[2-9]\d{6}$/.test(national)) return null
  return {
    display: `+1 (${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`,
    e164: `+1${national}`,
  }
}
