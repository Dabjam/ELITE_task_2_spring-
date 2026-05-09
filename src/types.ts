export type SortMode = 'title-asc' | 'title-desc' | 'year-desc' | 'rating-desc'

export interface Book {
  id: string
  title: string
  author: string
  genre: string
  description: string
  year: number
  rating: number
  imageUrl: string
  featured: boolean
  isRead: boolean
  createdAt: string
  updatedAt: string
}

export interface BookFormValues {
  title: string
  author: string
  genre: string
  description: string
  year: number
  rating: number
  featured: boolean
  isRead: boolean
  image: FileList | null
}

export interface UserProfile {
  id: string
  nickname: string
  createdAt: string
}

export interface ChatMessage {
  id: string
  userId: string
  nickname: string
  text: string
  createdAt: string
}

export interface CatalogState {
  books: Book[]
  users: UserProfile[]
  messages: ChatMessage[]
}
