import { Fragment } from 'react'

// '1997 · 4:24 · 얼터너티브/인디'처럼 이어지는 머리 정보. 줄은 항목 사이에서만 바뀌고 장르의 '/' 뒤에서는 꺾이지 않음
export default function MetaParts({ parts }) {
    return parts.filter(Boolean).map((part, index) => (
        <Fragment key={part}>
            {index > 0 && ' · '}
            <span className="whitespace-nowrap">{part}</span>
        </Fragment>
    ))
}
