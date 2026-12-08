import { useLocation, useNavigate } from 'react-router-dom'
import DigIntro from '../components/dig/DigIntro'
import DigSavedList from '../components/dig/DigSavedList'
import DigSession from '../components/dig/DigSession'
import { Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { useAuth } from '../context/authState'
import useDocumentTitle from '../hooks/useDocumentTitle'

const SAVED_PATH = '/dig/saved'
const TAB_ITEMS = [
    { key: 'dig', label: '디깅' },
    { key: 'saved', label: '디깅한 곡' },
]

// 디깅 한 판과 디깅에서 담은 곡을 같은 화면의 두 탭으로 둠. 탭을 옮기면 진행 중인 판은 끝남
export default function DigPage() {
    const { user, loading } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const tab = location.pathname === SAVED_PATH ? 'saved' : 'dig'
    useDocumentTitle(tab === 'saved' ? '디깅한 곡' : '디깅')

    let content
    if (loading) content = <Skeleton height={320} borderRadius={8} />
    else if (!user) content = <DigIntro />
    else if (tab === 'saved') content = <DigSavedList />
    else content = <DigSession key={location.search} />

    return (
        // 끌거나 넘긴 카드가 화면 밖으로 나가도 가로 스크롤이 생기지 않도록 화면 폭에서 잘라냄
        <div className="overflow-x-clip">
            <div className="mx-auto max-w-[640px] px-4 pb-8 pt-2 md:px-6 md:pb-16 md:pt-6">
                {/* 로그인 후에는 첫 탭 이름이 같은 제목 역할. 노트북 높이에서도 카드와 버튼이 한 화면에 들어오도록 제목 줄 생략 */}
                <h1 className={`text-headline font-bold leading-tight text-mb-text sm:text-display-sm ${user ? 'sr-only' : ''}`}>디깅</h1>
                {user && (
                    <Tabs
                        label="디깅 보기"
                        idBase="dig"
                        value={tab}
                        onChange={(key) => navigate(key === 'saved' ? SAVED_PATH : '/dig')}
                        items={TAB_ITEMS}
                    />
                )}
                <div {...(user ? tabPanelProps('dig', tab) : {})} className="mt-3 md:mt-5">
                    {content}
                </div>
            </div>
        </div>
    )
}
