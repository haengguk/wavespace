import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { Button, Card, CoverArt, FilterDisclosure, Skeleton } from '../ui'
import { logError } from '../../utils/logError'
import { SORT_ITEMS } from './boardFilters'

const TOP_RANKS = 3

function SortToggle({ value, onChange }) {
    return (
        <div role="group" aria-label="정렬" className="inline-flex gap-1 rounded-lg bg-mb-surface-2 p-1">
            {SORT_ITEMS.map((item) => {
                const active = item.key === value
                return (
                    <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(item.key)}
                        className={`relative rounded-md px-4 py-1.5 text-sm font-semibold before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] ${active ? 'bg-mb-surface text-mb-text' : 'text-mb-text-2 hover:text-mb-text'}`}
                    >
                        {item.label}
                    </button>
                )
            })}
        </div>
    )
}

const SORT_OPTIONS = SORT_ITEMS.map((item) => ({ value: item.key, label: `${item.label}순` }))

// 넓은 화면은 다른 필터 화면과 같은 '정렬 기준' 펼침 카드, 좁은 화면은 목록 위 칸 나눔 단추
export function BoardFilterPanel({ sort, onSortChange }) {
    return (
        <>
            <div className="hidden lg:block">
                <FilterDisclosure
                    label="정렬 기준"
                    valueLabel={SORT_OPTIONS.find((option) => option.value === sort)?.label ?? ''}
                    options={SORT_OPTIONS}
                    value={sort}
                    onChange={onSortChange}
                    clearable={false}
                />
            </div>
            <Card className="lg:hidden">
                <h2 className="text-sm font-semibold text-mb-text">정렬</h2>
                <div className="mt-2">
                    <SortToggle value={sort} onChange={onSortChange} />
                </div>
            </Card>
        </>
    )
}

export function PopularSongsPanel() {
    const [state, setState] = useState({ status: 'loading', songs: [] })

    useEffect(() => {
        let active = true
        api.get('/api/board/popular-songs', { params: { size: 5 } })
            .then((response) => {
                if (active) setState({ status: 'ready', songs: response.data })
            })
            .catch((error) => {
                logError('요즘 이야기되는 곡을 불러오지 못했습니다.', error)
                if (active) setState({ status: 'error', songs: [] })
            })
        return () => {
            active = false
        }
    }, [])

    if (state.status === 'error' || (state.status === 'ready' && state.songs.length === 0)) return null

    return (
        <Card padded={false}>
            <div className="px-4 pb-1 pt-4">
                <h2 className="text-xl font-semibold text-mb-text">요즘 이야기되는 곡</h2>
                <p className="text-sm text-mb-text-2">최근 30일</p>
            </div>
            {state.status === 'loading' ? (
                <div className="px-4 pb-4" aria-busy="true">
                    <Skeleton height={44} count={3} className="mt-2" />
                </div>
            ) : (
                <ol className="pb-2">
                    {state.songs.map((song, index) => (
                        <li key={song.songId}>
                            <Link
                                to={`/songs/${song.itunesTrackId || song.songId}`}
                                className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
                            >
                                <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${index < TOP_RANKS ? 'bg-mb-accent-soft text-mb-accent-text' : 'text-mb-text-2'}`}
                                >
                                    {index + 1}
                                </span>
                                <CoverArt src={song.imageUrl} alt="" size={40} />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold leading-snug text-mb-text">{song.title}</span>
                                    <span className="block truncate text-sm text-mb-text-2">{song.artist}</span>
                                </span>
                                <span className="shrink-0 text-sm font-semibold text-mb-text-2">{song.authorCount}명<span className="sr-only">이 이야기함</span></span>
                            </Link>
                        </li>
                    ))}
                </ol>
            )}
        </Card>
    )
}

// 정렬, 글쓰기, 요즘 이야기되는 곡 순서. 곡 목록은 좁은 화면에서 숨김
export default function BoardSidebar({ onWrite, ...filterProps }) {
    return (
        <div className="space-y-4 lg:space-y-3">
            <BoardFilterPanel {...filterProps} />
            <Button className="hidden w-full lg:flex" onClick={onWrite}>글쓰기</Button>
            <div className="hidden lg:block">
                <PopularSongsPanel />
            </div>
            <Link to="/members" className="hidden h-11 items-center justify-center rounded-lg text-title font-semibold text-mb-accent-text hover:bg-mb-surface-2 lg:flex">
                회원 둘러보기
            </Link>
        </div>
    )
}
