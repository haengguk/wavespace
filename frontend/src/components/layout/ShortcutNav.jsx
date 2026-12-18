import { Link } from 'react-router-dom'
import { chipClass } from '../ui/chipClass'

// 상단 메뉴가 햄버거 안에 접히는 폭(1024px 미만)에서 화면 위쪽에 두는 바로가기 한 줄
export default function ShortcutNav({ label, items, className = '' }) {
    return (
        <nav aria-label={label} className={`flex flex-wrap gap-x-1.5 gap-y-2 lg:hidden ${className}`}>
            {items.map(({ to, label: name }) => <Link key={to} to={to} className={chipClass(false)}>{name}</Link>)}
        </nav>
    )
}
