import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import LikeIcon from './LikeIcon'

// items: [{ key, label, onClick, to, disabled, active, danger, leading }]
// leading: 활성 체크 대신 라벨 앞에 둘 노드
export default function ActionList({ items, className = '' }) {
    return (
        <ul className={`divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface ${className}`}>
            {items.map((item) => {
                const tone = item.active ? 'text-mb-accent-text' : item.danger ? 'text-mb-danger' : 'text-mb-text'
                const classes = `flex min-h-12 w-full items-center justify-center px-4 text-body font-medium mb-press transition-colors focus-visible:outline-offset-[-2px] hover:bg-mb-surface-2 disabled:cursor-not-allowed disabled:text-mb-text-2 disabled:hover:bg-transparent ${tone}`
                return (
                    <li key={item.key}>
                        {item.to ? (
                            <Link to={item.to} className={classes}>
                                {item.leading && <span className="mr-1.5">{item.leading}</span>}
                                <span>{item.label}</span>
                            </Link>
                        ) : (
                            <button
                                type="button"
                                onClick={item.onClick}
                                disabled={item.disabled}
                                aria-pressed={item.active}
                                className={classes}
                            >
                                {item.leading ? (
                                    <span className="mr-1.5">{item.leading}</span>
                                ) : (
                                    <span className={item.active ? 'mr-1.5' : ''}>
                                        <LikeIcon icon={Check} liked={item.active} hideWhenOff className="h-4 w-4" />
                                    </span>
                                )}
                                {/* flex 항목은 앞뒤 공백이 접히므로 라벨을 하나의 요소로 묶음 */}
                                <span>{item.label}</span>
                            </button>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}
