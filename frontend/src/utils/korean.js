// 받침 유무로 목적격 조사 선택. "리뷰를", "게시글을", "리스트를"
export const withObjectParticle = (word) => {
    if (!word) return ''
    const code = word.charCodeAt(word.length - 1) - 0xac00
    if (code < 0 || code > 11171) return `${word}을(를)`
    return `${word}${code % 28 === 0 ? '를' : '을'}`
}
