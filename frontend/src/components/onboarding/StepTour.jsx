import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Heart } from 'lucide-react'
import api from '../../api/axios'
import { Card, CoverArt, RatingStars } from '../ui'
import { SITE_NAME } from '../../brand'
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
                console.error('미리보기 표지를 불러오지 못했습니다.', error)
                return []
            }
        }
        const loadPosts = async () => {
            try {
                return (await api.get('/api/board?size=2&sort=createdAt,desc')).data.content || []
            } catch (error) {
                console.error('최근 글을 불러오지 못했습니다.', error)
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
            title={`${SITE_NAME}에서 이런 것도 할 수 있어요`}
            description="곡을 평가하는 것 말고도 즐길 거리가 더 있어요."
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
                    ) : <p className="text-sm text-mb-text-2">곡을 평가하면 여기에 표지가 쌓여요.</p>}
                    title="곡 리뷰와 별점"
                    description="곡 상세에서 별점 분포와 다른 사람의 감상을 볼 수 있어요."
                    linkLabel="곡 찾기"
                    to="/songs"
                    onLeave={onLeave}
                />
                <TourCard
                    preview={posts.length > 0 ? (
                        <ul className="w-full space-y-2">
                            {posts.map((post) => (
                                <li key={post.id} className="truncate rounded-lg bg-mb-surface px-3 py-2 text-body text-mb-text">{post.title}</li>
                            ))}
                        </ul>
                    ) : <p className="text-sm text-mb-text-2">아직 올라온 글이 없어요.</p>}
                    title="커뮤니티"
                    description="곡을 첨부해 글을 쓰고 다른 리스너와 이야기를 나눠요."
                    linkLabel="커뮤니티"
                    to="/board"
                    onLeave={onLeave}
                />
                <TourCard
                    preview={(
                        <div className="flex items-center gap-6 text-mb-text" aria-hidden="true">
                            <span className="inline-flex items-center gap-2 text-lg font-semibold"><Heart className="h-6 w-6 text-mb-accent" />128</span>
                            <span className="inline-flex items-center gap-2 text-lg font-semibold"><Bookmark className="h-6 w-6 text-mb-accent" />42</span>
                        </div>
                    )}
                    title="좋아요와 즐겨찾기"
                    description="마음에 드는 곡과 리뷰를 모아 프로필에서 다시 볼 수 있어요."
                    linkLabel="내 프로필"
                    to="/profile"
                    onLeave={onLeave}
                />
            </div>
        </StepFrame>
    )
}
