import { useRef } from 'react'
import Reveal from './Reveal'
import useScrollProgress from './useScrollProgress'

// 히어로 문장을 되풀이하지 않고, 기록이 무엇으로 돌아오는지(주간 디깅·취향 이웃)를 한 문장으로
const TEXT = '남긴 별점이 쌓일수록 매주 디깅에는 처음 듣는 곡이 채워지고, 같은 아티스트를 비슷하게 평가한 사람이 보입니다.'
const WORDS = TEXT.split(' ')

// 스크롤하는 만큼 앞 단어부터 회색 → 검정으로 채워지는 문단. 문단이 화면 가운데에 닿기 전에 다 채워져 읽는 위치에서는 검정. 움직임 줄이기면 처음부터 검정
export default function InkParagraph() {
    const ref = useRef(null)
    useScrollProgress(ref, { start: 0.9, span: 0.4 })

    return (
        <section aria-label="Wavespace 소개" className="px-5 py-28 md:px-10 md:py-40">
            <Reveal>
                <p ref={ref} className="mx-auto max-w-[54rem] break-keep text-center text-headline-sm font-bold leading-[1.5] tracking-[-0.02em] md:text-display" style={{ '--n': WORDS.length }}>
                    {WORDS.map((word, index) => (
                        <span key={index} className="lv-word" style={{ '--i': index }}>
                            {word}{index < WORDS.length - 1 ? ' ' : ''}
                        </span>
                    ))}
                </p>
            </Reveal>
        </section>
    )
}
