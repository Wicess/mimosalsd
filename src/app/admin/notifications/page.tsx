import { db } from '@/lib/db/client'
import { AdminPage, Cell, DataTable, EmptyState, Row, StatCard } from '@/components/admin/shell'
import { PushComposer } from '@/components/admin/push-composer'
import { PushAnnouncements, type AnnouncementRow } from '@/components/admin/push-announcements'
import { listMergedProductsForAdmin } from '@/lib/catalog/merged'
import { productCard } from '@/lib/catalog/product-card'

export const metadata = { title: 'Push notifications' }

/**
 * Push notifications: who can receive them, send one to everyone, and what was sent.
 *
 * NO AUTO-REFRESH, deliberately — see the note in /admin/errors. Neon only suspends
 * after ~5 minutes with zero queries, and this is a page an operator leaves open.
 */

function when(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

async function Notifications() {
  const [total, ios, android, installed, history] = await Promise.all([
    db.pushSubscription.count(),
    db.pushSubscription.count({ where: { platform: 'ios' } }),
    db.pushSubscription.count({ where: { platform: 'android' } }),
    db.pushSubscription.count({ where: { installed: true } }),
    db.pushBroadcast.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
  ])
  const [saved, catalog] = await Promise.all([
    db.pushAnnouncement.findMany({ orderBy: { createdAt: 'desc' } }),
    listMergedProductsForAdmin(),
  ])
  const announcements: AnnouncementRow[] = await Promise.all(
    saved.map(async (a) => {
      const card = a.productSlug ? await productCard(a.productSlug) : undefined
      return {
        id: a.id,
        title: a.title,
        body: a.body,
        productName: card?.name ?? a.productSlug,
        productPath: card?.path ?? null,
        imageUrl: card?.imageUrl ?? a.imageUrl,
        sendable: a.productSlug ? Boolean(card?.isActive) : true,
        timesSent: a.timesSent,
        lastSentLabel: a.lastSentAt ? when(a.lastSentAt) : null,
        lastRecipients: a.lastRecipients,
        lastDelivered: a.lastDelivered,
        clickCount: a.clickCount,
      }
    }),
  )
  const products = catalog
    .filter((p) => p.isActive)
    .map((p) => ({ slug: p.slug, name: p.name, shortDescription: p.shortDescription }))

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Devices with notifications on" value={total} tone={total > 0 ? 'success' : undefined} />
        <StatCard label="iPhone & iPad" value={ios} />
        <StatCard label="Android" value={android} />
        <StatCard label="From the installed app" value={installed} />
      </div>

      <section className="mt-6">
        <h2 className="font-display text-xl text-foreground">Product announcements</h2>
        <p className="mt-1 mb-3 text-sm text-foreground-muted">
          Saved notifications about a product, with its photo. Send one to everyone whenever you like, as often as you like.
        </p>
        <PushAnnouncements announcements={announcements} products={products} subscribers={total} />
      </section>

      <section className="mt-8">
        <h2 className="mb-3 font-display text-xl text-foreground">Write a one-off notification</h2>
        <PushComposer subscribers={total} />
      </section>

      <section className="mt-8">
        <h2 className="font-display text-xl text-foreground">Sent</h2>
        {history.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="Nothing sent yet" hint="Notifications you send to everyone are listed here, with how many arrived." />
          </div>
        ) : (
          <div className="mt-3">
            <DataTable headers={['Notification', 'Opens', 'Delivered', 'Sent']}>
              {history.map((b) => (
                <Row key={b.id}>
                  <Cell className="text-foreground">
                    <span className="block font-medium break-words">{b.title}</span>
                    <span className="block text-sm break-words text-foreground-muted">{b.body}</span>
                  </Cell>
                  <Cell className="text-xs break-all text-foreground-muted">{b.url}</Cell>
                  <Cell className="tabular text-sm">
                    <span className="text-success-fg">{b.delivered}</span>
                    <span className="text-foreground-subtle"> / {b.recipients}</span>
                    {b.failed || b.removed ? (
                      <span className="block text-xs text-foreground-subtle">
                        {b.failed ? `${b.failed} failed` : ''}
                        {b.failed && b.removed ? ' · ' : ''}
                        {b.removed ? `${b.removed} removed` : ''}
                      </span>
                    ) : null}
                  </Cell>
                  <Cell className="tabular text-xs text-foreground-muted">
                    {when(b.createdAt)}
                    <span className="block break-all text-foreground-subtle">{b.sentBy}</span>
                  </Cell>
                </Row>
              ))}
            </DataTable>
          </div>
        )}
      </section>
    </>
  )
}

export default function NotificationsPage() {
  return (
    <AdminPage
      title="Push notifications"
      description="Messages that arrive on the lock screen of everyone who turned notifications on, even with the site closed. Replies you send in Messages and payment details reach the customer this way too."
    >
      <Notifications />
    </AdminPage>
  )
}
