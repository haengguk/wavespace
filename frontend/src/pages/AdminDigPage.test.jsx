import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminDigPage from './AdminDigPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }
const DATES = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']
const points = (values) => DATES.map((date, index) => ({ date, value: values[index] ?? 0 }))

const dig = (patch = {}) => ({
    generatedAt: '2026-12-16T14:20:00',
    range: { days: 7, from: '2026-12-10', to: '2026-12-16', previousFrom: '2026-12-03' },
    unit: 'DAY',
    week: { weekStart: '2026-12-14', digs: 3, items: 7, judgedItems: 4 },
    judgements: { value: 4, previous: 1 },
    saveShare: { count: 1, of: 4, ratio: null },
    neighborPairs: 1,
    funnel: { fromWeek: '2026-12-07', toWeek: '2026-12-14', received: 4, opened: 3, judged: 2, saved: 1, rated: 1 },
    actions: { save: points([0, 0, 0, 0, 0, 1]), skip: points([0, 0, 0, 0, 1, 1]), rate: points([0, 0, 1]) },
    sources: [
        { source: 'CHART', total: 2, saved: 1, users: 2 },
        { source: 'FRIEND_RATING', total: 1, saved: 0, users: 1 },
        { source: 'SIMILAR_ARTIST', total: 1, saved: 0, users: 1 },
    ],
    createdBy: { batch: 2, open: 1, home: 1 },
    ...patch,
})

const cardText = (label) => screen.getByText(label).parentElement.textContent

describe('AdminDigPage', () => {
    beforeEach(() => api.get.mockReset())

    it('이번 주 묶음·판단·담음률·취향 이웃과 이번 주 판단 진행을 보인다', async () => {
        api.get.mockResolvedValue({ data: dig() })
        renderWithProviders(<AdminDigPage />, { route: '/admin/dig', user: ADMIN })

        expect(await screen.findByText('이번 주 묶음')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/admin/stats/dig?range=30', expect.anything())
        expect(cardText('이번 주 묶음')).toContain('3개12월 14일 월요일부터')
        expect(screen.getByText(/이전 7일 1건보다/)).toBeInTheDocument()
        // 판단 10건 전에는 비율 대신 담은 수/판단 수
        expect(cardText('담음률')).toContain('1/4판단 10건부터 비율로 봅니다')
        expect(cardText('취향 이웃')).toContain('1쌍')
        expect(screen.getByRole('meter', { name: '이번 주 묶음 곡 중 판단한 곡' })).toHaveAttribute('aria-valuetext', '4/7')
    })

    it('주간 퍼널은 가장 많이 빠지는 단계를 짚고 묶음을 만든 때를 나눠 보인다', async () => {
        api.get.mockResolvedValue({ data: dig() })
        renderWithProviders(<AdminDigPage />, { route: '/admin/dig', user: ADMIN })

        const weekly = await screen.findByRole('region', { name: '주간 묶음' })
        expect(within(weekly).getByText('1곡 이상 담음 단계에서 가장 많이 빠집니다 (2개 중 1개 통과)')).toBeInTheDocument()
        expect(within(weekly).getByText('12월 7일 주부터 · 이번 주 진행 중')).toBeInTheDocument()
        expect(within(weekly).getByRole('table', { name: /주간 묶음 퍼널 단계별 묶음/ })).toBeInTheDocument()
        // 생성 경로는 지표 칸 안. 퍼널과 같은 주들
        const now = screen.getByRole('region', { name: '이번 주와 이 기간 지표' })
        expect(within(now).getByText('12월 7일 주부터 · 4개')).toBeInTheDocument()
        expect(within(now).getAllByText('월요일 배치').length).toBeGreaterThan(0)
        expect(within(now).getAllByText('홈 준비').length).toBeGreaterThan(0)
    })

    it('판단 구성과 출처별 담음률을 보이고 출처가 여섯 곳을 넘으면 나머지는 기타로 묶는다', async () => {
        const sources = ['CHART', 'FRIEND_RATING', 'SIMILAR_ARTIST', 'GENRE_TOP', 'TASTE_NEIGHBOR', 'KNOWN_ARTIST', 'FAN_RATING']
            .map((source, index) => ({ source, total: 20 - index * 2, saved: Math.floor((20 - index * 2) / 3), users: 3 }))
        api.get.mockResolvedValue({ data: dig({ sources }) })
        renderWithProviders(<AdminDigPage />, { route: '/admin/dig', user: ADMIN })

        const judgements = await screen.findByRole('region', { name: '판단' })
        expect(within(judgements).getByText('판단 중 넘김 2/4')).toBeInTheDocument()
        const labels = within(judgements).getAllByRole('listitem').map((item) => item.querySelector('span')?.textContent)
        expect(labels).toEqual(expect.arrayContaining(['차트', '친구 평가', '비슷한 아티스트', '장르 인기곡', '취향 이웃', '기타']))
        // 기타 = 아는 아티스트 10건 중 3건 + 팬 평가 8건 중 2건. 합친 줄에는 인원을 적지 않음
        expect(within(judgements).getByText('18건 중 5건')).toBeInTheDocument()
        expect(within(judgements).getByText('20건 중 6건 · 3명')).toBeInTheDocument()
    })

    it('비슷한 아티스트는 담기에서 온 카드와 평가에서 온 카드의 담음률을 나눠 보인다', async () => {
        api.get.mockResolvedValue({
            data: dig({
                sources: [
                    { source: 'CHART', seedGroup: null, total: 30, saved: 12 },
                    { source: 'SIMILAR_ARTIST', seedGroup: 'RATED', total: 20, saved: 5 },
                    { source: 'SIMILAR_ARTIST', seedGroup: 'SAVED', total: 10, saved: 4 },
                ],
            }),
        })
        renderWithProviders(<AdminDigPage />, { route: '/admin/dig', user: ADMIN })

        const judgements = await screen.findByRole('region', { name: '판단' })
        const row = (detail) => within(judgements).getByText(detail).closest('li')
        expect(row('담기에서')).toHaveTextContent('비슷한 아티스트')
        expect(row('담기에서')).toHaveTextContent('40%')
        expect(row('평가·최애 등에서')).toHaveTextContent('비슷한 아티스트')
        expect(row('평가·최애 등에서')).toHaveTextContent('25%')
    })

    it('기간을 바꾸면 그 기간으로 다시 부르고 실패하면 다시 시도할 수 있다', async () => {
        api.get.mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ data: dig() })
        const { events } = renderWithProviders(<AdminDigPage />, { route: '/admin/dig', user: ADMIN })

        await events.click(await screen.findByRole('button', { name: '다시 시도' }))
        expect(await screen.findByText('이번 주 묶음')).toBeInTheDocument()

        await events.click(screen.getByRole('radio', { name: '90일' }))
        await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/api/admin/stats/dig?range=90', expect.anything()))
    })
})
