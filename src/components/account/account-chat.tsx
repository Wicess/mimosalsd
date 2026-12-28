'use client'

import { useEffect } from 'react'
import { ChatPanel } from '@/components/chat/chat-panel'
import { ProfileFrame, useProfileBack } from '@/components/account/profile-frame'
import { closeChat } from '@/lib/chat/chat-ui'
import { markHasThread } from '@/lib/chat/unread-store'

/**
 * The profile chat, full screen like a messaging app: the profile's bar on top, the
 * conversation below, and the typing field always in view above the keyboard.
 */
export function AccountChat({ justPlaced = false }: { justPlaced?: boolean }) {
  const back = useProfileBack()

  // One conversation on screen at a time: the floating chat is closed while this is open.
  useEffect(() => {
    closeChat()
    // This browser now has a conversation to watch for replies.
    markHasThread()
  }, [])

  return (
    <ProfileFrame current="chat">
      <ChatPanel open variant="page" onClose={back} justPlaced={justPlaced} />
    </ProfileFrame>
  )
}
