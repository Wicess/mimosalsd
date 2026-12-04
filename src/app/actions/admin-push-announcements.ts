'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { requireArea } from '@/lib/admin/guard'
import { recordAdminAction } from '@/lib/admin/audit'
import { productCard } from '@/lib/catalog/product-card'
import { scanText } from '@/lib/compliance/lexicon'
import { db } from '@/lib/db/client'
import { BODY_MAX, safePushPath, TITLE_MAX, type PushMessage } from '@/lib/push/payload'
import { broadcastPush, sendPushToVisitor } from '@/lib/push/server'
import { absoluteUrl } from '@/lib/seo/routes'
import { isVisitorId, VISITOR_COOKIE } from '@/lib/visitors/cookie'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SAVED PRODUCT ANNOUNCEMENTS — WHAM's "announcements", on this site.
 *
 *  Written once, sent to everyone with notifications on whenever the operator
 *  taps Send, as many times as they like. Each send goes through the same
 *  compliance lexicon as the one-off composer (CLAUDE.md rule 4) — checked at
 *  send time, not trusted from when it was saved — and is written to the audit
 *  trail and to PushBroadcast, the history of everything that went out.
 *
 *  The product's photo and page are read from the live catalogue at send time,
 *  so a changed photo follows, and a product switched off is not announced.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const PAGE = '/admin/notifications'

export type AnnouncementState = { ok?: string; error?: string }

const createSchema = z.object({
  productSlug: z.string().trim().regex(/^[a-z0-9-]{1,120}$/, 'Pick a product.'),
  title: z.string().trim().min(1, 'Give the announcement a title.').max(TITLE_MAX, `Keep the title under ${TITLE_MAX} characters.`),
  body: z.string().trim().min(1, 'Write the message.').max(BODY_MAX, `Keep the message under ${BODY_MAX} characters.`),
})

function lexiconProblem(title: string, body: string): string | null {
  const scan = scanText(`${title}\n${body}`, { honourDirectives: false })
  if (scan.clean) return null
  const terms = scan.blocking.map((m) => `“${m.term}”`).join(', ')
  return `The compliance lexicon blocks ${terms}. Rephrase without a health claim.`
}

export async function createAnnouncement(_prev: AnnouncementState, formData: FormData): Promise<AnnouncementState> {
  const guard = await requireArea(PAGE)
  if (!guard.ok) return { error: guard.error }
  const parsed = createSchema.safeParse({
    productSlug: formData.get('productSlug') ?? '',
    title: formData.get('title') ?? '',
    body: formData.get('body') ?? '',
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the announcement.' }
  const { productSlug, title, body } = parsed.data
  const blocked = lexiconProblem(title, body)
  if (blocked) return { error: `Not saved — ${blocked}` }

  const card = await productCard(productSlug)
  if (!card?.isActive) return { error: 'That product is not on sale, so it cannot be announced.' }

  const row = await db.pushAnnouncement.create({
    data: { title, body, productSlug, url: card.path, imageUrl: card.imageUrl ?? null, createdBy: guard.identity.email },
    select: { id: true },
  })
  await recordAdminAction({
    entityType: 'PushAnnouncement',
    entityId: row.id,
    action: 'CREATE',
    actor: guard.identity,
    after: { title, body, productSlug },
  })
  revalidatePath(PAGE)
  return { ok: 'Saved. Send it to everyone whenever you are ready.' }
}

/** The message for a saved announcement, with its product read fresh. */
async function messageFor(id: string): Promise<{ message: PushMessage } | { error: string }> {
  const a = await db.pushAnnouncement.findUnique({ where: { id } })
  if (!a) return { error: 'That announcement no longer exists.' }
  const blocked = lexiconProblem(a.title, a.body)
  if (blocked) return { error: `Not sent — ${blocked}` }

  let url = a.url
  let image = a.imageUrl ?? undefined
  if (a.productSlug) {
    const card = await productCard(a.productSlug)
    if (!card?.isActive) return { error: 'Not sent — that product is no longer on sale. Delete this announcement or switch the product back on.' }
    url = card.path
    image = card.imageUrl ?? image
  }
  return {
    message: {
      title: a.title,
      body: a.body,
      url: safePushPath(url, absoluteUrl('/')),
      image,
      tag: `announcement-${a.id}`,
      announcementId: a.id,
    },
  }
}

const idOf = (formData: FormData) => String(formData.get('id') ?? '')

export async function sendAnnouncement(_prev: AnnouncementState, formData: FormData): Promise<AnnouncementState> {
  const guard = await requireArea(PAGE)
  if (!guard.ok) return { error: guard.error }
  const id = idOf(formData)
  const built = await messageFor(id)
  if ('error' in built) return { error: built.error }

  const result = await broadcastPush(built.message, guard.identity.email)
  await db.pushAnnouncement.update({
    where: { id },
    data: {
      timesSent: { increment: 1 },
      lastSentAt: new Date(),
      lastRecipients: result.recipients,
      lastDelivered: result.delivered,
    },
  })
  await recordAdminAction({
    entityType: 'PushAnnouncement',
    entityId: id,
    action: 'PUBLISH',
    actor: guard.identity,
    after: { broadcastId: result.id, recipients: result.recipients, delivered: result.delivered, failed: result.failed },
    reason: `Announcement pushed to everyone: ${result.delivered} delivered, ${result.failed} failed, ${result.removed} removed`,
  })
  revalidatePath(PAGE)

  if (result.recipients === 0) return { error: 'Nobody has turned on notifications yet, so there was no one to send to.' }
  const devices = (n: number) => `${n} ${n === 1 ? 'device' : 'devices'}`
  return {
    ok:
      `Sent to ${devices(result.delivered)}.` +
      (result.failed ? ` ${devices(result.failed)} could not be reached this time.` : '') +
      (result.removed ? ` ${devices(result.removed)} had switched notifications off and were removed.` : ''),
  }
}

/** To the devices of the browser the admin is signed in on, to see it before everyone does. */
export async function sendAnnouncementTest(_prev: AnnouncementState, formData: FormData): Promise<AnnouncementState> {
  const guard = await requireArea(PAGE)
  if (!guard.ok) return { error: guard.error }
  const built = await messageFor(idOf(formData))
  if ('error' in built) return { error: built.error }
  // A test tap is not a customer's tap: send it without the id, so it is not counted.
  const message: PushMessage = { ...built.message, announcementId: undefined }
  const visitor = (await cookies()).get(VISITOR_COOKIE)?.value
  const result = isVisitorId(visitor)
    ? await sendPushToVisitor(visitor, message, { ttlSeconds: 60 * 60, urgency: 'high' })
    : { recipients: 0, delivered: 0, failed: 0, removed: 0 }
  if (result.recipients === 0) {
    return {
      error:
        'This browser has not turned on notifications yet. Open the shop in this same browser (on your phone: the installed app), tap “Turn on” when asked, then try again.',
    }
  }
  return result.delivered > 0
    ? { ok: 'Test sent to this device.' }
    : { error: 'The test could not be delivered to this device. Turn notifications off and on again, then retry.' }
}

export async function deleteAnnouncement(_prev: AnnouncementState, formData: FormData): Promise<AnnouncementState> {
  const guard = await requireArea(PAGE)
  if (!guard.ok) return { error: guard.error }
  const id = idOf(formData)
  const { count } = await db.pushAnnouncement.deleteMany({ where: { id } })
  if (count > 0) {
    await recordAdminAction({ entityType: 'PushAnnouncement', entityId: id, action: 'DELETE', actor: guard.identity })
  }
  revalidatePath(PAGE)
  return { ok: 'Deleted.' }
}
