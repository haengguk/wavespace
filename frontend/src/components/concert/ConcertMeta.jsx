// 안내 문장은 KOPIS 원문이라 길고 줄바꿈이 섞임. InfoGrid의 오른쪽 정렬 대신 라벨 열 + 왼쪽 정렬 본문
export default function ConcertMeta({ items }) {
    const visible = items.filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
    if (visible.length === 0) return null

    return (
        <dl className="divide-y divide-mb-border">
            {visible.map((item) => (
                <div key={item.label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 py-3 first:pt-0 last:pb-0 sm:grid-cols-[7rem_minmax(0,1fr)]">
                    <dt className="font-semibold text-mb-text">{item.label}</dt>
                    <dd className="whitespace-pre-line break-words text-mb-text-2">{item.value}</dd>
                </div>
            ))}
        </dl>
    )
}
