import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { FIELD_CLASS, SOFT_FIELD_CLASS } from './fieldClass'

// 비밀번호 입력칸과 보기 단추. 입력칸 속성(id·autoComplete·aria-*·이벤트)은 그대로 input에 전달.
// 단추 이름은 고정하고 상태는 aria-pressed로만 알림(전환 단추의 이름이 바뀌면 상태가 두 번 뒤집혀 읽힘).
// 한 화면에 칸이 둘이면 revealLabel로 단추를 구별. Edge 기본 보기 단추는 이 단추와 겹치므로 숨김.
// soft: 작성·편집 화면의 회색 면 입력칸 모양
export default function PasswordInput({ className = '', revealLabel = '비밀번호 보기', soft = false, ...inputProps }) {
    const [visible, setVisible] = useState(false)
    const Icon = visible ? EyeOff : Eye

    return (
        <div className={`relative ${className}`}>
            <input
                {...inputProps}
                type={visible ? 'text' : 'password'}
                className={`h-11 pr-11 [&::-ms-reveal]:hidden ${soft ? `${SOFT_FIELD_CLASS} disabled:cursor-not-allowed` : FIELD_CLASS}`}
            />
            <button
                type="button"
                aria-label={revealLabel}
                aria-pressed={visible}
                disabled={inputProps.disabled}
                // 입력 중 초점·커서를 칸에 남겨 둠. 칸을 벗어난 것으로 보고 오류를 먼저 띄우지 않도록 방지
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setVisible((prev) => !prev)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-mb-text-2 transition-colors hover:text-mb-text focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:hover:text-mb-text-2"
            >
                <Icon className="h-5 w-5" aria-hidden="true" />
            </button>
        </div>
    )
}
