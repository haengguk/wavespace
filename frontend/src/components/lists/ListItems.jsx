import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { Card, SubjectArt } from '../ui'
import { TYPE_LABEL, itemPath } from './listItemUtils'

const rowSub = (item) => [TYPE_LABEL[item.type], item.artist, item.releaseYear].filter(Boolean).join(' · ')

// 격자 보기: 커버 아래 제목·아티스트를 가운데 정렬. 순위 리스트는 커버 아래 가장자리에 걸친 번호 배지(뮤직보드 격자와 같은 배치).
// 메모는 목록 보기에서만 보여 격자는 커버 진열에 집중
export function ItemGrid({ items, numbered = false }) {
    return (
        <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5">
            {items.map((item) => (
                <li key={item.itemId} className="min-w-0">
                    <Link to={itemPath(item)} className="group block rounded text-center">
                        <span className="relative block">
                            <SubjectArt
                                shape={item.type === 'ARTIST' ? 'round' : 'square'}
                                name={item.title}
                                photo={item.artistImage}
                                src={item.imageUrl?.replace('100x100', '300x300')}
                                className="w-full"
                            />
                            {numbered && (
                                <span
                                    aria-hidden="true"
                                    className="absolute -bottom-3 left-1/2 flex h-6 min-w-6 -translate-x-1/2 items-center justify-center rounded-full border border-mb-border/80 bg-mb-surface px-1.5 text-sm font-semibold text-mb-text outline outline-2 outline-mb-bg"
                                >
                                    {item.position}
                                </span>
                            )}
                        </span>
                        <span className={`block truncate text-sm font-semibold text-mb-text group-hover:underline ${numbered ? 'mt-4' : 'mt-2'}`}>
                            {numbered && <span className="sr-only">{item.position}위, </span>}
                            {item.title}
                        </span>
                        <span className="block truncate text-sm text-mb-text-2">
                            <span className="sr-only">{TYPE_LABEL[item.type]}, </span>
                            {item.artist}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    )
}

// 목록 보기: (번호) → 커버 → 제목 → '종류 · 아티스트 · 연도' → 메모, 오른쪽에 커뮤니티 평점.
// 행 전체가 링크이고 메모는 그 위에 얹어 글자를 선택할 수 있게 둠
export function ItemRows({ items, numbered = false }) {
    return (
        <Card padded={false} className="overflow-hidden">
            <ol className="divide-y divide-mb-border">
                {items.map((item) => (
                    <li key={item.itemId} className="relative flex items-start gap-3 px-4 py-3 hover:bg-mb-surface-2">
                        {numbered && (
                            <span className="w-8 shrink-0 pt-4 text-right text-lg font-bold text-mb-text-2">
                                <span className="sr-only">{item.position}위, </span>
                                <span aria-hidden="true">{item.position}</span>
                            </span>
                        )}
                        <SubjectArt
                            shape={item.type === 'ARTIST' ? 'round' : 'square'}
                            name={item.title}
                            photo={item.artistImage}
                            src={item.imageUrl?.replace('100x100', '200x200')}
                            size={64}
                        />
                        <div className="min-w-0 flex-1 self-center">
                            <Link to={itemPath(item)} className="block truncate font-semibold text-mb-text after:absolute after:inset-0 hover:underline focus-visible:outline-offset-[-2px]">
                                {item.title}
                            </Link>
                            <p className="truncate text-sm text-mb-text-2">{rowSub(item)}</p>
                            {item.note && (
                                <p className="relative mt-1 max-w-[68ch] whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:anywhere]">{item.note}</p>
                            )}
                        </div>
                        {item.reviewCount > 0 && (
                            <span className="flex shrink-0 items-center gap-1 self-center text-sm">
                                <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                                <span className="font-semibold text-mb-text">
                                    <span className="sr-only">평균 평점 </span>
                                    {Number(item.averageRating).toFixed(1)}
                                </span>
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </Card>
    )
}
