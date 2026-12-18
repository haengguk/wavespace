import { useEffect, useRef } from 'react'
import { focusButton, focusHeading } from '../../utils/viewFocus'

// 곡·앨범 상세에서 첫 화면과 리뷰 화면을 오가면 누른 단추가 사라지므로, 열 때는 리뷰 제목에,
// 닫을 때는 열었던 단추에 초점. 열었던 단추가 없으면 첫 제목. 주소로 바로 들어온 첫 화면은 그대로 둠.
// 돌려주는 함수에는 리뷰 화면을 연 단추의 이름(앞부분)을 넘김
export default function useReviewsFocus(view, bodyStartRef) {
    const lastViewRef = useRef(view)
    const openerRef = useRef('')

    useEffect(() => {
        if (lastViewRef.current === view) return
        lastViewRef.current = view
        const body = bodyStartRef.current?.parentElement
        if (!body) return
        if (view === 'home' && openerRef.current && focusButton(body, openerRef.current)) return
        focusHeading(body.querySelector('h2'))
    }, [view, bodyStartRef])

    return (name) => { openerRef.current = name }
}
