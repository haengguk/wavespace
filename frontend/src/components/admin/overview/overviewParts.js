import { categoryTone } from '../charts/vizColors'

export const CARD = 'mb-tile'

export const ROW_LINK = 'flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:px-5'

// 응답에 없는 항목도 0으로 채워 색 자리를 고정
export const fixedParts = (order, items, labels) => order.map((key, index) => ({
    key,
    label: labels[key] ?? key,
    value: items.find((item) => item.key === key)?.count ?? 0,
    tone: categoryTone(index),
}))
