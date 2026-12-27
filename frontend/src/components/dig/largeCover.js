import { coverAt } from '../../utils/coverUrl'

// 카드·시작 전 맨 앞 커버·담은 곡 표시가 함께 쓰는 크기. 주소가 같아 한 번 받은 그림이 바로 뜸
export const largeCover = (url) => coverAt(url, 600)
