import { useEffect, useRef, useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { IconSwap, SwapText } from '../ui'
import { REACTION, REACTION_PILL, REACTION_PILL_IDLE } from './reactionClass'

// 현재 주소를 복사하고 2초 동안 "복사됨"으로 바뀜. 실패하면 토스트로 알림. pill은 채운 알약
export default function CopyLinkButton({ pill = false }) {
    const toast = useToast()
    const [copied, setCopied] = useState(false)
    const timerRef = useRef(null)
    useEffect(() => () => window.clearTimeout(timerRef.current), [])

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setCopied(true)
            window.clearTimeout(timerRef.current)
            timerRef.current = window.setTimeout(() => setCopied(false), 2000)
        } catch (error) {
            logError('Copy failed', error)
            toast('링크를 복사하지 못했습니다. 주소창의 링크를 직접 복사해 주세요.', { tone: 'error' })
        }
    }

    return (
        <>
            <button type="button" onClick={copy} className={pill ? `${REACTION_PILL} ${REACTION_PILL_IDLE}` : `${REACTION} text-mb-text-2`}>
                <IconSwap from={Link2} to={Check} done={copied} />
                <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>
            </button>
            <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
        </>
    )
}
