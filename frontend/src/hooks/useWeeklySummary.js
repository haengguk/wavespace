import { useEffect, useState } from 'react'
import { prepareWeeklySummary } from '../api/dig'
import { logError } from '../utils/logError'
import { useApiData } from './useApiData'

const SUMMARY_URL = '/api/dig/weekly/summary'
const TRIED_PREFIX = 'mb-weekly-prepare-tried:'
const NONE = { status: 'NONE' }

// 같은 회원의 준비 요청은 화면을 다시 그려도 한 번만(개발 모드의 효과 두 번 실행 포함)
const inFlight = new Map()

const prepareOnce = (userId) => {
    if (!inFlight.has(userId)) {
        inFlight.set(userId, prepareWeeklySummary().finally(() => inFlight.delete(userId)))
    }
    return inFlight.get(userId)
}

// 후보가 모자라 못 만든 회원이 홈을 열 때마다 다시 고르지 않도록 이 탭에서는 한 번만 시도
const wasTried = (userId) => {
    try {
        return sessionStorage.getItem(TRIED_PREFIX + userId) === '1'
    } catch {
        return false
    }
}

const markTried = (userId) => {
    try {
        sessionStorage.setItem(TRIED_PREFIX + userId, '1')
    } catch {
        // 저장하지 못하면 다음 방문에 한 번 더 시도
    }
}

// 홈 머리의 이번 주 디깅 요약. 배치가 아직 묶음을 만들지 않은 회원(NONE)은 이번 주 탭을 열지 않아도
// 여기서 한 번 준비해 다음 곡 커버가 머리 색이 되도록 함. 준비하는 동안은 불러오는 중으로 두어
// 머리가 인기 곡 색으로 먼저 칠해졌다가 바뀌지 않게 함
export default function useWeeklySummary(userId) {
    const summary = useApiData(SUMMARY_URL)
    const [prepared, setPrepared] = useState(null)
    const needsPrepare = summary.state === 'ready' && summary.data?.status === 'NONE'
        && userId != null && !wasTried(userId)

    useEffect(() => {
        if (!needsPrepare) return undefined
        let active = true
        prepareOnce(userId)
            .then((data) => {
                if (data?.status === 'NONE') markTried(userId)
                if (active) setPrepared(data ?? NONE)
            })
            .catch((error) => {
                logError('이번 주 디깅을 준비하지 못했습니다.', error)
                markTried(userId)
                if (active) setPrepared(NONE)
            })
        return () => { active = false }
    }, [needsPrepare, userId])

    if (prepared) return { ...summary, data: prepared }
    if (needsPrepare) return { ...summary, state: 'loading' }
    return summary
}
