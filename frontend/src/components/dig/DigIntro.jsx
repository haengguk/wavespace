import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { Button } from '../ui'
import DigReady from './DigReady'

const SAMPLE_COUNT = 5

// 로그인하지 않은 방문자에게 보여 주는 소개. 로그인 뒤 시작 전 화면과 같은 틀에 지금 인기 곡 커버를 펼쳐 보이고 로그인 뒤 같은 주소로 돌아옴.
// 인기 곡이라는 사실은 단추 아래에 밝힘. 인기 곡을 못 받으면 부채꼴 없이 문장과 로그인 단추만
export default function DigIntro({ onCardChange }) {
    const location = useLocation()
    const popular = useApiData('/api/songs/popular?size=10')
    const songs = useMemo(
        () => (popular.data?.content ?? []).filter((song) => song.imageUrl).slice(0, SAMPLE_COUNT),
        [popular.data],
    )
    const first = useMemo(() => (songs[0] ? { song: songs[0] } : null), [songs])

    useEffect(() => {
        onCardChange?.(first, false)
    }, [first, onCardChange])
    useEffect(() => () => onCardChange?.(null, false), [onCardChange])

    return (
        <DigReady
            songs={songs}
            loading={popular.state === 'loading'}
            title="모르는 곡을 30초씩 들어 보세요"
            description="평가와 팔로우를 바탕으로 한 곡씩 추천합니다. 마음에 드는 곡을 담아 두고 나중에 다시 들을 수 있습니다."
            action={<Button to="/login" state={{ from: location }} size="lg" className="w-full">로그인하고 시작하기</Button>}
            notes={songs.length > 0 && <p>위 커버는 지금 인기 곡입니다.</p>}
        />
    )
}
