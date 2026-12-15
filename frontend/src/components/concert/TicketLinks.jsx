import { ArrowUpRight } from 'lucide-react'
import { ROW_LINE } from '../ui/rowClass'

const hostOf = (url) => {
    try {
        return new URL(url).hostname.replace(/^www\./, '')
    } catch {
        return ''
    }
}

// 예매는 대행하지 않고 KOPIS가 준 예매처 주소로만 보냄. 예매처가 여럿이어도 무게가 같아 줄마다 검정 알약
export default function TicketLinks({ links }) {
    if (!links?.length) {
        return <p className="text-body text-mb-text-2">아직 등록된 예매처가 없습니다.</p>
    }

    return (
        <>
            <ul>
                {links.map((link, index) => {
                    const host = hostOf(link.url)
                    return (
                        <li key={`${link.url}-${index}`} className={ROW_LINE}>
                            <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mb-ext -mx-2 flex min-h-16 items-center gap-4 rounded-[10px] px-2 py-2.5 focus-visible:outline-offset-[-2px]"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-title font-semibold text-mb-text">{link.name || host || '예매처'}</span>
                                    {link.name && host && <span className="block truncate text-sm text-mb-text-2">{host}</span>}
                                </span>
                                <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-mb-accent pl-3.5 pr-3 text-title font-semibold text-mb-accent-ink">
                                    예매
                                    <ArrowUpRight className="mb-ext-arrow h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="sr-only">(새 창)</span>
                            </a>
                        </li>
                    )
                })}
            </ul>
            <p className="mt-3 text-sm text-mb-text-2">공연 정보는 바뀔 수 있으니 예매처에서 다시 확인하세요.</p>
        </>
    )
}
