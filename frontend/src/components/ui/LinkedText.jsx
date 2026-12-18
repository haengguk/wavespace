import { splitLinks } from '../../utils/links'

// 회원이 쓴 글. 주소만 새 창 링크로 바꾸고 나머지는 글자 그대로.
// nofollow ugc는 광고 링크가 검색 순위에 이득을 얻지 못하게 하는 표시.
// '(새 창)'은 화면 읽기용이라 글을 끌어 복사할 때 섞이지 않도록 선택에서 제외
export default function LinkedText({ text }) {
    return splitLinks(text).map((part, index) => (part.href
        ? (
            <a
                key={index}
                href={part.href}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="relative rounded underline decoration-mb-text-2 decoration-1 underline-offset-[3px] hover:decoration-2"
            >
                {part.text}
                <span className="sr-only select-none"> (새 창)</span>
            </a>
        )
        : part.text))
}
