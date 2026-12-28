import { describe, expect, it } from 'vitest'
import { formatAddress, parseUsAddress } from '@/lib/forms/address'

const ok = (input: string) => {
  const r = parseUsAddress(input)
  if (!r.ok) throw new Error(`${input} -> ${r.error}`)
  return r.address
}

describe('parseUsAddress', () => {
  it('splits a full address written on one line', () => {
    expect(ok('2140 Riverside Drive, Portland, OR 97205')).toEqual({
      addressLine1: '2140 Riverside Drive', addressLine2: '', city: 'Portland', stateCode: 'OR', postalCode: '97205',
    })
  })

  it('puts an apartment or suite on the second line', () => {
    expect(ok('12 Elm St, Apt 4B, Austin, TX 78701')).toMatchObject({ addressLine1: '12 Elm St', addressLine2: 'Apt 4B', city: 'Austin', stateCode: 'TX' })
    expect(ok('Apt 4B, 12 Elm St, Austin, TX 78701')).toMatchObject({ addressLine1: '12 Elm St', addressLine2: 'Apt 4B' })
  })

  it('reads a full state name, including two-word and prefixed ones', () => {
    expect(ok('1 Main St, Albany, New York 12207').stateCode).toBe('NY')
    expect(ok('1 Main St, Charleston, West Virginia 25301').stateCode).toBe('WV')
    expect(ok('1 Main St, Richmond, Virginia 23219').stateCode).toBe('VA')
    expect(ok('1 Main St, Washington, District of Columbia 20001').stateCode).toBe('DC')
  })

  it('does not mistake a city named like a state for the state', () => {
    expect(ok('9 Oak Ave, Oklahoma City, OK 73102')).toMatchObject({ city: 'Oklahoma City', stateCode: 'OK' })
    expect(ok('9 Oak Ave, Kansas City, Missouri 64108')).toMatchObject({ city: 'Kansas City', stateCode: 'MO' })
  })

  it('keeps a ZIP+4, ignores a trailing USA, and tolerates spacing and case', () => {
    expect(ok('  5 Pine Rd ,  Boise,  id   83702-1234, USA ').postalCode).toBe('83702-1234')
    expect(ok('5 Pine Rd, Boise, id 83702').stateCode).toBe('ID')
  })

  it('says what is missing rather than guessing', () => {
    expect(parseUsAddress('')).toMatchObject({ ok: false })
    expect(parseUsAddress('123 Main St, Portland, OR')).toMatchObject({ ok: false, error: expect.stringContaining('ZIP') })
    expect(parseUsAddress('123 Main St, Portland 97205')).toMatchObject({ ok: false, error: expect.stringContaining('state') })
    expect(parseUsAddress('123 Main St Portland OR 97205')).toMatchObject({ ok: false, error: expect.stringContaining('comma') })
    expect(parseUsAddress('Cameroon, Yaounde, XX 23688')).toMatchObject({ ok: false })
  })

  it('round-trips with formatAddress', () => {
    const a = ok('12 Elm St, Apt 4B, Austin, TX 78701')
    expect(formatAddress(a)).toBe('12 Elm St, Apt 4B, Austin, TX 78701')
    expect(formatAddress({})).toBe('')
  })
})
