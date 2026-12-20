// 기능 탭 그림 자리. 코드를 기다리는 동안 같은 높이를 잡아 둠
export default function VisualSkeleton() {
    return <div aria-hidden="true" className="mb-tile h-[360px] w-full rounded-[28px] motion-safe:animate-pulse" />
}
