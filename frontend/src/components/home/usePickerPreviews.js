import { useEffect, useMemo, useRef } from 'react'
import { usePlayer } from '../../context/playerState'
import useSongPreview from '../artist/useSongPreview'
import useRatePreviews from '../onboarding/useRatePreviews'

// 하단 재생 막대는 창에 가려 누를 수 없으므로 디깅처럼 막대 없이 재생
const IN_DIALOG = { hideBar: true }

// 주소를 아직 모르는(undefined) 곡만 묶어서 조회(곡 번호 → 주소). null은 미리듣기가 없다고 확인된 곡.
// 목록 배열은 그릴 때마다 새로 생기므로 곡 번호가 달라질 때만 다시 조회
export function useMissingPreviews(options) {
    const ids = [...new Set(options
        .filter((option) => option.kind === 'song' && option.itunesId && option.previewUrl === undefined)
        .map((option) => Number(option.itunesId)))].join(',')
    const songs = useMemo(() => ids.split(',').filter(Boolean).map((id) => ({ trackId: Number(id) })), [ids])
    return useRatePreviews(songs, { background: true })
}

// 평가할 곡·앨범 찾기 창의 미리듣기. 보이는 곡을 순서대로 이어 들음.
// 여기서 켠 소리는 멈출 단추가 있는 동안만 나도록 목록(listKey)이 바뀌거나 창이 사라지면 정지. 창을 열기 전부터 듣던 곡은 유지
export function usePickerPreviews(options, previewUrls, listKey) {
    const player = usePlayer()
    const { stopHidden } = player
    const startedRef = useRef(false)
    const trackOf = (option) => ({
        itunesTrackId: option.itunesId,
        title: option.title,
        artist: option.artist,
        imageUrl: option.cover,
        previewUrl: option.kind === 'song' ? option.previewUrl ?? previewUrls[option.itunesId] : null,
    })
    const tracks = options.map(trackOf).filter((track) => track.previewUrl)
    const previewOf = useSongPreview(tracks, IN_DIALOG)

    useEffect(() => () => {
        if (!startedRef.current) return
        startedRef.current = false
        stopHidden()
    }, [listKey, stopHidden])

    return {
        available: tracks.length > 0,
        // 재생 막대가 없어 실패도 창 안에서 알림
        error: tracks.some((track) => player.isCurrent(track.itunesTrackId)) ? player.error : '',
        previewOf: (option) => {
            const preview = previewOf(trackOf(option))
            return preview && {
                ...preview,
                toggle: () => {
                    if (!preview.loaded) startedRef.current = true
                    preview.toggle()
                },
            }
        },
    }
}
