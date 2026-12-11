import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import useMediaQuery from '../../hooks/useMediaQuery'
import { Card, CoverArt, Skeleton } from '../ui'
import { logError } from '../../utils/logError'

const TOP_RANKS = 3

function PopularSongsPanel() {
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

// 목록 오른쪽 칸(lg 이상): 요즘 이야기되는 곡과 회원 둘러보기
export default function BoardSidebar() {
    // 좁은 화면에서는 숨는 인기 곡 패널이라 불필요한 API 호출 방지. matchMedia가 없는 환경은 데스크톱으로 봄
    const isDesktop = useMediaQuery('(min-width: 1024px)', true)
    return (
        <div className="space-y-3">
            {isDesktop && <PopularSongsPanel />}
            <Link to="/members" className="mb-more flex h-14 items-center justify-between border-y border-mb-border text-title font-semibold text-mb-text hover:underline">
                회원 둘러보기
                <ChevronRight className="mb-more-arrow h-4 w-4 text-mb-text-2" aria-hidden="true" />
            </Link>
        </div>
    )
}
