import { QueryClientContext } from '@tanstack/react-query'
import { useCallback, useContext, useMemo, useSyncExternalStore } from 'react'
import { catalogKeys, type Category } from './api'
import { findCategoryPath } from './storefront-helpers'

const EMPTY_CATEGORIES: readonly Category[] = []

function isCategoryCacheKey(queryKey: readonly unknown[]): boolean {
  return queryKey[0] === 'catalog' && (queryKey[1] === 'categories' || queryKey[1] === 'admin-categories')
}

/**
 * Chuyển cây danh mục và `categoryId` thành danh sách tên danh mục theo thứ tự ưu tiên lá trước, gốc sau.
 */
export function resolveCategoryNamesFromTree(
  categories: readonly Category[] | undefined,
  categoryId?: string | null,
): string[] {
  if (!categories?.length || !categoryId) return []
  return findCategoryPath([...categories], categoryId)
    .reverse()
    .map((node) => node.name)
}

/**
 * Đọc cây danh mục đã có sẵn trong cache của React Query mà KHÔNG phát sinh request mạng mới.
 * An toàn khi component được render ngoài `QueryClientProvider`.
 */
export function useCachedCategories(explicitCategories?: readonly Category[]): readonly Category[] {
  const queryClient = useContext(QueryClientContext)

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!queryClient || explicitCategories) return () => undefined
      return queryClient.getQueryCache().subscribe((event) => {
        if (event?.query && isCategoryCacheKey(event.query.queryKey)) {
          onStoreChange()
        }
      })
    },
    [queryClient, explicitCategories],
  )

  const getSnapshot = useCallback((): readonly Category[] => {
    if (explicitCategories) return explicitCategories
    if (!queryClient) return EMPTY_CATEGORIES
    return (
      queryClient.getQueryData<Category[]>(catalogKeys.categories) ??
      queryClient.getQueryData<Category[]>(catalogKeys.adminCategories) ??
      EMPTY_CATEGORIES
    )
  }, [queryClient, explicitCategories])

  return useSyncExternalStore(subscribe, getSnapshot, () => explicitCategories ?? EMPTY_CATEGORIES)
}

/** Lấy danh sách tên danh mục (lá → gốc) từ cache React Query hoặc từ prop `explicitCategories`. */
export function useCachedCategoryNames(
  categoryId?: string | null,
  explicitCategories?: readonly Category[],
): string[] {
  const categories = useCachedCategories(explicitCategories)
  return useMemo(() => resolveCategoryNamesFromTree(categories, categoryId), [categories, categoryId])
}
