import { useEffect } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import useNearViewport from '../../hooks/useNearViewport'
import { logError } from '../../utils/logError'
import { SectionHeader } from '../ui'
import SongVideo from './SongVideo'

// 곡 화면의 '연결된 영상'. YouTube 검색은 하루 횟수가 정해져 있어 이 자리가 화면에 가까워진 뒤에만 검색.
// 찾은 영상은 곡 화면이 들고 있어(onFound) 리뷰 화면을 다녀와도 다시 찾지 않음. 영상이 없거나 못 찾으면 빈자리 없이 숨김
export default function LinkedVideo({ artist, title, videoId, onFound }) {
    // 리뷰 없는 곡은 넓은 화면에서 이 자리가 첫 화면 바로 아래(약 220px)라, 열자마자 검색하지 않도록 기본 여유보다 좁게
    const [ref, near] = useNearViewport({ lazy: !videoId, rootMargin: '200px 0px' })
    const waiting = near && !videoId && Boolean(artist && title)

    useEffect(() => {
        if (!waiting) return undefined
        const controller = new AbortController()

        const search = async () => {
            try {
                const term = encodeURIComponent(`${artist} ${title} official audio`)
                const { data } = await api.get(`/api/music/youtube-video?term=${term}`, { background: true, signal: controller.signal })
                if (!controller.signal.aborted && data?.videoId) onFound(data.videoId)
            } catch (error) {
                if (!isCanceled(error, controller.signal)) logError('Failed to fetch YouTube video ID', error)
            }
        }

        search()

        return () => controller.abort()
    }, [waiting, artist, title, onFound])

    return (
        <div ref={ref}>
            {videoId && (
                <section className="mt-12 md:mt-14">
                    <SectionHeader title="연결된 영상" />
                    <SongVideo key={videoId} videoId={videoId} title={title} />
                </section>
            )}
        </div>
    )
}
