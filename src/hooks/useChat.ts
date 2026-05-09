import { useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import {
  SOCKET_IO_URL,
  WEBSOCKET_URL,
  getLocalMessages,
  persistLocalMessage,
  persistLocalMessages,
} from '../api'
import type { ChatMessage, UserProfile } from '../types'

function normalizeIncomingMessage(payload: unknown): ChatMessage | null {
  if (!payload || typeof payload !== 'object') {
    return null
  }

  const data = payload as Record<string, unknown>
  const text = typeof data.text === 'string' ? data.text : ''
  const nickname =
    typeof data.nickname === 'string'
      ? data.nickname
      : typeof data.userName === 'string'
        ? data.userName
        : 'Гость'
  const userId =
    typeof data.userId === 'string'
      ? data.userId
      : typeof data.authorId === 'string'
        ? data.authorId
        : 'unknown'
  const createdAt =
    typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()
  const id =
    typeof data.id === 'string'
      ? data.id
      : `${userId}-${createdAt}-${Math.random().toString(36).slice(2, 8)}`

  if (!text.trim()) {
    return null
  }

  return {
    id,
    text,
    nickname,
    userId,
    createdAt,
  }
}

function dedupeMessages(messages: ChatMessage[]) {
  const seenIds = new Set<string>()

  return messages.filter((message) => {
    if (seenIds.has(message.id)) {
      return false
    }

    seenIds.add(message.id)
    return true
  })
}

export function useChat(profile: UserProfile | null) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => getLocalMessages())
  const [socketStatus, setSocketStatus] = useState<'idle' | 'connecting' | 'online' | 'offline'>(
    'idle',
  )
  const [websocketStatus, setWebsocketStatus] = useState<
    'idle' | 'connecting' | 'online' | 'offline'
  >('idle')
  const socketRef = useRef<Socket | null>(null)
  const websocketRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    persistLocalMessages(messages)
  }, [messages])

  useEffect(() => {
    if (!profile) {
      const resetStatusTimer = window.setTimeout(() => {
        setSocketStatus('idle')
        setWebsocketStatus('idle')
      }, 0)

      socketRef.current?.disconnect()
      socketRef.current = null
      websocketRef.current?.close()
      websocketRef.current = null
      return () => {
        window.clearTimeout(resetStatusTimer)
      }
    }

    const statusTimer = window.setTimeout(() => {
      setSocketStatus('connecting')
    }, 0)
    const socket = io(SOCKET_IO_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      query: {
        nickname: profile.nickname,
        userId: profile.id,
      },
    })

    socketRef.current = socket

    const handleMessage = (payload: unknown) => {
      const nextMessage = normalizeIncomingMessage(payload)

      if (!nextMessage) {
        return
      }

      setMessages((currentMessages) => dedupeMessages([...currentMessages, nextMessage]))
    }

    const handleHistory = (payload: unknown) => {
      if (!Array.isArray(payload)) {
        return
      }

      const nextMessages = payload
        .map((message) => normalizeIncomingMessage(message))
        .filter((message): message is ChatMessage => message !== null)

      if (!nextMessages.length) {
        return
      }

      setMessages((currentMessages) =>
        dedupeMessages([...currentMessages, ...nextMessages]).slice(-100),
      )
    }

    socket.on('connect', () => {
      setSocketStatus('online')
      socket.emit('register', profile)
      socket.emit('join', profile)
      socket.emit('chat:join', profile)
    })
    socket.on('connect_error', () => setSocketStatus('offline'))
    socket.on('disconnect', () => setSocketStatus('offline'))
    socket.on('message', handleMessage)
    socket.on('chat:message', handleMessage)
    socket.on('messages', handleHistory)
    socket.on('chat:history', handleHistory)

    return () => {
      window.clearTimeout(statusTimer)
      socket.disconnect()
    }
  }, [profile])

  useEffect(() => {
    if (!profile) {
      return
    }

    const websocketStatusTimer = window.setTimeout(() => {
      setWebsocketStatus('connecting')
    }, 0)

    try {
      const websocket = new WebSocket(WEBSOCKET_URL)
      websocketRef.current = websocket

      websocket.onopen = () => setWebsocketStatus('online')
      websocket.onerror = () => setWebsocketStatus('offline')
      websocket.onclose = () => setWebsocketStatus('offline')
    } catch {
      window.setTimeout(() => {
        setWebsocketStatus('offline')
      }, 0)
    }

    return () => {
      window.clearTimeout(websocketStatusTimer)
      websocketRef.current?.close()
      websocketRef.current = null
    }
  }, [profile])

  const canSendMessages = useMemo(() => Boolean(profile), [profile])

  function sendMessage(text: string) {
    if (!profile || !text.trim()) {
      return
    }

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      userId: profile.id,
      nickname: profile.nickname,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    }

    persistLocalMessage(message)
    setMessages((currentMessages) => dedupeMessages([...currentMessages, message]).slice(-100))

    if (socketRef.current?.connected) {
      socketRef.current.emit('chat:message', message)
    }
  }

  return {
    canSendMessages,
    messages,
    sendMessage,
    socketStatus,
    websocketStatus,
  }
}
