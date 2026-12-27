import { Music } from 'lucide-react'
import { coverAt } from '../../utils/coverUrl'

// 휴대폰은 다섯 장이 줄 폭을 채우는 격자, md부터 네 장을 바짝 겹친 최대 132px 띠(.mb-fan)
const FAN = 'mb-fan [--fan-size:72px] [--fan-step:20px] [&>*:nth-child(n+6)]:hidden md:[&>*:nth-child(n+5)]:hidden'

// 리스트 앞 커버를 겹쳐 펼친 줄. 첫 장이 맨 위에 오도록 쌓고, 겹친 경계는 그림자 대신 바탕색 외곽선으로 구분.
// 줄(group)에 올리면 장마다 2px씩 벌어짐(Kibo UI 아바타 스택의 hover 펼침을 커버에 적용). 더 벌리면 넷째 장이 옆 제목에 붙음
export default function CoverFan({ covers = [] }) {
    if (covers.length === 0) {
        return (
            <div aria-hidden="true" className={FAN}>
                <span className="mb-fan-item flex items-center justify-center bg-mb-surface-2 text-mb-text-2">
                    <Music className="h-6 w-6" />
                </span>
            </div>
        )
    }
    return (
        <div aria-hidden="true" className={FAN}>
            {covers.map((cover, index) => (
                <img
                    key={`${cover}-${index}`}
                    src={coverAt(cover, 200)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    style={{ '--fan-i': index, zIndex: covers.length - index }}
                    className="mb-fan-item bg-mb-surface-2 object-cover"
                />
            ))}
        </div>
    )
}
