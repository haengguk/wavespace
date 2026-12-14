import { coverAt } from './landingData'

// 커버 공용 테두리. img에 바로 단 안쪽 링은 그림 아래에 깔려 안 보이므로 그림 위에 링 층을 따로 얹음
export default function LandingCover({ src, px = 300, alt = '', eager = false, className = '', style }) {
    // Tailwind 출력 순서상 relative가 absolute를 이기므로 절대 배치를 넘겨받으면 relative 생략
    const position = /(^|\s)absolute(\s|$)/.test(className) ? '' : 'relative'
    return (
        <span className={`${position} block overflow-hidden bg-mb-surface-2 ${className}`} style={style}>
            {src && (
                <img
                    src={coverAt(src, px)}
                    alt={alt}
                    loading={eager ? 'eager' : 'lazy'}
                    decoding="async"
                    draggable={false}
                    className="block h-full w-full object-cover"
                />
            )}
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/[0.08]" />
        </span>
    )
}
