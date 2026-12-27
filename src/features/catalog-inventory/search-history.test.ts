// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  addSearchHistory,
  clampSearchKeyword,
  clearSearchHistory,
  getSearchHistory,
  hasSearchableContent,
  highlightMatches,
  removeSearchHistory,
  SEARCH_HISTORY_MAX_ITEMS,
  SEARCH_HISTORY_STORAGE_KEY,
} from './search-history'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
})

describe('clampSearchKeyword', () => {
  it('trims whitespace and clamps to 100 Unicode characters', () => {
    expect(clampSearchKeyword('  áo thun  ')).toBe('áo thun')
    expect(clampSearchKeyword('   ')).toBe('')
    expect(clampSearchKeyword('a'.repeat(125))).toHaveLength(100)
    expect(clampSearchKeyword('đ'.repeat(105))).toHaveLength(100)
    expect(clampSearchKeyword('😀'.repeat(105))).toHaveLength(200) // 100 code points = 200 UTF-16 code units
    expect(Array.from(clampSearchKeyword('😀'.repeat(105)))).toHaveLength(100)
    expect(clampSearchKeyword(`${'a'.repeat(99)} b`)).toBe('a'.repeat(99))
  })
})

describe('hasSearchableContent', () => {
  it('accepts ASCII, Vietnamese letters, and digits; rejects punctuation, whitespace, and emojis', () => {
    expect(hasSearchableContent('ao thun')).toBe(true)
    expect(hasSearchableContent('áo')).toBe(true)
    expect(hasSearchableContent('đầm')).toBe(true)
    expect(hasSearchableContent('15.6')).toBe(true)
    expect(hasSearchableContent('!!!')).toBe(false)
    expect(hasSearchableContent('   ---   ')).toBe(false)
    expect(hasSearchableContent('😀🔥')).toBe(false)
    expect(hasSearchableContent('')).toBe(false)
  })
})

describe('highlightMatches', () => {
  it('highlights single and multi-word prefixes with Vietnamese diacritics', () => {
    expect(highlightMatches('Áo thun Cotton Compact', 'áo th')).toEqual([
      { text: 'Áo', matched: true },
      { text: ' ', matched: false },
      { text: 'th', matched: true },
      { text: 'un Cotton Compact', matched: false },
    ])
  })

  it('matches hyphenated tokens independently', () => {
    expect(highlightMatches('Tai nghe Sony WH-1000XM4', 'wh 1000')).toEqual([
      { text: 'Tai nghe Sony ', matched: false },
      { text: 'WH', matched: true },
      { text: '-', matched: false },
      { text: '1000', matched: true },
      { text: 'XM4', matched: false },
    ])
  })

  it('preserves Vietnamese diacritic distinction', () => {
    expect(highlightMatches('Áo thun nam', 'ao')).toEqual([{ text: 'Áo thun nam', matched: false }])
  })

  it('safely handles regex metacharacters in the query without throwing', () => {
    expect(highlightMatches('Tai nghe a+b pro', '(a+b)')).toEqual([
      { text: 'Tai nghe ', matched: false },
      { text: 'a', matched: true },
      { text: '+', matched: false },
      { text: 'b', matched: true },
      { text: ' pro', matched: false },
    ])
  })

  it('returns plain segment when text or query words are empty', () => {
    expect(highlightMatches('', 'áo')).toEqual([{ text: '', matched: false }])
    expect(highlightMatches('Áo thun', '!!!')).toEqual([{ text: 'Áo thun', matched: false }])
  })
})

describe('search history store', () => {
  it('stores newest first, deduplicates trimmed case-insensitive terms, and caps at 10 items', () => {
    addSearchHistory('  Áo thun  ')
    addSearchHistory('Quần jean')
    addSearchHistory('áo thun')

    expect(getSearchHistory()).toEqual(['áo thun', 'Quần jean'])

    for (let i = 1; i <= 12; i += 1) {
      addSearchHistory(`Sản phẩm ${i}`)
    }
    const items = getSearchHistory()
    expect(items).toHaveLength(SEARCH_HISTORY_MAX_ITEMS)
    expect(items[0]).toBe('Sản phẩm 12')
    expect(items[9]).toBe('Sản phẩm 3')
  })

  it('ignores blank or punctuation-only entries', () => {
    addSearchHistory('   ')
    addSearchHistory('!!!')
    expect(getSearchHistory()).toEqual([])
    expect(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY)).toBeNull()
  })

  it('removes a single item (case-insensitively) and clears all history', () => {
    addSearchHistory('Áo thun')
    addSearchHistory('Giày sneaker')

    removeSearchHistory('áo thun')
    expect(getSearchHistory()).toEqual(['Giày sneaker'])

    clearSearchHistory()
    expect(getSearchHistory()).toEqual([])
    expect(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY)).toBeNull()
  })

  it('recovers cleanly from corrupted JSON or invalid entries in localStorage', () => {
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, '{not-json')
    expect(getSearchHistory()).toEqual([])

    localStorage.setItem(
      SEARCH_HISTORY_STORAGE_KEY,
      JSON.stringify([123, '  !!!  ', '  Áo sơ mi  ', 'áo sơ mi', null, 'Balo laptop']),
    )
    expect(getSearchHistory()).toEqual(['Áo sơ mi', 'Balo laptop'])
  })
})
