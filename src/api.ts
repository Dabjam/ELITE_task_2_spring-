import axios, { AxiosError } from 'axios'
import type { Book, CatalogState, ChatMessage, UserProfile } from './types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://158.160.203.172:8080'
export const SOCKET_IO_URL =
  import.meta.env.VITE_SOCKET_IO_URL ?? 'ws://158.160.203.172:8081'
export const WEBSOCKET_URL =
  import.meta.env.VITE_WEBSOCKET_URL ?? 'ws://158.160.203.172:8082'

const STORAGE_KEY = 'elite-task-2-catalog-state'

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 7000,
})

const seededBookCovers = {
  'seed-1': '/covers/master-and-margarita.png',
  'seed-2': '/covers/orwell-1984.png',
  'seed-3': '/covers/three-comrades.png',
} as const

const seededBooks: Book[] = [
  {
    id: 'seed-1',
    title: 'Мастер и Маргарита',
    author: 'Михаил Булгаков',
    genre: 'Роман',
    description: 'Классический роман о любви, свободе выбора и цене компромисса.',
    year: 1967,
    rating: 9.7,
    imageUrl: seededBookCovers['seed-1'],
    featured: true,
    isRead: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seed-2',
    title: '1984',
    author: 'Джордж Оруэлл',
    genre: 'Антиутопия',
    description: 'История о тотальном контроле, языке власти и сопротивлении системе.',
    year: 1949,
    rating: 9.2,
    imageUrl: seededBookCovers['seed-2'],
    featured: false,
    isRead: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seed-3',
    title: 'Три товарища',
    author: 'Эрих Мария Ремарк',
    genre: 'Классика',
    description: 'Теплая и грустная история о дружбе, любви и хрупкости счастья.',
    year: 1936,
    rating: 9.0,
    imageUrl: seededBookCovers['seed-3'],
    featured: true,
    isRead: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
]

const defaultState: CatalogState = {
  books: seededBooks,
  users: [],
  messages: [],
}

function applySeedCoverMigration(state: CatalogState): CatalogState {
  const books = state.books.map((book) => {
    if (book.id in seededBookCovers) {
      return {
        ...book,
        imageUrl: seededBookCovers[book.id as keyof typeof seededBookCovers],
      }
    }

    return book
  })

  return {
    ...state,
    books,
  }
}

function isBrowser() {
  return typeof window !== 'undefined'
}

function loadState(): CatalogState {
  if (!isBrowser()) {
    return defaultState
  }

  const savedState = window.localStorage.getItem(STORAGE_KEY)

  if (!savedState) {
    const nextState = applySeedCoverMigration(defaultState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
    return nextState
  }

  try {
    const parsedState = JSON.parse(savedState) as CatalogState
    const migratedState = applySeedCoverMigration(parsedState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migratedState))
    return migratedState
  } catch {
    const nextState = applySeedCoverMigration(defaultState)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
    return nextState
  }
}

function saveState(state: CatalogState) {
  if (!isBrowser()) {
    return
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function toErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    return error.message
      ? `Онлайн-синхронизация сейчас недоступна. ${error.message}`
      : 'Онлайн-синхронизация сейчас недоступна.'
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'Не удалось выполнить запрос.'
}

function extractImageUrl(responseData: unknown) {
  if (typeof responseData === 'string') {
    return responseData
  }

  if (responseData && typeof responseData === 'object') {
    const data = responseData as Record<string, unknown>

    if (typeof data.url === 'string') {
      return data.url
    }

    if (data.data && typeof data.data === 'object') {
      const nestedData = data.data as Record<string, unknown>
      if (typeof nestedData.url === 'string') {
        return nestedData.url
      }
    }
  }

  return ''
}

async function safeRequest<T>(request: () => Promise<T>, fallback: () => T): Promise<T> {
  try {
    return await request()
  } catch {
    return fallback()
  }
}

export async function fetchBooks() {
  return safeRequest(
    async () => {
      const response = await http.get<Book[]>('/books')
      return {
        books: response.data,
        fallback: false,
        message: 'Полка обновлена.',
      }
    },
    () => ({
      books: loadState().books,
      fallback: true,
      message: 'Показаны сохраненные книги.',
    }),
  )
}

export async function uploadBookImage(file: File) {
  const formData = new FormData()
  formData.append('file', file)

  return safeRequest(
    async () => {
      const response = await http.post('/image/url', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })

      const imageUrl = extractImageUrl(response.data)

      if (!imageUrl) {
        throw new AxiosError('Пустой ответ при загрузке изображения')
      }

      return { imageUrl, fallback: false }
    },
    () => ({
      imageUrl: URL.createObjectURL(file),
      fallback: true,
    }),
  )
}

export async function createBook(
  payload: Omit<Book, 'id' | 'createdAt' | 'updatedAt'>,
) {
  const nextBook: Book = {
    ...payload,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  return safeRequest(
    async () => {
      const response = await http.post<Book>('/books', nextBook)
      return {
        book: response.data,
        fallback: false,
        method: 'POST' as const,
      }
    },
    () => {
      const state = loadState()
      const nextState = { ...state, books: [nextBook, ...state.books] }
      saveState(nextState)

      return {
        book: nextBook,
        fallback: true,
        method: 'POST' as const,
      }
    },
  )
}

export async function replaceBook(book: Book) {
  const nextBook = { ...book, updatedAt: new Date().toISOString() }

  return safeRequest(
    async () => {
      const response = await http.put<Book>(`/books/${book.id}`, nextBook)
      return {
        book: response.data,
        fallback: false,
        method: 'PUT' as const,
      }
    },
    () => {
      const state = loadState()
      const nextBooks = state.books.map((currentBook) =>
        currentBook.id === book.id ? nextBook : currentBook,
      )
      saveState({ ...state, books: nextBooks })

      return {
        book: nextBook,
        fallback: true,
        method: 'PUT' as const,
      }
    },
  )
}

export async function patchBook(bookId: string, patch: Partial<Book>) {
  return safeRequest(
    async () => {
      const response = await http.patch<Book>(`/books/${bookId}`, patch)
      return {
        book: response.data,
        fallback: false,
        method: 'PATCH' as const,
      }
    },
    () => {
      const state = loadState()
      const nextBooks = state.books.map((currentBook) =>
        currentBook.id === bookId
          ? { ...currentBook, ...patch, updatedAt: new Date().toISOString() }
          : currentBook,
      )
      const nextBook = nextBooks.find((book) => book.id === bookId)

      if (!nextBook) {
        throw new Error('Книга для PATCH не найдена.')
      }

      saveState({ ...state, books: nextBooks })

      return {
        book: nextBook,
        fallback: true,
        method: 'PATCH' as const,
      }
    },
  )
}

export async function removeBook(bookId: string) {
  return safeRequest(
    async () => {
      await http.delete(`/books/${bookId}`)
      return {
        deletedId: bookId,
        fallback: false,
        method: 'DELETE' as const,
      }
    },
    () => {
      const state = loadState()
      const nextBooks = state.books.filter((book) => book.id !== bookId)
      saveState({ ...state, books: nextBooks })

      return {
        deletedId: bookId,
        fallback: true,
        method: 'DELETE' as const,
      }
    },
  )
}

export async function createUser(nickname: string) {
  const profile: UserProfile = {
    id: crypto.randomUUID(),
    nickname,
    createdAt: new Date().toISOString(),
  }

  return safeRequest(
    async () => {
      const response = await http.post<UserProfile>('/users', profile)
      return {
        profile: response.data,
        fallback: false,
      }
    },
    () => {
      const state = loadState()
      const existingUser = state.users.find(
        (user) => user.nickname.toLowerCase() === nickname.toLowerCase(),
      )

      if (existingUser) {
        return {
          profile: existingUser,
          fallback: true,
        }
      }

      const nextState = { ...state, users: [...state.users, profile] }
      saveState(nextState)

      return {
        profile,
        fallback: true,
      }
    },
  )
}

export function getLocalMessages() {
  return loadState().messages
}

export function persistLocalMessage(message: ChatMessage) {
  const state = loadState()
  const nextMessages = [...state.messages, message].slice(-100)
  saveState({ ...state, messages: nextMessages })
  return nextMessages
}

export function persistLocalMessages(messages: ChatMessage[]) {
  const state = loadState()
  saveState({ ...state, messages: messages.slice(-100) })
}

export function getRequestErrorMessage(error: unknown) {
  return toErrorMessage(error)
}
