// 계정 설정 화면의 한 칸. 768px 이상은 왼쪽에 제목·설명, 오른쪽에 입력. 칸 사이는 위 헤어라인, 상자 없음
export default function SettingsSection({ id, title, description, danger = false, children }) {
    const headingId = `${id}-title`
    return (
        <section id={id} aria-labelledby={headingId} className="grid grid-cols-1 gap-x-12 gap-y-5 border-t border-mb-border py-8 first:border-t-0 md:grid-cols-[220px_minmax(0,1fr)] md:py-10">
            <div>
                <h2 id={headingId} className={`text-lead font-semibold leading-snug ${danger ? 'text-mb-danger' : 'text-mb-text'}`}>{title}</h2>
                {description && <p className="mt-1.5 text-sm leading-relaxed text-mb-text-2">{description}</p>}
            </div>
            <div className="min-w-0">{children}</div>
        </section>
    )
}
