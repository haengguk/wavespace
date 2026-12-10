import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, ListMusic } from 'lucide-react'
import api from '../../api/axios'
import { Card, CoverArt, RatingStars } from '../ui'
import { SITE_NAME } from '../../brand'
import { logError } from '../../utils/logError'
import { StepFrame } from './OnboardingLayout'

const MAX_COVERS = 5

function TourCard({ preview, title, description, linkLabel, to, onLeave }) {
    return (
        <Card padded={false} className="overflow-hidden">
            <div className="flex min-h-[120px] items-center bg-mb-surface-2 px-5 py-4">{preview}</div>
            <div className="p-5">
                <h2 className="text-lg font-semibold text-mb-text">{title}</h2>
                <p className="mt-1 text-body leading-relaxed text-mb-text-2">{description}</p>
                <Link
                    to={to}
                    onClick={(event) => {
                        event.preventDefault()
                        onLeave(to)
                    }}
                    className="mt-3 inline-flex h-11 items-center rounded text-title font-semibold text-mb-accent-text hover:underline"
                >
                    {linkLabel}
                </Link>
            </div>
        </Card>
    )
}

export default function StepTour({ onLeave }) {
    const [covers, setCovers] = useState([])
    const [posts, setPosts] = useState([])

    useEffect(() => {
        let active = true
        const loadCovers = async () => {
            try {
                const mine = (await api.get('/api/users/me/reviews')).data
                    .filter((review) => review.songImageUrl && review.rating > 0)
                    .slice(0, MAX_COVERS)
                    .map((review) => ({ key: review.id, src: review.songImageUrl, rating: review.rating }))
                if (mine.length > 0) return mine
                const popular = (await api.get(`/api/songs/popular?size=${MAX_COVERS}`)).data.content
                return popular.filter((song) => song.imageUrl).map((song) => ({ key: song.id, src: song.imageUrl, rating: 0 }))
            } catch (error) {
                logError('미리보기 표지를 불러오지 못했습니다.', error)
                return []
            }
        }
        const loadPosts = async () => {
            try {
                return (await api.get('/api/board?size=2&sort=createdAt,desc')).data.content || []
            } catch (error) {
                logError('최근 글을 불러오지 못했습니다.', error)
                return []
            }
        }
        Promise.all([loadCovers(), loadPosts()]).then(([nextCovers, nextPosts]) => {
            if (!active) return
            setCovers(nextCovers)
            setPosts(nextPosts)
        })
        return () => { active = false }
    }, [])

    return (
        <StepFrame
            title={`${SITE_NAME}에서 이런 기능도 이용할 수 있습니다`}
            description="곡 평가 외에도 다양한 기능을 이용할 수 있습니다."
        >
            <div className="space-y-4">
                <TourCard
                    preview={covers.length > 0 ? (
                        <ul className="flex gap-3">
                            {covers.map((cover) => (
                                <li key={cover.key} className="w-14 sm:w-16">
                                    <CoverArt src={cover.src.replace('100x100', '200x200')} alt="" className="w-full" />
                                    {cover.rating > 0 && <RatingStars value={cover.rating} className="mt-1" />}
                                </li>
                            ))}
                        </ul>
                    ) : <p className="text-sm text-mb-text-2">곡을 평가하면 여기에 표지가 쌓입니다.</p>}
                    title="곡 리뷰와 별점"
                    description="곡 상세에서 별점 분포와 다른 사람의 리뷰를 볼 수 있습니다."
                    linkLabel="음악 찾기"
                    to="/songs"
                    onLeave={onLeave}
                />
                <TourCard
                    preview={posts.length > 0 ? (
                        <ul className="w-full space-y-2">
                            {posts.map((post) => (
                                <li key={post.id} className="truncate rounded-lg border border-mb-border/80 bg-mb-surface px-3 py-2 text-body text-mb-text">{post.title}</li>
                            ))}
                        </ul>
                    ) : <p className="text-sm text-mb-text-2">아직 올라온 글이 없습니다.</p>}
                    title="커뮤니티"
                    description="곡을 첨부해 글을 쓰고 다른 리스너와 이야기를 나눌 수 있습니다."
                    linkLabel="커뮤니티"
                    to="/board"
                    onLeave={onLeave}
                />
                <TourCard
                    preview={(
                        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-mb-text" aria-hidden="true">
                            <span className="inline-flex items-center gap-2 rounded-lg border border-mb-border/80 bg-mb-surface px-3 py-2">
                                <Clock className="h-4 w-4 text-mb-accent" />
                                나중에 듣기
                            </span>
                            <span className="inline-flex items-center gap-2 rounded-lg border border-mb-border/80 bg-mb-surface px-3 py-2">
                                <ListMusic className="h-4 w-4 text-mb-accent" />
                                나만의 리스트
                            </span>
                        </div>
                    )}
                    title="나중에 듣기와 리스트"
                    description="기억해 둘 곡을 담아 두고 취향별 리스트로 묶어 프로필에 모아 둘 수 있습니다."
                    linkLabel="리스트 둘러보기"
                    to="/lists"
                    onLeave={onLeave}
                />
            </div>
        </StepFrame>
    )
}
