// 끝의 공백·문장부호·따옴표·괄호 제거
const stripTrailingPunctuation = (word) => word.replace(/[\s"'‘’“”()[\]{}.,!?…·~]+$/u, '')

// 숫자 바로 뒤 단위 약어는 단위 이름의 끝소리 기준(10cm → 센티미터 → '와', 5kg → 킬로그램 → '과').
// m·g·l 같은 한 글자 단위는 다른 읽기(5G, 2m 등)와 겹쳐 제외
const UNIT_FINAL_CONSONANT = {
    mm: false, cm: false, km: false, nm: false,
    mg: true, kg: true,
    ml: false,
    kb: false, mb: false, gb: false, tb: false,
    hz: false, khz: false, mhz: false, ghz: false,
    cal: false, kcal: false,
}

// 묵음 e 앞의 l·m·n은 받침 소리(Adele 아델, Name 네임, Wayne 웨인, Anne 앤, Browne 브라운).
// m·n 앞에 모음이 없으면 e가 소리 나므로(Me 미, Daphne 다프네) 제외. 악센트가 섞인 단어는 ^[a-z]*에서 걸러 대상 아님
const SILENT_E_CONSONANT = /^[a-z]*(?:[a-z]l|[aeiouyw][mn]|nn)e$/

// 철자 규칙과 소리가 다른 단어. 마지막 단어 전체가 같을 때만 적용
const WORD_FINAL_CONSONANT = {
    velvet: true, lavigne: true, it: true, out: true,
    anime: false, salome: false, persephone: false, finale: false, tamale: false, reveille: false, chile: false, wale: false,
}

// 영문·숫자로 끝나는 이름의 끝소리 받침 여부.
// 영문은 한국어 외래어 발음 기준 받침(l·m·n·ng·ck·모음+p/b, 묵음 e 앞 l·m·n), 숫자는 읽는 소리 기준(0·1·3·6·7·8). 판단 불가 시 null
const latinFinalConsonant = (word) => {
    const tail = word.toLowerCase().replace(/[^a-z0-9]+$/, '')
    if (!tail) return null
    const unit = tail.match(/[0-9]\s*([a-z]+)$/)?.[1]
    if (unit && Object.hasOwn(UNIT_FINAL_CONSONANT, unit)) return UNIT_FINAL_CONSONANT[unit]
    const last = tail[tail.length - 1]
    if (/[0-9]/.test(last)) return '013678'.includes(last)
    if (!/[a-z]/.test(last)) return null
    const lastWord = tail.split(/[^\p{L}\p{M}\p{N}]+/u).pop()
    if (Object.hasOwn(WORD_FINAL_CONSONANT, lastWord)) return WORD_FINAL_CONSONANT[lastWord]
    if (SILENT_E_CONSONANT.test(lastWord)) return true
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
