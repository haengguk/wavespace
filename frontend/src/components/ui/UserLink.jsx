import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/authState'
import { WITHDRAWN_NAME } from '../../utils/userName'
import UserPreview from './UserPreview'

const OPEN_DELAY = 400
const CLOSE_DELAY = 150

// 미리보기는 한 번에 하나만 열어 두기 위해 열려 있는 카드의 닫기 함수를 기억한다.
let closeActive = null

// 본인은 내 프로필로, 탈퇴했거나 번호가 없는 작성자는 링크 없이 그린다.
// 마우스를 올리거나 키보드로 포커스하면 미리보기 카드를 연다. 터치는 열지 않고 바로 이동한다.
// 대화상자 안에서는 카드가 최상위 레이어 뒤에 가려지므로 preview={false}로 끈다.
// decorative는 바로 옆 이름 링크와 같은 곳으로 가는 아바타용. 이름 없는 중복 링크가 되지 않도록 탭 순서와 보조기기에서 제외.
// 아바타 아래에 글자 줄 높이가 남으면 가운데 정렬에서 이름보다 위로 떠 보여 상자를 아바타 크기에 맞춤
export default function UserLink({ userId, username, className = '', preview = true, decorative = false, children }) {
    const { user } = useAuth()
    const anchorRef = useRef(null)
    const openTimer = useRef(0)
    const closeTimer = useRef(0)
    const overRef = useRef(false)
    const [open, setOpen] = useState(false)

    const clearTimers = useCallback(() => {
        window.clearTimeout(openTimer.current)
        window.clearTimeout(closeTimer.current)
    }, [])

    const close = useCallback(() => {
        clearTimers()
        setOpen(false)
    }, [clearTimers])

    const show = useCallback(() => {
        if (closeActive && closeActive !== close) closeActive()
        closeActive = close
        setOpen(true)
    }, [close])

    useEffect(() => () => {
        clearTimers()
        if (closeActive === close) closeActive = null
    }, [clearTimers, close])

    useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => { if (event.key === 'Escape') close() }
        window.addEventListener('keydown', onKeyDown)
        window.addEventListener('scroll', close, true)
        return () => {
            window.removeEventListener('keydown', onKeyDown)
            window.removeEventListener('scroll', close, true)
        }
    }, [open, close])

    const boxClass = decorative ? `flex ${className}` : className

    if (!userId || !username || username === WITHDRAWN_NAME) {
        return <span className={boxClass}>{children}</span>
    }

    const to = user?.username === username ? '/profile' : `/users/${userId}`

    const handleEnter = (event) => {
        if (event.pointerType && event.pointerType !== 'mouse') return
        overRef.current = true
        window.clearTimeout(closeTimer.current)
        if (open) return
        window.clearTimeout(openTimer.current)
        openTimer.current = window.setTimeout(show, OPEN_DELAY)
    }

    const handleLeave = (event) => {
        if (event.pointerType && event.pointerType !== 'mouse') return
        overRef.current = false
        window.clearTimeout(openTimer.current)
        window.clearTimeout(closeTimer.current)
        closeTimer.current = window.setTimeout(close, CLOSE_DELAY)
    }

    const handleFocus = (event) => {
        if (!event.target.matches(':focus-visible')) return
        clearTimers()
        show()
    }

    const handleBlur = () => {
        if (overRef.current) return
        window.clearTimeout(closeTimer.current)
        closeTimer.current = window.setTimeout(close, CLOSE_DELAY)
    }

    return (
        <>
            <Link
                ref={anchorRef}
                to={to}
                tabIndex={decorative ? -1 : undefined}
                aria-hidden={decorative || undefined}
                className={`rounded ${boxClass}`}
                onPointerEnter={preview ? handleEnter : undefined}
                onPointerLeave={preview ? handleLeave : undefined}
                onFocus={preview ? handleFocus : undefined}
                onBlur={preview ? handleBlur : undefined}
                onClick={close}
            >
                {children}
            </Link>
            {open && preview && (
                <UserPreview
                    anchorRef={anchorRef}
                    userId={userId}
                    username={username}
                    to={to}
                    onPointerEnter={handleEnter}
                    onPointerLeave={handleLeave}
                />
            )}
        </>
    )
}
