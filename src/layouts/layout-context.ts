import { createContext, useContext } from 'react'

/** True khi nội dung đang được vẽ bên trong `<main>` của một layout: trang con không được mở thêm `<main>`. */
export const InsideLayoutMainContext = createContext(false)

export function useInsideLayoutMain(): boolean {
  return useContext(InsideLayoutMainContext)
}
