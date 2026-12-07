import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'

// 내비 검색과 같은 경로로 보낸다.
export default function HeroSearch({ className = '' }) {
    const navigate = useNavigate()
    const [query, setQuery] = useState('')

    const onSubmit = (event) => {
        event.preventDefault()
        const trimmed = query.trim()
        if (trimmed) navigate(`/songs?q=${encodeURIComponent(trimmed)}&type=song`)
    }

    return (
        <form role="search" aria-label="곡 검색" onSubmit={onSubmit} className={`relative ${className}`}>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
            <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="곡이나 아티스트 이름"
                aria-label="곡이나 아티스트 이름"
                className="h-[52px] w-full rounded-lg border border-mb-input-border bg-mb-surface pl-12 pr-4 text-base text-mb-text placeholder:text-mb-text-2"
            />
        </form>
    )
}
