import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import useRememberedCover, { NO_COVER } from '../../hooks/useRememberedCover'
import { logError } from '../../utils/logError'

export const SLOT_COUNT = 4

const emptySlots = () => Array.from({ length: SLOT_COUNT }, () => null)

// 서버 응답은 칸 번호(1~4)가 붙은 목록이고, 화면은 칸 순서 배열
export const toSlots = (picks) => {
    const slots = emptySlots()
    picks.forEach((pick) => {
        if (pick.position >= 1 && pick.position <= SLOT_COUNT) slots[pick.position - 1] = pick
    })
    return slots
}

// 최애 네 칸. 첫 최애의 커버가 프로필 머리 색이 되므로 화면 맨 위에서 불러 머리와 최애 구역이 함께 씀
export default function useProfilePicks(userId) {
    const [slots, setSlots] = useState(emptySlots)
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        if (!userId) return undefined
        const controller = new AbortController()
        api.get(`/api/users/${userId}/picks`, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setSlots(toSlots(response.data))
                setState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('최애를 불러오지 못했습니다.', error)
                setState('error')
            })
        return () => controller.abort()
    }, [userId, retryKey])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    const cover = useRememberedCover(`mb-profile-cover:${userId}`, state === 'ready', slots.find(Boolean)?.imageUrl)

    return { slots, setSlots, state, retry, cover: cover === NO_COVER ? null : cover }
}
