// 검색 팔레트와 청크를 받는 동안의 대체 입력칸이 함께 쓰는 닫기 단추. 옆의 지우기(X)와 헷갈리지 않게 글자로 구분.
// 마우스를 쓰는 넓은 화면은 'Esc', 좁은 화면과 터치 기기는 '취소'. 음성 제어로 부를 수 있도록 보이는 글자를 이름에 포함
export default function PaletteCloseButton({ onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-body font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
        >
            <span className="md:[@media(hover:hover)]:hidden">취소</span>
            <span className="hidden md:[@media(hover:hover)]:inline">
                <kbd className="mb-kbd">Esc</kbd>{' '}
                <span className="sr-only">검색 닫기</span>
            </span>
        </button>
    )
}
