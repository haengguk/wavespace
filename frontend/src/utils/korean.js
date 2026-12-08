// 영문·숫자로 끝나는 이름의 끝소리 받침 여부. 영문은 l·m·n·ng로 끝날 때만 받침(Queen, Bill, Sting),
// 숫자는 읽는 소리 기준(1 일, 3 삼). 판단할 수 없으면 null
const latinFinalConsonant = (word) => {
    const tail = word.toLowerCase().replace(/[^a-z0-9]+$/, '')
    if (!tail) return null
    const last = tail[tail.length - 1]
    if (/[0-9]/.test(last)) return '013678'.includes(last)
    if (!/[a-z]/.test(last)) return null
    return 'lmn'.includes(last) || tail.endsWith('ng')
}

// 받침 유무로 조사 선택. 한글은 마지막 글자, 영문·숫자는 끝소리 규칙. 둘 다 아니면 둘 다 표기
const withParticle = (word, afterConsonant, afterVowel) => {
    if (!word) return ''
    const code = word.charCodeAt(word.length - 1) - 0xac00
    if (code >= 0 && code <= 11171) return `${word}${code % 28 === 0 ? afterVowel : afterConsonant}`
    const consonant = latinFinalConsonant(word)
    if (consonant === null) return `${word}${afterConsonant}(${afterVowel})`
    return `${word}${consonant ? afterConsonant : afterVowel}`
}

// 목적격 조사. "리뷰를", "게시글을", "리스트를"
export const withObjectParticle = (word) => withParticle(word, '을', '를')

// 공동격 조사. "검정치마와", "실리카겔과", "Radiohead와", "Queen과"
export const withAndParticle = (word) => withParticle(word, '과', '와')
