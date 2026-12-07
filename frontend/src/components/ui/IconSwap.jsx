// 두 아이콘을 겹쳐 두고 done이 바뀌면 앞 아이콘은 줄며 돌아 빠지고 뒤 아이콘은 튀어 들어온다.
export default function IconSwap({ from, to, done, className = 'h-4 w-4' }) {
    const From = from
    const To = to
    return (
        <span className="mb-icon-swap relative inline-flex" data-done={done || undefined} aria-hidden="true">
            <From className={`mb-icon-swap-from ${className}`} />
            <To className={`mb-icon-swap-to absolute inset-0 ${className}`} />
        </span>
    )
}
