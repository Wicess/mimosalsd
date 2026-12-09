import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EmailMessage } from '@/lib/mail/mailer'
import type { Order } from '@/lib/orders/types'

const events: unknown[] = []
vi.mock('@/lib/db/client', () => ({ db: { orderEvent: { create: vi.fn(async (a: unknown) => void events.push(a)) } } }))
let storageFails = false
vi.mock('@/lib/storage/r2', () => ({
  putObject: vi.fn(async () => {
    if (storageFails) throw new Error('R2 is down')
  }),
}))
const postMessage = vi.fn(async () => ({ id: 'msg_1' }))
vi.mock('@/lib/chat/core', () => ({ postMessage }))
vi.mock('@/lib/observability/report-error', () => ({ reportError: vi.fn() }))

const { setMailProvider } = await import('@/lib/mail/mailer')
const { sendReceivedInvoice } = await import('@/lib/invoices/deliver')

const sent: EmailMessage[] = []
const order = {
  id: 'o1', orderNumber: '202612-TEST01', orderToken: 'tok', email: 'buyer@example.test', phone: '5125550123',
  firstName: 'Dana', lastName: 'Whitfield', addressLine1: '1 Main St', city: 'Portland', stateCode: 'OR', postalCode: '97205',
  items: [{ productName: 'Root Bark', variantName: '1 lb', unitPriceCents: 12000, quantity: 1, lineTotalCents: 12000 }],
  subtotalCents: 12000, shippingCents: 800, discountCents: 0, subscriberDiscountCents: 0, appDiscountCents: 0, paymentDiscountCents: 0,
  totalCents: 12800, preferredPaymentMethod: 'ZELLE',
} as unknown as Order

describe('the invoice sent when an order is placed', () => {
  beforeEach(() => {
    sent.length = 0
    events.length = 0
    storageFails = false
    postMessage.mockClear()
    setMailProvider({ name: 'capture', send: async (m) => void sent.push(m) })
  })

  it('is emailed as an attached image AND posted to the chat', async () => {
    await sendReceivedInvoice(order, 'thread_1', 'Zelle')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toBe('buyer@example.test')
    expect(sent[0]!.attachments![0]!.name).toBe('Invoice 202612-TEST01.png')
    expect([...sent[0]!.attachments![0]!.content.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(sent[0]!.text).toContain('Your invoice is attached.')
    expect(postMessage).toHaveBeenCalledTimes(1)
  }, 60_000)

  it('is still emailed when the customer has no chat', async () => {
    await sendReceivedInvoice(order, null, 'Zelle')
    expect(postMessage).not.toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    expect(sent[0]!.attachments).toHaveLength(1)
  }, 60_000)

  it('still sends the email, without the image, when the image cannot be stored', async () => {
    storageFails = true
    await sendReceivedInvoice(order, 'thread_1', 'Zelle')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.attachments).toBeUndefined()
    expect(sent[0]!.text).not.toContain('invoice is attached')
  }, 60_000)
})
