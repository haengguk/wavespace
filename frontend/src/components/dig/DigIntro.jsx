import { useLocation } from 'react-router-dom'
import { Disc3 } from 'lucide-react'
import { Button } from '../ui'

// 로그인하지 않은 방문자에게 보여 주는 소개. 로그인 뒤 같은 주소로 돌아옴
export default function DigIntro() {
    const location = useLocation()
    return (
        <section aria-labelledby="dig-intro-title" className="rounded-lg border border-mb-border/80 bg-mb-surface px-5 py-8 text-center sm:px-8">
            <div aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mb-accent-soft text-mb-accent-text">
                <Disc3 className="h-6 w-6" />
            </div>
            <h2 id="dig-intro-title" className="mt-4 text-section font-bold text-mb-text">모르는 곡을 30초씩 들어 보세요</h2>
            <p className="mx-auto mt-2 max-w-[34ch] text-body text-mb-text-2">
                평가와 팔로우를 바탕으로 한 곡씩 추천합니다. 마음에 드는 곡을 담아 두고 나중에 다시 들을 수 있습니다.
            </p>
            <Button to="/login" state={{ from: location }} className="mt-6 w-full sm:w-auto">로그인하고 시작하기</Button>
        </section>
    )
}
