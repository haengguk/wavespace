// 재생 중인 곡 표시. 로고와 같은 파형 막대 세 개가 소리에 맞춰 오르내림(움직임 줄이기 설정이면 정지)
export default function NowPlayingBars({ className = '' }) {
    return (
        <span aria-hidden="true" className={`mb-eq inline-flex h-3.5 items-end gap-[2px] ${className}`}>
            <i />
            <i />
            <i />
        </span>
    )
}
