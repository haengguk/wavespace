import { Link } from 'react-router-dom'

// 약관류 화면의 공통 틀. 제목과 시행일 아래에 조항을 순서대로 놓는다.
export default function LegalLayout({ title, effectiveDate, children }) {
    return (
        <div className="mx-auto max-w-[760px] px-5 pb-16 pt-8 md:px-6">
            <h1 className="text-3xl font-extrabold text-mb-text">{title}</h1>
            <p className="mt-2 text-sm text-mb-text-2">시행일: {effectiveDate}</p>
            <div className="mt-8 grid gap-8 text-body leading-relaxed text-mb-text">{children}</div>
            {/* 44px 눌림 영역이 글자 위아래로 12px, 앞쪽으로 4px 넓어진 만큼 여백을 당겨 글자 위치는 그대로 */}
            <p className="mt-9 text-sm text-mb-text-2">
                <Link to="/privacy" className="-ml-1 inline-flex min-h-11 items-center rounded px-1 underline hover:text-mb-text">개인정보처리방침</Link>
                {' · '}
                <Link to="/terms" className="inline-flex min-h-11 items-center rounded px-1 underline hover:text-mb-text">이용약관</Link>
            </p>
        </div>
    )
}

export function LegalSection({ title, children }) {
    return (
        <section>
            <h2 className="text-xl font-semibold text-mb-text">{title}</h2>
            {/* 긴 조항 문단의 마지막 줄에 단어 하나만 남지 않도록 줄 나눔 균형. 긴 메일·웹 주소는 좁은 폭에서 화면을 넘기지 않게 중간에서도 줄바꿈 */}
            <div className="mt-2 grid gap-2 text-pretty text-mb-text-2 [overflow-wrap:anywhere]">{children}</div>
        </section>
    )
}
