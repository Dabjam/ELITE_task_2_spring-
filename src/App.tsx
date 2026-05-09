import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { createUser } from './api'
import './App.css'
import { useBookCatalog } from './hooks/useBookCatalog'
import { useChat } from './hooks/useChat'
import { useLocalStorage } from './hooks/useLocalStorage'
import type { Book, BookFormValues, SortMode, UserProfile } from './types'
const sortOptions: Array<{ value: SortMode; label: string }> = [
  { value: 'title-asc', label: 'По названию: А-Я' },
  { value: 'title-desc', label: 'По названию: Я-А' },
  { value: 'year-desc', label: 'Сначала новые' },
  { value: 'rating-desc', label: 'По рейтингу' },
]

const emptyBookForm: BookFormValues = {
  title: '',
  author: '',
  genre: '',
  description: '',
  year: new Date().getFullYear(),
  rating: 8,
  featured: false,
  isRead: false,
  image: null,
}

interface NicknameFormValues {
  nickname: string
}

interface MessageFormValues {
  text: string
}

function App() {
  const [profile, setProfile] = useLocalStorage<UserProfile | null>('elite-task-2-profile', null)
  const {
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
  } = useBookCatalog()
  const { canSendMessages, messages, sendMessage, socketStatus, websocketStatus } = useChat(profile)

  const nicknameForm = useForm<NicknameFormValues>({
    defaultValues: {
      nickname: profile?.nickname ?? '',
    },
  })
  const bookForm = useForm<BookFormValues>({
    defaultValues: emptyBookForm,
  })
  const messageForm = useForm<MessageFormValues>({
    defaultValues: {
      text: '',
    },
  })

  useEffect(() => {
    nicknameForm.reset({ nickname: profile?.nickname ?? '' })
  }, [nicknameForm, profile])

  useEffect(() => {
    if (!editingBook) {
      bookForm.reset(emptyBookForm)
      return
    }

    bookForm.reset({
      title: editingBook.title,
      author: editingBook.author,
      genre: editingBook.genre,
      description: editingBook.description,
      year: editingBook.year,
      rating: editingBook.rating,
      featured: editingBook.featured,
      isRead: editingBook.isRead,
      image: null,
    })
  }, [bookForm, editingBook])

  const handleProfileSubmit = nicknameForm.handleSubmit(async (values) => {
    const nickname = values.nickname.trim()

    if (!nickname) {
      return
    }

    const result = await createUser(nickname)
    setProfile(result.profile)
  })

  const handleBookSubmit = bookForm.handleSubmit(async (values) => {
    await submitBook(values)
    bookForm.reset(emptyBookForm)
  })

  const handleMessageSubmit = messageForm.handleSubmit((values) => {
    sendMessage(values.text)
    messageForm.reset({ text: '' })
  })

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <div>
          <span className="eyebrow">My Library</span>
          <h1>Уютная библиотека для любимых книг</h1>
          <p className="hero-text">
            Собирайте личную книжную полку, добавляйте новые издания, отмечайте прочитанное и
            обсуждайте книги в общем чате.
          </p>
        </div>

        <div className="status-grid">
          <StatusCard label="Книги" value={`${books.length} на полке`} />
          <StatusCard label="Авторы" value={`${authors.length} в каталоге`} />
          <StatusCard label="Жанры" value={`${genres.length} категорий`} />
          <StatusCard label="Чат" value={`${messages.length} сообщений`} />
        </div>
      </section>

      <section className="layout-grid">
        <aside className="sidebar">
          <div className="panel">
            <div className="panel-heading">
              <h2>Профиль</h2>
              {profile ? <span className="chip chip-success">активен</span> : null}
            </div>

            <form className="stack" onSubmit={handleProfileSubmit}>
              <label className="field">
                <span>Никнейм</span>
                <input
                  type="text"
                  placeholder="Например, BookNinja"
                  {...nicknameForm.register('nickname', {
                    required: 'Введите никнейм',
                    minLength: {
                      value: 2,
                      message: 'Минимум 2 символа',
                    },
                  })}
                />
              </label>

              {nicknameForm.formState.errors.nickname ? (
                <p className="error-text">{nicknameForm.formState.errors.nickname.message}</p>
              ) : null}

              <button className="primary-button" type="submit">
                {profile ? 'Обновить профиль' : 'Создать пользователя'}
              </button>
            </form>

            {profile ? (
              <div className="info-card">
                <p>
                  <strong>{profile.nickname}</strong>
                </p>
                <p>Сообщения в чате будут отправляться от этого имени.</p>
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => setProfile(null)}
                >
                  Выйти
                </button>
              </div>
            ) : (
              <p className="muted-text">
                Выберите никнейм, чтобы сохранить свой профиль и писать в общем обсуждении.
              </p>
            )}
          </div>

          <div className="panel">
            <div className="panel-heading">
              <h2>{editingBook ? 'Редактирование книги' : 'Новая книга'}</h2>
              <span className="chip">Подборка</span>
            </div>

            <form className="stack" onSubmit={handleBookSubmit}>
              <label className="field">
                <span>Название</span>
                <input
                  type="text"
                  placeholder="Введите название"
                  {...bookForm.register('title', { required: 'Укажите название книги' })}
                />
              </label>
              <FormError text={bookForm.formState.errors.title?.message} />

              <div className="two-columns">
                <label className="field">
                  <span>Автор</span>
                  <input
                    type="text"
                    placeholder="Автор"
                    {...bookForm.register('author', { required: 'Укажите автора' })}
                  />
                </label>
                <label className="field">
                  <span>Жанр</span>
                  <input
                    type="text"
                    placeholder="Жанр"
                    {...bookForm.register('genre', { required: 'Укажите жанр' })}
                  />
                </label>
              </div>
              <FormError
                text={
                  bookForm.formState.errors.author?.message ??
                  bookForm.formState.errors.genre?.message
                }
              />

              <div className="two-columns">
                <label className="field">
                  <span>Год</span>
                  <input
                    type="number"
                    {...bookForm.register('year', {
                      required: 'Укажите год',
                      min: { value: 0, message: 'Год не может быть меньше 0' },
                      valueAsNumber: true,
                    })}
                  />
                </label>
                <label className="field">
                  <span>Рейтинг</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    {...bookForm.register('rating', {
                      required: 'Укажите рейтинг',
                      min: { value: 0, message: 'Минимум 0' },
                      max: { value: 10, message: 'Максимум 10' },
                      valueAsNumber: true,
                    })}
                  />
                </label>
              </div>
              <FormError
                text={
                  bookForm.formState.errors.year?.message ??
                  bookForm.formState.errors.rating?.message
                }
              />

              <label className="field">
                <span>Описание</span>
                <textarea
                  rows={4}
                  placeholder="Короткое описание книги"
                  {...bookForm.register('description', {
                    required: 'Добавьте описание',
                    minLength: {
                      value: 10,
                      message: 'Хотя бы 10 символов',
                    },
                  })}
                />
              </label>
              <FormError text={bookForm.formState.errors.description?.message} />

              <label className="field">
                <span>Обложка</span>
                <input type="file" accept="image/*" {...bookForm.register('image')} />
              </label>

              <div className="checkbox-row">
                <label className="checkbox">
                  <input type="checkbox" {...bookForm.register('featured')} />
                  <span>В подборке</span>
                </label>
                <label className="checkbox">
                  <input type="checkbox" {...bookForm.register('isRead')} />
                  <span>Прочитана</span>
                </label>
              </div>

              <div className="form-actions">
                <button className="primary-button" type="submit" disabled={isSaving}>
                  {isSaving ? 'Сохраняю...' : editingBook ? 'Сохранить книгу' : 'Добавить книгу'}
                </button>
                {editingBook ? (
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => {
                      setEditingBook(null)
                      bookForm.reset(emptyBookForm)
                    }}
                  >
                    Отменить
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </aside>

        <section className="content">
          <div className="panel">
            <div className="panel-heading">
              <h2>Каталог</h2>
              <div className="chip-row">
                <span className="chip">Популярное</span>
                <span className="chip">Новинки</span>
                <span className="chip">Авторы</span>
                <span className="chip">Жанры</span>
              </div>
            </div>

            <div className="toolbar">
              <label className="field">
                <span>Поиск</span>
                <input
                  type="search"
                  value={filters.search}
                  onChange={(event) =>
                    setFilters((currentFilters) => ({
                      ...currentFilters,
                      search: event.target.value,
                    }))
                  }
                  placeholder="Название, автор, жанр..."
                />
              </label>

              <label className="field">
                <span>Автор</span>
                <select
                  value={filters.author}
                  onChange={(event) =>
                    setFilters((currentFilters) => ({
                      ...currentFilters,
                      author: event.target.value,
                    }))
                  }
                >
                  <option value="all">Все авторы</option>
                  {authors.map((author) => (
                    <option key={author} value={author}>
                      {author}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Жанр</span>
                <select
                  value={filters.genre}
                  onChange={(event) =>
                    setFilters((currentFilters) => ({
                      ...currentFilters,
                      genre: event.target.value,
                    }))
                  }
                >
                  <option value="all">Все жанры</option>
                  {genres.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Сортировка</span>
                <select
                  value={filters.sortMode}
                  onChange={(event) =>
                    setFilters((currentFilters) => ({
                      ...currentFilters,
                      sortMode: event.target.value as SortMode,
                    }))
                  }
                >
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="toolbar-actions">
              <button className="ghost-button" type="button" onClick={() => void loadBooks()}>
                Обновить полку
              </button>
              <button
                className="ghost-button"
                type="button"
                onClick={() =>
                  setFilters({
                    search: '',
                    author: 'all',
                    genre: 'all',
                    sortMode: 'title-asc',
                  })
                }
              >
                Сбросить фильтры
              </button>
              <p className="muted-text">{statusMessage}</p>
            </div>

            {isLoading ? (
              <div className="empty-state">Загружаю каталог...</div>
            ) : visibleBooks.length ? (
              <div className="book-grid">
                {visibleBooks.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    onDelete={() => void deleteBook(book.id)}
                    onEdit={() => setEditingBook(book)}
                    onToggleRead={() => void toggleRead(book)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                По текущим фильтрам ничего не найдено. Попробуйте очистить поиск или добавить
                новую книгу.
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-heading">
              <h2>Чат</h2>
              <div className="chip-row">
                <span className="chip">Обсуждение</span>
                <span className="chip">Онлайн</span>
              </div>
            </div>

            <div className="chat-status">
              <span>Чат: {socketStatusLabel(socketStatus)}</span>
              <span>Синхронизация: {socketStatusLabel(websocketStatus)}</span>
            </div>

            <div className="chat-feed">
              {messages.length ? (
                messages.map((message) => (
                  <article className="message-card" key={message.id}>
                    <div className="message-meta">
                      <strong>{message.nickname}</strong>
                      <span>{formatDate(message.createdAt)}</span>
                    </div>
                    <p>{message.text}</p>
                  </article>
                ))
              ) : (
                <div className="empty-state">
                  Сообщений пока нет. Создайте профиль и отправьте первое сообщение.
                </div>
              )}
            </div>

            <form className="chat-form" onSubmit={handleMessageSubmit}>
              <input
                type="text"
                placeholder={
                  canSendMessages
                    ? 'Напишите сообщение'
                    : 'Сначала создайте пользователя по никнейму'
                }
                disabled={!canSendMessages}
                {...messageForm.register('text', {
                  required: 'Введите сообщение',
                  minLength: {
                    value: 1,
                    message: 'Введите сообщение',
                  },
                })}
              />
              <button className="primary-button" type="submit" disabled={!canSendMessages}>
                Отправить
              </button>
            </form>
          </div>
        </section>
      </section>
    </main>
  )
}

function StatusCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="status-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function FormError({ text }: { text?: string }) {
  if (!text) {
    return null
  }

  return <p className="error-text">{text}</p>
}

function BookCard({
  book,
  onDelete,
  onEdit,
  onToggleRead,
}: {
  book: Book
  onDelete: () => void
  onEdit: () => void
  onToggleRead: () => void
}) {
  return (
    <article className="book-card">
      <img className="book-cover" src={book.imageUrl} alt={book.title} />

      <div className="book-body">
        <div className="book-topline">
          <div>
            <h3>{book.title}</h3>
            <p className="muted-text">
              {book.author} • {book.genre} • {book.year}
            </p>
          </div>
          <div className="chip-row">
            {book.featured ? <span className="chip chip-accent">Подборка</span> : null}
            <span className={`chip ${book.isRead ? 'chip-success' : ''}`}>
              {book.isRead ? 'Прочитана' : 'В процессе'}
            </span>
          </div>
        </div>

        <p className="book-description">{book.description}</p>

        <div className="book-footer">
          <span className="rating-badge">Рейтинг: {book.rating.toFixed(1)}</span>
          <div className="card-actions">
            <button className="ghost-button" type="button" onClick={onEdit}>
              Изменить
            </button>
            <button className="ghost-button" type="button" onClick={onToggleRead}>
              Сменить статус
            </button>
            <button className="danger-button" type="button" onClick={onDelete}>
              Удалить
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

function socketStatusLabel(status: 'idle' | 'connecting' | 'online' | 'offline') {
  switch (status) {
    case 'connecting':
      return 'подключение'
    case 'online':
      return 'онлайн'
    case 'offline':
      return 'офлайн'
    case 'idle':
    default:
      return 'не используется'
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(date))
}

export default App
