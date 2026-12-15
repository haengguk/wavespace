import { ArrowUpRight } from 'lucide-react'
import { KOPIS_ATTRIBUTION, KOPIS_URL } from '../../utils/concert'

// KOPIS 이용 조건의 출처 표기. 빠지면 서비스 중단 사유라 목록·상세·푸터 모두에 둠
export function KopisCredit({ text = KOPIS_ATTRIBUTION, className = '' }) {
    return (
        <p className={`text-sm text-mb-text-2 ${className}`}>
            {/* 문장이 줄바꿈되어도 화살표가 마지막 글자 옆에 붙도록 인라인 블록. 위아래 12px로 눌림 높이 44px, 같은 크기 음수 여백으로 줄 높이 유지 */}
            <a href={KOPIS_URL} target="_blank" rel="noopener noreferrer" className="mb-ext -my-3 inline-block rounded py-3 hover:text-mb-text hover:underline">
                {text}
                <ArrowUpRight className="mb-ext-arrow ml-0.5 inline-block h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
            </a>
        </p>
    )
}

// setlist.fm API 약관이 응답 url 링크를 요구. nofollow 없이 noopener만
export function SetlistFmCredit({ url, artistName, label, className = '' }) {
    return (
        <a href={url} target="_blank" rel="noopener" className={`mb-ext relative inline-flex min-h-6 items-center gap-0.5 rounded text-sm text-mb-text-2 before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:text-mb-text hover:underline ${className}`}>
            {label ?? (artistName ? `${artistName} setlist on setlist.fm` : 'setlist.fm')}
            <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
    )
}
