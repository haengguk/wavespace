// 저장된 상태를 관리자가 읽는 말로. 관리자 지정이 가장 앞섬
export const photoStateLabel = (status, source) => {
    if (source === 'MANUAL') return '관리자 지정'
    if (status === 'FOUND') return '위키미디어'
    if (status === 'NONE') return '없음'
    return '확인 전'
}

// 서버와 같은 규칙으로 파일 이름만 뽑아 미리보기에 씀. 최종 확인은 서버가 공용 API로 함
export function commonsNameOf(raw) {
    let value = raw.trim()
    const wiki = value.indexOf('/wiki/')
    if (value.startsWith('http') && wiki >= 0) {
        value = value.slice(wiki + '/wiki/'.length).split('?')[0]
        try { value = decodeURIComponent(value) } catch { return '' }
        value = value.replace(/^Special:FilePath\//, '')
    }
    return value.replace(/^(File|file|파일):/, '').replaceAll('_', ' ').trim()
}
