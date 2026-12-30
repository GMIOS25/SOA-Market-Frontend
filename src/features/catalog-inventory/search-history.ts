import { useSyncExternalStore } from 'react'
import { SEARCH_QUERY_MAX_LENGTH } from './storefront-helpers'

export const SEARCH_HISTORY_STORAGE_KEY = 'soa_market_search_history'
export const SEARCH_HISTORY_MAX_ITEMS = 10
export const SUGGESTION_DEBOUNCE_MS = 280
export const SUGGESTION_PAGE_SIZE = 5

const EMPTY_HISTORY: readonly string[] = []
const SEARCHABLE_CHAR_RE = /[\p{L}\p{Nd}]/u
const WORD_RE = /[\p{L}\p{Nd}]+/gu

export type HighlightSegment = { text: string; matched: boolean }

/** Chuẩn hóa khoảng trắng đầu/cuối và giới hạn độ dài theo đúng 100 ký tự Unicode (khớp `len([]rune(q))` ở `svc-prd`). */
export function clampSearchKeyword(raw: string): string {
  return Array.from(raw.trim()).slice(0, SEARCH_QUERY_MAX_LENGTH).join('').trim()
}

/** Kiểm tra từ khóa có chứa ít nhất 1 chữ cái hoặc chữ số (tránh lỗi 422 từ `GET /v1/products`). */
export function hasSearchableContent(value: string): boolean {
  return SEARCHABLE_CHAR_RE.test(value)
}

/** Tách tên sản phẩm thành các đoạn khớp tiền tố từ theo từ khóa (không dùng `new RegExp(userInput)`). */
export function highlightMatches(text: string, query: string): HighlightSegment[] {
  if (!text) return [{ text, matched: false }]
  const tokenSet = new Set<string>()
  for (const match of query.matchAll(WORD_RE)) {
    tokenSet.add(match[0].toLocaleLowerCase('vi'))
  }
  const tokens = Array.from(tokenSet).sort((a, b) => b.length - a.length)
  if (tokens.length === 0) return [{ text, matched: false }]

  const segments: HighlightSegment[] = []
  let cursor = 0
  for (const match of text.matchAll(WORD_RE)) {
    const word = match[0]
    const start = match.index ?? 0
    const lowered = word.toLocaleLowerCase('vi')
    const hit = tokens.find((token) => lowered.startsWith(token))
    if (!hit) continue

    const len = Math.min(hit.length, word.length)
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), matched: false })
    }
    segments.push({ text: word.slice(0, len), matched: true })
    cursor = start + len
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), matched: false })
  }
  return segments.length > 0 ? segments : [{ text, matched: false }]
}

function getStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage
  } catch {
    return null
  }
}

function parseHistory(raw: string | null): readonly string[] {
  if (!raw) return EMPTY_HISTORY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY_HISTORY
    const seen = new Set<string>()
    const result: string[] = []
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue
      const normalized = clampSearchKeyword(entry)
      if (!normalized || !hasSearchableContent(normalized)) continue
      const key = normalized.toLocaleLowerCase('vi')
      if (seen.has(key)) continue
      seen.add(key)
      result.push(normalized)
      if (result.length >= SEARCH_HISTORY_MAX_ITEMS) break
    }
    return result.length > 0 ? result : EMPTY_HISTORY
  } catch {
    return EMPTY_HISTORY
  }
}

let hasCached = false
let cachedRaw: string | null = null
let cachedItems: readonly string[] = EMPTY_HISTORY
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

function persist(next: readonly string[]) {
  const nextRaw = next.length === 0 ? null : JSON.stringify(next)
  cachedRaw = nextRaw
  cachedItems = next
  hasCached = true
  const storage = getStorage()
  if (storage) {
    try {
      if (nextRaw === null) {
        storage.removeItem(SEARCH_HISTORY_STORAGE_KEY)
      } else {
        storage.setItem(SEARCH_HISTORY_STORAGE_KEY, nextRaw)
      }
    } catch {
      // Bỏ qua lỗi quota / restricted storage: giữ trạng thái tạm trong phiên hiện tại.
    }
  }
  notify()
}

export function getSearchHistory(): readonly string[] {
  const storage = getStorage()
  if (!storage) return hasCached ? cachedItems : EMPTY_HISTORY
  let raw: string | null
  try {
    raw = storage.getItem(SEARCH_HISTORY_STORAGE_KEY)
  } catch {
    return hasCached ? cachedItems : EMPTY_HISTORY
  }
  if (hasCached && raw === cachedRaw) return cachedItems
  cachedRaw = raw
  cachedItems = parseHistory(raw)
  hasCached = true
  return cachedItems
}

export function addSearchHistory(rawKeyword: string): void {
  const keyword = clampSearchKeyword(rawKeyword)
  if (!keyword || !hasSearchableContent(keyword)) return
  const key = keyword.toLocaleLowerCase('vi')
  const current = getSearchHistory()
  const next = [keyword, ...current.filter((item) => item.toLocaleLowerCase('vi') !== key)].slice(
    0,
    SEARCH_HISTORY_MAX_ITEMS,
  )
  persist(next)
}

export function removeSearchHistory(keyword: string): void {
  const key = keyword.trim().toLocaleLowerCase('vi')
  if (!key) return
  const current = getSearchHistory()
  const next = current.filter((item) => item.toLocaleLowerCase('vi') !== key)
  if (next.length === current.length) return
  persist(next.length > 0 ? next : EMPTY_HISTORY)
}

export function clearSearchHistory(): void {
  persist(EMPTY_HISTORY)
}

export function subscribeSearchHistory(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useSearchHistory(): readonly string[] {
  return useSyncExternalStore(subscribeSearchHistory, getSearchHistory, () => EMPTY_HISTORY)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SEARCH_HISTORY_STORAGE_KEY || event.key === null) {
      hasCached = false
      cachedRaw = null
      notify()
    }
  })
}
