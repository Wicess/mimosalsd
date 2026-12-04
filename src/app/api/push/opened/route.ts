import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db/client'

/**
 * A tap on a saved announcement's notification, reported by the service worker
 * (public/sw.js). Counts only: nothing about the person is stored. Same-site only,
 * and an unknown id is ignored without saying so.
 */
const schema = z.object({ id: z.string().regex(/^[a-z0-9]{8,40}$/) })

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get('origin')
  const sameSite = origin
    ? (() => {
        try {
          return new URL(origin).host === new URL(request.url).host
        } catch {
          return false
        }
      })()
    : request.headers.get('sec-fetch-site') !== 'cross-site'
  if (!sameSite) return new NextResponse(null, { status: 403 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return new NextResponse(null, { status: 204 })
  await db.pushAnnouncement
    .updateMany({ where: { id: parsed.data.id }, data: { clickCount: { increment: 1 } } })
    .catch(() => null)
  return new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } })
}
