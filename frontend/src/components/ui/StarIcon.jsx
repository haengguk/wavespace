import { Star } from 'lucide-react'

// fill: 0(빈 별) · 0.5(반 별) · 1(꽉 찬 별). 반 별은 채운 별의 왼쪽 절반만 빈 별 위에 겹침.
// 헤어라인 면만으로는 흰 바탕 대비 1.3:1이라 빈 별 외곽선은 3:1을 넘는 필드 보더 색
export default function StarIcon({
    fill = 0,
    className = '',
    style,
    emptyClassName = 'fill-mb-border text-mb-input-border',
    delay = 0,
}) {
    return (
        <span className={`relative inline-block shrink-0 ${className}`} style={style} aria-hidden="true">
            <Star className={`block h-full w-full ${emptyClassName}`} />
            <Star
                className="absolute inset-0 h-full w-full fill-mb-star text-mb-star-edge transition-[clip-path] duration-100"
                style={{ clipPath: `inset(0 ${100 - fill * 100}% 0 0)`, transitionDelay: `${delay}ms` }}
            />
        </span>
    )
}
