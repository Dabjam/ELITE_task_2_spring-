import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createBook,
  fetchBooks,
  getRequestErrorMessage,
  patchBook,
  removeBook,
  replaceBook,
  uploadBookImage,
} from '../api'
import { useDebouncedValue } from './useDebouncedValue'
import type { Book, BookFormValues, SortMode } from '../types'

interface BookFilters {
  search: string
  author: string
  genre: string
  sortMode: SortMode
}

const defaultFilters: BookFilters = {
  search: '',
  author: 'all',
  genre: 'all',
  sortMode: 'title-asc',
}

export function useBookCatalog() {
  const [books, setBooks] = useState<Book[]>([])
  const [filters, setFilters] = useState<BookFilters>(defaultFilters)
  const [statusMessage, setStatusMessage] = useState('Загружаю каталог...')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const debouncedSearch = useDebouncedValue(filters.search, 300)

  const loadBooks = useCallback(async () => {
    setIsLoading(true)

    try {
      const result = await fetchBooks()
      setBooks(result.books)
      setStatusMessage(result.message)
    } catch (error) {
      setStatusMessage(getRequestErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadBooks()
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [loadBooks])

  const authors = useMemo(
    () =>
      Array.from(new Set(books.map((book) => book.author).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'ru'),
      ),
    [books],
  )

  const genres = useMemo(
    () =>
      Array.from(new Set(books.map((book) => book.genre).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'ru'),
      ),
    [books],
  )

  const visibleBooks = useMemo(() => {
    const normalizedSearch = debouncedSearch.trim().toLowerCase()

    return [...books]
      .filter((book) => {
        const matchesSearch =
          !normalizedSearch ||
          [book.title, book.author, book.genre, book.description].some((field) =>
            field.toLowerCase().includes(normalizedSearch),
          )
        const matchesAuthor = filters.author === 'all' || book.author === filters.author
        const matchesGenre = filters.genre === 'all' || book.genre === filters.genre

        return matchesSearch && matchesAuthor && matchesGenre
      })
      .sort((firstBook, secondBook) => {
        switch (filters.sortMode) {
          case 'title-desc':
            return secondBook.title.localeCompare(firstBook.title, 'ru')
          case 'year-desc':
            return secondBook.year - firstBook.year
          case 'rating-desc':
            return secondBook.rating - firstBook.rating
          case 'title-asc':
          default:
            return firstBook.title.localeCompare(secondBook.title, 'ru')
        }
      })
  }, [books, debouncedSearch, filters.author, filters.genre, filters.sortMode])

  async function resolveImageUrl(values: BookFormValues, currentImageUrl = '') {
    const imageFile = values.image?.item(0)

    if (!imageFile) {
      return currentImageUrl
    }

    const uploadResult = await uploadBookImage(imageFile)

    if (uploadResult.fallback) {
      setStatusMessage('Обложка сохранена на этом устройстве.')
    } else {
      setStatusMessage('Обложка успешно загружена.')
    }

    return uploadResult.imageUrl
  }

  const submitBook = useCallback(
    async (values: BookFormValues) => {
      setIsSaving(true)

      try {
        if (editingBook) {
          const imageUrl = await resolveImageUrl(values, editingBook.imageUrl)
          const result = await replaceBook({
            id: editingBook.id,
            title: values.title,
            author: values.author,
            genre: values.genre,
            description: values.description,
            year: Number(values.year),
            rating: Number(values.rating),
            imageUrl,
            featured: values.featured,
            isRead: values.isRead,
            createdAt: editingBook.createdAt,
            updatedAt: editingBook.updatedAt,
          })

          setBooks((currentBooks) =>
            currentBooks.map((book) => (book.id === result.book.id ? result.book : book)),
          )
          setStatusMessage(
            result.fallback ? 'Изменения сохранены на этом устройстве.' : 'Книга обновлена.',
          )
          setEditingBook(null)
          return
        }

        const imageUrl = await resolveImageUrl(values)
        const result = await createBook({
          title: values.title,
          author: values.author,
          genre: values.genre,
          description: values.description,
          year: Number(values.year),
          rating: Number(values.rating),
          featured: values.featured,
          isRead: values.isRead,
          imageUrl,
        })

        setBooks((currentBooks) => [result.book, ...currentBooks])
        setStatusMessage(
          result.fallback ? 'Книга добавлена на этом устройстве.' : 'Новая книга добавлена.',
        )
      } catch (error) {
        setStatusMessage(getRequestErrorMessage(error))
      } finally {
        setIsSaving(false)
      }
    },
    [editingBook],
  )

  const toggleRead = useCallback(async (book: Book) => {
    try {
      const result = await patchBook(book.id, {
        isRead: !book.isRead,
      })
      setBooks((currentBooks) =>
        currentBooks.map((currentBook) =>
          currentBook.id === result.book.id ? result.book : currentBook,
        ),
      )
      setStatusMessage(
        result.fallback
          ? 'Статус чтения изменен на этом устройстве.'
          : 'Статус чтения обновлен.',
      )
    } catch (error) {
      setStatusMessage(getRequestErrorMessage(error))
    }
  }, [])

  const deleteBook = useCallback(async (bookId: string) => {
    try {
      const result = await removeBook(bookId)
      setBooks((currentBooks) => currentBooks.filter((book) => book.id !== result.deletedId))
      setStatusMessage(
        result.fallback ? 'Книга удалена с этого устройства.' : 'Книга удалена.',
      )
    } catch (error) {
      setStatusMessage(getRequestErrorMessage(error))
    }
  }, [])

  return {
    authors,
    books,
    deleteBook,
    editingBook,
    filters,
    genres,
    isLoading,
    isSaving,
    loadBooks,
    setEditingBook,
    setFilters,
    statusMessage,
    submitBook,
    toggleRead,
    visibleBooks,
  }
}
