import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { digPickParams, readDigPick } from '../api/dig'
import DigIntro from '../components/dig/DigIntro'
import DigPicker from '../components/dig/DigPicker'
import DigSavedList from '../components/dig/DigSavedList'
import DigSession from '../components/dig/DigSession'
import { clearDigResume, digResumePath, readDigResume } from '../components/dig/digResume'
import { useFeedbackPending } from '../components/dig/feedbackQueue'
import { clearCoverHead, coverScopeStyle, setCoverHead, useOverDock } from '../components/layout/coverHeadStore'
import { Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { useAuth } from '../context/authState'
import { useApiData } from '../hooks/useApiData'
import useCoverTone from '../hooks/useCoverTone'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TAB_PATHS = { dig: '/dig', weekly: '/dig/weekly', saved: '/dig/saved' }
const TAB_ITEMS = [
    { key: 'dig', label: '오늘' },
    { key: 'weekly', label: '이번 주' },
    { key: 'saved', label: '담은 곡' },
]
const TAB_TITLES = { dig: '디깅', weekly: '이번 주 디깅', saved: '디깅에서 담은 곡' }

// 시작 전 부채꼴 맨 앞의 첫 곡부터 넘기는 동안까지 화면과 상단 막대를 그 카드의 커버 색으로. 아직 색을 모르는 카드는 앞 카드 색을 유지하고, 카드가 없으면 흰 바탕
// quick은 시작 전 조건을 고르는 중. 고른 결과가 바로 보이도록 카드를 넘길 때(450ms)보다 빠르게 전환
function useCardBackdrop(card, quick, endRef) {
    const owner = useId()
    const { tone, ready } = useCoverTone(card?.song.imageUrl)
    const [kept, setKept] = useState(null)
    const backdrop = !card ? null : ready ? tone : kept
    if (backdrop !== kept) setKept(backdrop)

    useEffect(() => {
        setCoverHead(owner, { tone: backdrop, overHead: Boolean(backdrop), slow: !quick })
    }, [owner, backdrop, quick])
    useEffect(() => () => clearCoverHead(owner), [owner])
    useOverDock(owner, endRef)

    return backdrop
}

// 빠르게 넘긴 뒤 바로 열면 방금 담은 곡이 빠진 목록이 오므로, 남은 저장이 끝난 뒤에 조회
function SavedTab() {
    const pending = useFeedbackPending()
    return pending ? <Skeleton height={320} borderRadius={8} /> : <DigSavedList />
}

// 디깅 한 판, 이번 주 묶음, 디깅에서 담은 곡을 같은 화면의 세 탭으로 둠. 탭을 옮기면 진행 중인 판은 끝나고 판단은 남음
export default function DigPage() {
    const { user, loading } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const [searchParams, setSearchParams] = useSearchParams()
    // card는 화면 바탕색을 정하는 카드(시작 전은 첫 곡, 넘기는 동안은 앞 카드), live는 실제로 넘기는 중인지
    const [view, setView] = useState({ card: null, live: false })
    const handleCardChange = useCallback((card, live = false) => {
        setView((previous) => (previous.card === card && previous.live === live ? previous : { card, live }))
    }, [])
    const quick = Boolean(view.card) && !view.live
    const endRef = useRef(null)
    const backdrop = useCardBackdrop(view.card, quick, endRef)
    const tab = Object.keys(TAB_PATHS).find((key) => TAB_PATHS[key] === location.pathname) || 'dig'
    const seed = searchParams.get('seed')
    // 아티스트 시드 세션은 선택 도구를 그리지 않으므로 장르 목록도 받지 않음
    const genres = useApiData(user && !seed ? '/api/genres/preferred' : null)
    useDocumentTitle(TAB_TITLES[tab])
    const pick = readDigPick(searchParams)
    // 하단 메뉴·탭처럼 조건 없이 들어오면 하던 판의 조건을 붙인 주소로. 나가는 길은 시작 전 화면의 '새로 디깅'
    const record = user && tab === 'dig' && !location.search ? readDigResume(user.id) : null
    const resumePath = record ? digResumePath(record) : TAB_PATHS.dig

    let content
    if (loading) content = <Skeleton height={320} borderRadius={8} />
    else if (!user) content = <DigIntro onCardChange={handleCardChange} />
    else if (tab === 'saved') content = <SavedTab />
    else if (tab === 'weekly') content = <DigSession key="weekly" weekly onCardChange={handleCardChange} />
    else if (resumePath !== TAB_PATHS.dig) content = <Navigate to={resumePath} replace />
    else {
        // 조건 도구는 시작 전 화면 안에 들어감. 조건만 바뀔 때는 세션을 새로 만들지 않아 고른 칩에 포커스가 남고, 시드가 바뀌면 새 세션
        content = (
            <DigSession
                key={seed ? `seed:${seed}` : 'today'}
                genres={genres.data}
                onCardChange={handleCardChange}
                picker={seed ? null : (
                    <DigPicker
                        genre={pick.genre}
                        familiarity={pick.familiarity}
                        genres={genres}
                        onChange={(next) => {
                            // 조건을 바꾸면 새 판이라 하던 판으로 되돌아가지 않게 비움
                            clearDigResume()
                            setSearchParams(digPickParams(next), { replace: true })
                        }}
                    />
                )}
            />
        )
    }

    return (
        // 끌거나 넘긴 카드가 화면 밖으로 나가도 가로 스크롤이 생기지 않도록 화면 폭에서 잘라냄
        <div
            className="mb-dig-backdrop relative min-h-dvh overflow-x-clip"
            style={backdrop ? coverScopeStyle(backdrop) : undefined}
            data-tone={backdrop?.tone}
            data-quick={quick || undefined}
        >
            {/* 탭·카드·목록이 같은 400px 한 열 */}
            <div className="mx-auto box-content max-w-[400px] px-4 pb-8 pt-2 md:px-6 md:pb-16 md:pt-6 [@media(max-height:500px)]:pt-0">
                {/* 로그인 후에는 첫 탭 이름이 같은 제목 역할. 노트북 높이에서도 카드와 버튼이 한 화면에 들어오도록 제목 줄 생략 */}
                <h1 className={`text-headline font-bold leading-tight text-mb-text sm:text-display-sm ${user ? 'sr-only' : ''}`}>디깅</h1>
                {user && (
                    <Tabs
                        label="디깅 보기"
                        idBase="dig"
                        fill
                        value={tab}
                        onChange={(key) => navigate(TAB_PATHS[key])}
                        items={TAB_ITEMS}
                    />
                )}
                <div {...(user ? tabPanelProps('dig', tab) : {})} className="mt-3 md:mt-5 [@media(max-height:500px)]:mt-2">
                    {content}
                </div>
            </div>
            {/* 끝까지 내리면 탭바 뒤는 흰 푸터라 바탕의 아래 끝을 감시. 내용이 짧아도 바탕은 화면 높이까지라 맨 아래에 고정 */}
            <span ref={endRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
        </div>
    )
}
