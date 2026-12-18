import PickDialog from '../profile/PickDialog'
import { songFromPicked } from './songAttachment'

const SONG_ONLY = ['SONG']

// 글에 첨부할 곡 찾기 창. 검색칸의 Enter가 글 저장으로 이어지지 않도록 폼 밖에 둠
export default function SongPicker({ song, onPick, onClose }) {
    return (
        <PickDialog
            title="첨부할 곡 찾기"
            hint="이야기할 곡의 제목이나 아티스트를 입력하세요"
            placeholder="곡 제목 또는 아티스트"
            types={SONG_ONLY}
            takenKeys={new Set(song ? [`SONG:${song.itunesTrackId}`] : [])}
            takenLabel="첨부됨"
            onPick={(item) => onPick(songFromPicked(item))}
            onClose={onClose}
        />
    )
}
