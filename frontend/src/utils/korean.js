// 끝의 공백·문장부호·따옴표·괄호 제거
const stripTrailingPunctuation = (word) => word.replace(/[\s"'‘’“”()[\]{}.,!?…·~]+$/u, '')

// 영문·숫자로 끝나는 이름의 끝소리 받침 여부.
// 영문은 한국어 외래어 발음 기준 받침(l·m·n·ng·ck·모음+p/b), 숫자는 읽는 소리 기준(0·1·3·6·7·8). 판단 불가 시 null
const latinFinalConsonant = (word) => {
    const tail = word.toLowerCase().replace(/[^a-z0-9]+$/, '')
    if (!tail) return null
    const last = tail[tail.length - 1]
    if (/[0-9]/.test(last)) return '013678'.includes(last)
    if (!/[a-z]/.test(last)) return null
    return 'lmn'.includes(last) || tail.endsWith('ng') || tail.endsWith('ck') || /[aeiou][pb]$/.test(tail)
}

// 받침 유무로 조사 선택. 끝 문장부호를 뺀 마지막 글자 기준. 판별 불가 시 둘 다 표기
const withParticle = (word, afterConsonant, afterVowel) => {
    if (!word) return ''
    const trimmed = stripTrailingPunctuation(word)
    if (!trimmed) return `${word}${afterConsonant}(${afterVowel})`
    const code = trimmed.charCodeAt(trimmed.length - 1) - 0xac00
    if (code >= 0 && code <= 11171) return `${word}${code % 28 === 0 ? afterVowel : afterConsonant}`
    const consonant = latinFinalConsonant(trimmed)
    if (consonant === null) return `${word}${afterConsonant}(${afterVowel})`
    return `${word}${consonant ? afterConsonant : afterVowel}`
}

// 목적격 조사. "리뷰를", "게시글을", "리스트를"
export const withObjectParticle = (word) => withParticle(word, '을', '를')

// 공동격 조사. "검정치마와", "실리카겔과", "Radiohead와", "Queen과"
export const withAndParticle = (word) => withParticle(word, '과', '와')
