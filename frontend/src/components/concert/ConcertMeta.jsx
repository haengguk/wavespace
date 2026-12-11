// 안내 문장은 KOPIS 원문이라 길고 줄바꿈이 섞임. InfoGrid의 오른쪽 정렬 대신 라벨 열 + 왼쪽 정렬 본문
export default function ConcertMeta({ items }) {
    return (
        <dl className="divide-y divide-mb-border border-y border-mb-border">
            {items.map((item) => (
                <div key={item.label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 py-3.5 text-body sm:grid-cols-[8rem_minmax(0,1fr)]">
                    <dt className="text-mb-text-2">{item.label}</dt>
                    <dd className="max-w-[60ch] whitespace-pre-line text-mb-text [overflow-wrap:anywhere]">{item.value}</dd>
                </div>
            ))}
        </dl>
    )
}
