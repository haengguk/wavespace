// 기능 탭 그림 자리. 코드나 순위 응답을 기다리는 동안 같은 높이를 잡아 둠
export default function VisualSkeleton() {
    return <div aria-hidden="true" className="mb-tile h-[360px] w-full rounded-[28px] motion-safe:animate-pulse" />
}
