import { useEffect, useState, useSyncExternalStore } from 'react'
import { isPageBusy, subscribeActivity } from '../utils/pageActivity'

const SHOW_DELAY_MS = 250

// 화면 내용을 받는 중인지. 금방 끝나는 로딩에서 표시가 깜빡이지 않도록 잠시 지난 뒤에만 참
export default function usePageBusy() {
    const busy = useSyncExternalStore(subscribeActivity, isPageBusy, () => false)
    const [shown, setShown] = useState(false)
    if (!busy && shown) setShown(false)

    useEffect(() => {
        if (!busy) return undefined
        const timer = window.setTimeout(() => setShown(true), SHOW_DELAY_MS)
        return () => window.clearTimeout(timer)
    }, [busy])

    return busy && shown
}
