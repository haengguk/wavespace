import { useSearchParams } from 'react-router-dom'
import { DEFAULT_RANGE, parseRange } from '../utils/adminStats'

// 관리 통계 탭의 기간(?range=). 기본 기간은 주소에서 빼서 공유 주소를 짧게 유지
export default function useAdminRange() {
    const [params, setParams] = useSearchParams()
    const range = parseRange(params.get('range'))
    const changeRange = (next) => {
        const nextParams = new URLSearchParams(params)
        if (next === DEFAULT_RANGE) nextParams.delete('range')
        else nextParams.set('range', next)
        setParams(nextParams)
    }
    return [range, changeRange]
}
