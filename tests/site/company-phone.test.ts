import { describe, expect, it } from 'vitest'
import { BRAND } from '@/lib/brand'
import { DEFAULT_COMPANY_PHONE, normaliseCompanyPhone } from '@/lib/site/company-phone'
import { organization } from '@/lib/seo/structured-data'

describe('the company phone number', () => {
  it('is +1 (414) 398-9648 until the admin saves another', () => {
    expect(DEFAULT_COMPANY_PHONE).toEqual({ display: '+1 (414) 398-9648', e164: '+14143989648' })
    expect(BRAND.phone).toBe('+1 (414) 398-9648')
  })

  it.each(['+1 (414) 398-9648', '414-398-9648', '(414) 398 9648', '414.398.9648', '4143989648', '1-414-398-9648', '+14143989648'])(
    'reads %s as the same number',
    (typed) => {
      expect(normaliseCompanyPhone(typed)).toEqual({ display: '+1 (414) 398-9648', e164: '+14143989648' })
    },
  )

  it.each(['', '398-9648', '123-456-7890', '014-398-9648', '414-198-9648', '+44 20 7946 0958', 'call me', '414-398-96480', '<script>', 42, null])(
    'refuses %j',
    (typed) => {
      expect(normaliseCompanyPhone(typed)).toBeNull()
    },
  )

  it('is what the structured data carries, in E.164, when the admin has set one', () => {
    const node = organization('sales@mimosalsd.com', { e164: '+15125550123' })
    expect(node.telephone).toBe('+15125550123')
    expect(node.contactPoint[0]?.telephone).toBe('+15125550123')
  })
})
