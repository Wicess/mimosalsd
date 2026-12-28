import type { Metadata } from 'next'
import { AccountChat } from '@/components/account/account-chat'

export const metadata: Metadata = {
  title: 'Chat',
  robots: { index: false, follow: false },
}

/**
 * The profile's default page: the chat, full screen, with the other profile pages at the top.
 * `?placed=1` is where checkout sends a customer: straight to the invoice for the order they just placed.
 */
export default async function AccountChatPage({ searchParams }: { searchParams: Promise<{ placed?: string }> }) {
  const { placed } = await searchParams
  return <AccountChat justPlaced={placed === '1'} />
}
