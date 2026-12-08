import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'

// 내비 검색과 같은 경로로 보냄. 마우스·모바일 모두 바로 실행할 수 있도록 제출 단추 포함
export default function HeroSearch({ className = '' }) {
    const navigate = useNavigate()
    const [query, setQuery] = useState('')

    const onSubmit = (event) => {
        event.preventDefault()
        const trimmed = query.trim()
        if (trimmed) navigate(`/songs?q=${encodeURIComponent(trimmed)}&type=song`)
    }

    return (
        <form
            role="search"
            aria-label="곡 검색"
            onSubmit={onSubmit}
            className={`flex h-[52px] items-center rounded-lg border border-mb-input-border bg-mb-surface pl-4 pr-1.5 transition-colors focus-within:border-mb-accent focus-within:ring-2 focus-within:ring-mb-accent-soft ${className}`}
        >
            <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
            <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="곡, 앨범 또는 아티스트 검색"
                aria-label="곡이나 아티스트 이름"
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-base text-mb-text placeholder:text-mb-text-2 focus:outline-none"
            />
            <button
                type="submit"
                className="mb-press inline-flex h-11 shrink-0 items-center justify-center rounded-md bg-mb-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-mb-accent-hover"
            >
                검색
            </button>
        </form>
    )
}
