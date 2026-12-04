'use client'

import Image from 'next/image'
import { useActionState, useState } from 'react'
import {
  createAnnouncement,
  deleteAnnouncement,
  sendAnnouncement,
  sendAnnouncementTest,
  type AnnouncementState,
} from '@/app/actions/admin-push-announcements'
import { Button } from '@/components/ui/button'
import { BODY_MAX, TITLE_MAX } from '@/lib/push/payload'

const FIELD =
  'block min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-[16px] text-foreground placeholder:text-foreground-subtle md:text-sm'

export interface AnnouncementRow {
  readonly id: string
  readonly title: string
  readonly body: string
  readonly productName: string | null
  readonly productPath: string | null
  readonly imageUrl: string | null
  /** False when its product has been switched off or removed: it cannot be sent. */
  readonly sendable: boolean
  readonly timesSent: number
  readonly lastSentLabel: string | null
  readonly lastRecipients: number
  readonly lastDelivered: number
  readonly clickCount: number
}

export interface ProductOption {
  readonly slug: string
  readonly name: string
  readonly shortDescription: string
}

function Feedback({ state }: { state: AnnouncementState }) {
  if (state.error) return <p role="alert" className="text-sm text-danger-fg">{state.error}</p>
  if (state.ok) return <p role="status" className="text-sm text-success-fg">{state.ok}</p>
  return null
}

/** One saved announcement: send to everyone (two taps), test on this device, or delete. */
function AnnouncementCard({ a, subscribers }: { a: AnnouncementRow; subscribers: number }) {
  const [confirming, setConfirming] = useState(false)
  const [sent, sendAction, sending] = useActionState<AnnouncementState, FormData>(async (prev, data) => {
    const result = await sendAnnouncement(prev, data)
    setConfirming(false)
    return result
  }, {})
  const [tested, testAction, testing] = useActionState<AnnouncementState, FormData>(sendAnnouncementTest, {})
  const [, deleteAction, deleting] = useActionState<AnnouncementState, FormData>(deleteAnnouncement, {})
  const devices = `${subscribers} ${subscribers === 1 ? 'device' : 'devices'}`

  return (
    <li className="rounded-lg border border-border bg-surface p-3.5 md:p-4">
      <div className="flex gap-3">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-md bg-surface-sunken md:size-24">
          {a.imageUrl ? (
            <Image src={a.imageUrl} alt={a.productName ?? a.title} fill sizes="96px" className="object-cover" unoptimized />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words text-foreground">{a.title}</p>
          <p className="mt-0.5 line-clamp-3 text-sm break-words text-foreground-muted">{a.body}</p>
          {a.productName ? (
            <p className="mt-1 truncate text-xs text-foreground-subtle">
              Opens{' '}
              {a.productPath ? (
                <a href={a.productPath} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  {a.productName}
                </a>
              ) : (
                a.productName
              )}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground-muted">
        {a.timesSent === 0 ? (
          <span>Not sent yet</span>
        ) : (
          <>
            <span>
              Sent {a.timesSent} {a.timesSent === 1 ? 'time' : 'times'}
              {a.lastSentLabel ? ` · last ${a.lastSentLabel}` : ''}
            </span>
            <span className="tabular">
              Last send: <span className="text-success-fg">{a.lastDelivered}</span> / {a.lastRecipients} delivered
            </span>
            <span className="tabular">
              {a.clickCount} {a.clickCount === 1 ? 'tap' : 'taps'}
            </span>
          </>
        )}
      </div>

      {!a.sendable ? (
        <p className="mt-2 text-sm text-warning-fg">Its product is no longer on sale, so this cannot be sent.</p>
      ) : null}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <form action={sendAction} className="contents">
          <input type="hidden" name="id" value={a.id} />
          {confirming ? (
            <>
              <Button type="submit" variant="primary" size="sm" loading={sending}>
                Yes, send to {devices}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={sending}>
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setConfirming(true)}
              disabled={!a.sendable || subscribers === 0}
            >
              {a.timesSent > 0 ? 'Send again to everyone' : 'Send to everyone'}
            </Button>
          )}
        </form>
        <form action={testAction} className="contents">
          <input type="hidden" name="id" value={a.id} />
          <Button type="submit" variant="secondary" size="sm" loading={testing} disabled={!a.sendable}>
            Test on this device
          </Button>
        </form>
        <form
          action={deleteAction}
          onSubmit={(e) => {
            if (!window.confirm(`Delete “${a.title}”? Its send history stays in the Sent list.`)) e.preventDefault()
          }}
          className="contents"
        >
          <input type="hidden" name="id" value={a.id} />
          <Button type="submit" variant="ghost" size="sm" loading={deleting} className="text-danger-fg">
            Delete
          </Button>
        </form>
      </div>
      <div className="mt-2 space-y-1">
        <Feedback state={sent} />
        <Feedback state={tested} />
      </div>
    </li>
  )
}

/** Save a new announcement about a product. Picking the product fills in a starting title and message. */
function NewAnnouncement({ products }: { products: readonly ProductOption[] }) {
  const [slug, setSlug] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [state, action, saving] = useActionState<AnnouncementState, FormData>(async (prev, data) => {
    const result = await createAnnouncement(prev, data)
    if (result.ok) {
      setSlug('')
      setTitle('')
      setBody('')
    }
    return result
  }, {})

  function pick(next: string) {
    setSlug(next)
    const p = products.find((x) => x.slug === next)
    if (!p) return
    if (!title) setTitle(`${p.name} is in stock`.slice(0, TITLE_MAX))
    if (!body) setBody(p.shortDescription.slice(0, BODY_MAX))
  }

  return (
    <details className="rounded-lg border border-border bg-surface p-3.5 md:p-4">
      <summary className="cursor-pointer text-sm font-medium text-foreground">New announcement for a product</summary>
      <form action={action} className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="font-medium text-foreground">Product</span>
          <select name="productSlug" value={slug} onChange={(e) => pick(e.target.value)} required className={`mt-1 ${FIELD}`}>
            <option value="">Choose a product…</option>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-foreground-subtle">Its photo shows in the notification, and tapping opens its page.</span>
        </label>
        <label className="block text-sm">
          <span className="flex justify-between font-medium text-foreground">
            Title <span className="tabular text-xs font-normal text-foreground-subtle">{title.length}/{TITLE_MAX}</span>
          </span>
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} required className={`mt-1 ${FIELD}`} />
        </label>
        <label className="block text-sm">
          <span className="flex justify-between font-medium text-foreground">
            Message <span className="tabular text-xs font-normal text-foreground-subtle">{body.length}/{BODY_MAX}</span>
          </span>
          <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} required rows={3} className={`mt-1 py-2.5 ${FIELD}`} />
        </label>
        <Feedback state={state} />
        <Button type="submit" variant="primary" size="sm" loading={saving} disabled={!slug || !title || !body}>
          Save announcement
        </Button>
      </form>
    </details>
  )
}

export function PushAnnouncements({
  announcements,
  products,
  subscribers,
}: {
  announcements: readonly AnnouncementRow[]
  products: readonly ProductOption[]
  subscribers: number
}) {
  return (
    <div className="space-y-3">
      {announcements.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-foreground-muted">
          No saved announcements yet. Save one for a product and send it whenever you like.
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {announcements.map((a) => (
            <AnnouncementCard key={a.id} a={a} subscribers={subscribers} />
          ))}
        </ul>
      )}
      <NewAnnouncement products={products} />
    </div>
  )
}
