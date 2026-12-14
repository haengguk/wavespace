import { screen } from '@testing-library/react'
import { expect } from 'vitest'

// 키보드로 고른 칸은 말풍선(화면)과 낭독기 알림(role=status)이 같은 문구를 보임
export const expectShown = (text) => {
    expect(document.querySelector('.mb-tip')).toHaveTextContent(text)
    expect(screen.getByRole('status')).toHaveTextContent(text)
}

// Esc로 닫으면 말풍선은 사라지고 알림은 비움
export const expectClosed = () => {
    expect(document.querySelector('.mb-tip')).toBeNull()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
}
