import { Button } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'

export default function NotFoundPage() {
    useDocumentTitle('페이지를 찾을 수 없음')
    useNoIndex()

    return (
        <div className="mx-auto max-w-[560px] px-4 pb-24 pt-16 text-center md:pt-24">
            <h1 className="text-2xl font-bold text-mb-text md:text-headline">페이지를 찾을 수 없습니다</h1>
            <p className="mt-2 text-body leading-relaxed text-mb-text-2">
                주소가 바뀌었거나 삭제된 페이지입니다.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button to="/">홈으로</Button>
                <Button to="/songs" variant="secondary">음악 찾기</Button>
            </div>
        </div>
    )
}
