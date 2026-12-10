import 'server-only'
import { cacheTag } from 'next/cache'
import { db } from '@/lib/db/client'
import { SITE_SETTINGS_TAG } from './company-email'
import { COMPANY_PHONE_KEY, DEFAULT_COMPANY_PHONE, normaliseCompanyPhone, type CompanyPhone } from './company-phone'

/**
 * Cached under SITE_SETTINGS_TAG, like the company email, so saving it in the admin
 * refreshes every page that shows it. A database error is thrown out of here rather
 * than caught, so a failure is never cached as if it were the answer.
 */
async function readStoredCompanyPhone(): Promise<string | null> {
  'use cache: remote'
  cacheTag(SITE_SETTINGS_TAG)
  const row = await db.setting.findUnique({ where: { key: COMPANY_PHONE_KEY }, select: { value: true } })
  return row?.value ?? null
}

/** The company's phone number, as set in the admin. */
export async function getCompanyPhone(): Promise<CompanyPhone> {
  try {
    return normaliseCompanyPhone(await readStoredCompanyPhone()) ?? DEFAULT_COMPANY_PHONE
  } catch {
    // The database is unreachable. The default is the real number, so the page still
    // tells people how to reach the business.
    return DEFAULT_COMPANY_PHONE
  }
}
