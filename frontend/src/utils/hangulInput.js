// 끝 글자가 자음·모음뿐인 미완성 한글(예: 'ㄴ', '뉴ㅈ'). 첫가끝 자모와 호환 자모 모두 포함
const INCOMPLETE_HANGUL = /[\u1100-\u11FF\u3130-\u318F]$/
const HANGUL_SYLLABLE = /[\uAC00-\uD7A3]$/

export const endsWithIncompleteHangul = (text) => INCOMPLETE_HANGUL.test(text)

export const endsWithHangulSyllable = (text) => HANGUL_SYLLABLE.test(text)
