import { JURISDICTIONS } from '@/lib/compliance/jurisdictions'

/**
 * A delivery address typed into ONE box, split into the fields the order needs.
 *
 * The order still stores street, city, state and ZIP separately, because shipping and
 * what may legally be sent are decided from the state and the ZIP. This only changes
 * how a customer can give them: all at once, the way an address is written on an
 * envelope, or as separate fields. The split is shown back to the customer before
 * they order, and the server checks the same fields either way.
 *
 * It reads the shape "Street, [Apt,] City, State ZIP". The state can be its two-letter
 * code or its full name, and a trailing "USA" is ignored. When it cannot be sure, it
 * says what is missing; it never guesses a city out of a street.
 */

export interface ParsedAddress {
  readonly addressLine1: string
  readonly addressLine2: string
  readonly city: string
  readonly stateCode: string
  readonly postalCode: string
}

export type AddressParse = { readonly ok: true; readonly address: ParsedAddress } | { readonly ok: false; readonly error: string }

const COUNTRY_TAIL = /[\s,]+(?:USA|U\.S\.A\.?|US|U\.S\.|United States(?: of America)?)\.?$/i
const UNIT = /^(?:apt|apartment|suite|ste|unit|bldg|building|floor|fl|room|rm|#)\b/i

/** Longest names first, so "West Virginia" is read before "Virginia". */
const BY_NAME_LENGTH = [...JURISDICTIONS].sort((a, b) => b.name.length - a.name.length)

const trimEdges = (text: string) => text.replace(/^[\s,]+|[\s,]+$/g, '')

export function parseUsAddress(input: string): AddressParse {
  let text = input.replace(/\s+/g, ' ').trim()
  if (!text) return { ok: false, error: 'Type your full delivery address.' }
  text = text.replace(COUNTRY_TAIL, '')

  const zip = /(?:^|[\s,])(\d{5})(?:-(\d{4}))?$/.exec(text)
  if (!zip) return { ok: false, error: 'Add your 5-digit ZIP code at the end, like "Portland, OR 97205".' }
  const postalCode = zip[2] ? `${zip[1]}-${zip[2]}` : zip[1]!
  let rest = trimEdges(text.slice(0, zip.index))

  let stateCode: string | null = null
  const lower = rest.toLowerCase()
  for (const j of BY_NAME_LENGTH) {
    const name = j.name.toLowerCase()
    if (lower === name || lower.endsWith(` ${name}`) || lower.endsWith(`,${name}`)) {
      stateCode = j.code
      rest = trimEdges(rest.slice(0, rest.length - name.length))
      break
    }
  }
  if (!stateCode) {
    const code = /(?:^|[\s,])([A-Za-z]{2})\.?$/.exec(rest)
    const found = code && JURISDICTIONS.find((j) => j.code === code[1]!.toUpperCase())
    if (found && code) {
      stateCode = found.code
      rest = trimEdges(rest.slice(0, code.index))
    }
  }
  if (!stateCode) return { ok: false, error: 'Add your state before the ZIP code, like "OR 97205" or "Oregon 97205".' }

  const parts = rest.split(',').map((p) => p.trim()).filter(Boolean)
  if (parts.length < 2) {
    return { ok: false, error: 'Separate the street from the city with a comma, like "123 Main St, Portland, OR 97205".' }
  }
  const city = parts[parts.length - 1]!
  if (!/[a-z]/i.test(city)) return { ok: false, error: 'Add your city between the street and the state.' }
  const street = parts.slice(0, -1)
  const addressLine1 = street[0]!
  if (addressLine1.length < 3) return { ok: false, error: 'Add your street address, with the house or building number.' }
  const extra = street.slice(1)
  const addressLine2 = extra.join(', ')
  // A unit written first ("Apt 4, 123 Main St") still leads with the street.
  if (UNIT.test(addressLine1) && extra.length > 0 && !UNIT.test(extra[0]!)) {
    return { ok: true, address: { addressLine1: extra[0]!, addressLine2: [addressLine1, ...extra.slice(1)].join(', '), city, stateCode, postalCode } }
  }
  return { ok: true, address: { addressLine1, addressLine2, city, stateCode, postalCode } }
}

/** The fields as one line, the way they read on an envelope. Empty when there is nothing yet. */
export function formatAddress(a: Partial<ParsedAddress>): string {
  const state = [a.stateCode, a.postalCode].filter(Boolean).join(' ')
  return [a.addressLine1, a.addressLine2, a.city, state].filter((part) => part && part.trim()).join(', ')
}
