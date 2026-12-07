import { Fragment, lazy } from 'react'
import { useParams } from 'react-router-dom'

const NotFoundPage = lazy(() => import('../../pages/NotFoundPage'))

// 숫자가 아닌 주소 조각(/songs/abc)은 화면을 열지 않고 404로 보냄
// remount: 같은 화면에서 다른 곡·앨범으로 넘어갈 때 이전 대상의 리뷰·평점이 남지 않도록 주소 조각 단위로 새로 마운트
export const NumericRoute = ({ param, remount = false, children }) => {
    const params = useParams()
    const value = params[param] ?? ''
    if (!/^\d+$/.test(value)) return <NotFoundPage />
    return remount ? <Fragment key={value}>{children}</Fragment> : children
}

// 공연 ID(PF + 숫자)처럼 숫자만이 아닌 주소 조각은 정규식으로 검사. 다른 공연으로 넘어가면 새로 마운트
export const PatternRoute = ({ param, pattern, children }) => {
    const params = useParams()
    const value = params[param] ?? ''
    if (!pattern.test(value)) return <NotFoundPage />
    return <Fragment key={value}>{children}</Fragment>
}
