import { useMemo } from 'react'
import { SITE_NAME } from '../brand'
import { useApiData } from './useApiData'

const RECOMMENDED = { title: `${SITE_NAME} 추천 곡`, to: undefined }
const POPULAR = { title: '인기 곡', to: '/rankings?type=SONG&sort=popular' }

// 홈·커뮤니티·리뷰·검색 창이 함께 쓰는 곡 목록. 서버가 직접 고른 추천 곡과 회원 평가로 뽑은 인기 곡 중 한 종류만 주므로 제목도 그에 맞춤.
// 모두 보기는 회원 평가 순위라 인기 곡일 때만. size가 없으면 요청하지 않음
export default function useFeaturedSongs(size) {
    const { data, state } = useApiData(size ? `/api/songs/featured?size=${size}` : null)
    return useMemo(() => ({
        state,
        songs: (data?.songs ?? []).filter((song) => song.itunesTrackId),
        ...(data?.kind === 'POPULAR' ? POPULAR : RECOMMENDED),
    }), [data, state])
}
