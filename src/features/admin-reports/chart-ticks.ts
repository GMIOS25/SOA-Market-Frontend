/**
 * Mốc trục Y cho số liệu nguyên (số đơn, số tiền VND): tất cả đều là số nguyên, cách đều nhau,
 * không trùng nhãn và tối đa khoảng 6 mốc. Mỗi mốc cách nhau 1–2–5 × 10^n nên luôn dễ đọc.
 */
export function integerTicks(values: readonly number[]): number[] {
  const max = Math.max(0, ...values)
  if (max === 0) return [0, 1]

  const target = max / 5
  const magnitude = 10 ** Math.floor(Math.log10(target))
  const nice = [1, 2, 5, 10].map((multiplier) => multiplier * magnitude)
  const step = Math.max(1, nice.find((candidate) => candidate >= target) ?? 10 * magnitude)
  const top = Math.ceil(max / step) * step

  return Array.from({ length: top / step + 1 }, (_, index) => index * step)
}
