import { Music } from 'lucide-react'

const SIZES = {
    // 모바일은 7장(360px 카드 폭에 맞게 34px 간격), sm 이상은 10장까지. 장 사이 간격(step)만큼만 보이고 나머지는 앞 장 뒤로 겹침
    md: 'mb-fan h-[72px] [--fan-size:72px] [--fan-step:34px] sm:h-[88px] sm:[--fan-size:88px] sm:[--fan-step:52px] [&>*:nth-child(n+8)]:hidden sm:[&>*:nth-child(n+8)]:block',
    sm: 'mb-fan h-16 [--fan-size:64px] [--fan-step:36px] [&>*:nth-child(n+8)]:hidden',
}

// 리스트 앞 커버를 겹쳐 펼친 줄. 첫 장이 맨 위에 오도록 쌓고, 겹친 경계는 그림자 대신 바탕색 외곽선으로 구분.
// 카드(group)에 올리면 장마다 조금씩 벌어짐(Kibo UI 아바타 스택의 hover 펼침을 커버에 적용)
export default function CoverFan({ covers = [], size = 'md' }) {
    if (covers.length === 0) {
        return (
            <div aria-hidden="true" className={SIZES[size]}>
                <span className="mb-fan-item flex items-center justify-center bg-mb-surface-2 text-mb-text-2">
                    <Music className="h-6 w-6" />
                </span>
            </div>
        )
    }
    return (
        <div aria-hidden="true" className={SIZES[size]}>
            {covers.map((cover, index) => (
                <img
                    key={`${cover}-${index}`}
                    src={cover.replace('100x100', '200x200')}
                    alt=""
                    loading="lazy"
                    style={{ '--fan-i': index, zIndex: covers.length - index }}
                    className="mb-fan-item bg-mb-surface-2 object-cover"
                />
            ))}
        </div>
    )
}
