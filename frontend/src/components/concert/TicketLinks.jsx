import { ArrowUpRight } from 'lucide-react'

const hostOf = (url) => {
    try {
        return new URL(url).hostname.replace(/^www\./, '')
    } catch {
        return ''
    }
}

// 예매는 대행하지 않고 KOPIS가 준 예매처 주소로만 보냄
export default function TicketLinks({ links }) {
    if (!links?.length) {
        return <p className="rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-5 text-sm text-mb-text-2">KOPIS에 등록된 예매처가 없습니다.</p>
    }

    return (
        <>
            <ul className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                {links.map((link, index) => {
                    const host = hostOf(link.url)
                    return (
                        <li key={`${link.url}-${index}`}>
                            <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mb-ext flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold text-mb-text">{link.name || host || '예매처'}</span>
                                    {link.name && host && <span className="block truncate text-sm text-mb-text-2">{host}</span>}
                                </span>
                                <ArrowUpRight className="mb-ext-arrow h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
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
