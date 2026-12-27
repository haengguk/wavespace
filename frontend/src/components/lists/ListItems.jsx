import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import PreviewButton from '../review/PreviewButton'
import { SubjectArt } from '../ui'
import { coverAt } from '../../utils/coverUrl'
import { TYPE_LABEL, itemPath, previewTargetOfItem } from './listItemUtils'

const rowSub = (item) => [item.artist, TYPE_LABEL[item.type], item.releaseYear].filter(Boolean).join(' · ')

// 격자 보기: 커버 아래 제목·아티스트·메모(세 줄까지). 다른 커버 격자처럼 왼쪽 정렬.
// 번호 배지는 순위 리스트를 리스트 순서로 볼 때만(다른 정렬에서는 번호가 뒤섞여 의미 없음). 밝은 커버에서도 읽히도록 반투명 검정 바탕, 어두운 커버에서는 옅은 흰 테두리로 구분.
// preview면 커버 오른쪽 아래에 미리듣기 단추. 마우스는 올렸을 때·초점·재생 중에만, 터치 기기는 늘 보임.
// 밝은 커버에서도 경계가 보이도록 단추에 옅은 검정 테두리와 그림자
export function ItemGrid({ items, numbered = false, preview = false }) {
    return (
        <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5">
            {items.map((item) => {
                const target = preview ? previewTargetOfItem(item) : null
                return (
                    <li key={item.itemId} className="group relative min-w-0">
                        <Link to={itemPath(item)} className="block rounded">
                            <span className="relative block">
                                <SubjectArt
                                    shape={item.type === 'ARTIST' ? 'round' : 'square'}
                                    name={item.title}
                                    photo={item.artistImage}
                                    src={coverAt(item.imageUrl, 300)}
                                    className="w-full"
                                />
                                {numbered && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute left-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-md bg-black/65 px-1.5 text-sm font-semibold text-white ring-1 ring-white/20"
                                    >
                                        {item.position}
                                    </span>
                                )}
                            </span>
                            <span className="mt-2 block truncate text-sm font-semibold text-mb-text group-hover:underline">
                                {numbered && <span className="sr-only">{item.position}위, </span>}
                                {item.title}
                            </span>
                            <span className="block truncate text-sm text-mb-text-2">
                                <span className="sr-only">{TYPE_LABEL[item.type]}, </span>
                                {item.artist}
                            </span>
                        </Link>
                        {item.note && <p className="mt-1 line-clamp-3 text-sm text-mb-text [overflow-wrap:anywhere]">{item.note}</p>}
                        {/* 링크 안에 단추를 둘 수 없어 커버와 같은 정사각 층을 겹치고 단추만 눌리게 둠 */}
                        {target && (
                            <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
                                <span className="pointer-events-auto absolute bottom-2 right-2 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100 has-[[data-playing]]:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0">
                                    <PreviewButton target={target} title={item.title} className="shadow-sm ring-1 ring-black/10" />
                                </span>
                            </div>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}

// 목록 보기: (번호) → 커버 → 제목 → '종류 · 아티스트 · 연도' → 메모, 오른쪽에 커뮤니티 평점.
// 행 전체가 링크이고 메모는 그 위에 얹어 글자를 선택할 수 있게 둠. 흰 바탕 + 위아래·줄 사이 헤어라인(수록곡 목록과 같은 문법)
export function ItemRows({ items, numbered = false }) {
    return (
        <ol className="divide-y divide-mb-border border-y border-mb-border">
            {items.map((item) => (
                <li key={item.itemId} className="relative flex items-start gap-3 px-1 py-3 hover:bg-mb-surface-2">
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
                        src={coverAt(item.imageUrl, 200)}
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
    )
}
