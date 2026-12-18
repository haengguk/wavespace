import { Music } from 'lucide-react'
import { Button } from '../ui'

// 작성·수정 칸 도구줄 왼쪽의 곡 단추
export default function SongAttachButton({ song, ...props }) {
    return (
        <Button variant="outline" size="sm" aria-haspopup="dialog" {...props}>
            <Music className="h-4 w-4" aria-hidden="true" />
            {song ? '곡 바꾸기' : '곡 첨부'}
        </Button>
    )
}
