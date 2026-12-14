import { useRef } from 'react'
import useScrollProgress from './useScrollProgress'

const TEXT = 'Wavespace는 들은 음악을 별점과 리뷰로 남기고, 처음 듣는 곡을 디깅하고, 리스트와 글로 취향이 닮은 사람과 나누는 곳입니다. 남긴 기록이 쌓일수록, 다음에 들을 곡과 취향이 닮은 사람이 보입니다.'
const WORDS = TEXT.split(' ')

// 스크롤하는 만큼 앞 단어부터 회색 → 검정으로 채워지는 문단. 움직임 줄이기면 처음부터 검정
export default function InkParagraph() {
    const ref = useRef(null)
    useScrollProgress(ref, { start: 0.85, span: 0.6 })

    return (
        <section aria-label="Wavespace 소개" className="px-5 py-28 md:px-10 md:py-40">
            <p ref={ref} className="mx-auto max-w-[54rem] break-keep text-center text-[26px] font-bold leading-[1.5] tracking-[-0.02em] md:text-[40px]" style={{ '--n': WORDS.length }}>
                {WORDS.map((word, index) => (
                    <span key={index} className="lv-word" style={{ '--i': index }}>
                        {word}{index < WORDS.length - 1 ? ' ' : ''}
                    </span>
                ))}
            </p>
        </section>
    )
}
