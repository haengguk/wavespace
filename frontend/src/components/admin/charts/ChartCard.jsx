import { createContext, useContext, useId, useState } from 'react'

// 카드 안 차트들의 표를 화면에 펼칠지. 카드 밖에서 쓴 차트는 늘 낭독기 전용 표
const TableVisible = createContext(false)

// 회색 타일 카드. 머리 = 제목 + 오른쪽 보조 값(합계·평균), 아래 그림, 맨 아래 한 줄 해석과 "표로 보기".
// 표는 늘 DOM에 있어 낭독기는 펼치지 않아도 읽고, 단추는 눈으로 보는 사람에게만 표를 펼침.
// action: 이 카드에만 걸리는 조작(기간 고르기 등). 머리 오른쪽에 두고 보조 값은 제목 옆으로
export default function ChartCard({ title, meta, note, action, table = true, className = '', children }) {
    const [showTable, setShowTable] = useState(false)
    const bodyId = useId()
    const footer = note || table

    return (
        <div className={`mb-tile flex flex-col p-4 md:p-5 ${className}`}>
            {action
                ? (
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <h3 className="text-lead font-semibold text-mb-text">{title}</h3>
                            {meta && <p className="text-sm text-mb-text-2">{meta}</p>}
                        </div>
                        {action}
                    </div>
                )
                : (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <h3 className="text-lead font-semibold text-mb-text">{title}</h3>
                        {meta && <p className="text-sm text-mb-text-2">{meta}</p>}
                    </div>
                )}
            <div id={bodyId} className="mt-3 min-w-0 flex-1">
                <TableVisible.Provider value={table && showTable}>{children}</TableVisible.Provider>
            </div>
            {footer && (
                <div className="mt-3 flex items-center justify-between gap-3">
                    {note ? <p className="min-w-0 text-sm text-mb-text-2">{note}</p> : <span aria-hidden="true" />}
                    {table && (
                        <button
                            type="button"
                            aria-expanded={showTable}
                            aria-controls={bodyId}
                            onClick={() => setShowTable((current) => !current)}
                            className="-my-3 -mr-2 min-h-11 shrink-0 rounded-md px-2 text-sm text-mb-text-2 transition-colors hover:text-mb-text"
                        >
                            {showTable ? '표 접기' : '표로 보기'}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

// 펼친 표의 머리 줄·첫 열 고정 칸. 넘겨도 아래 칸이 비치지 않도록 타일 바탕색
const STICKY = 'sticky bg-[var(--mb-fill)]'
// 고정 머리 줄 아래 1px 선. 표가 border-collapse라 고정 칸의 테두리는 따라오지 않아 안쪽 선으로 그림
const HEAD_RULE = 'shadow-[inset_0_-1px_0_var(--mb-border)]'

// columns: 머리 칸 이름. rows: [{ key, cells }]. 첫 칸은 행 머리(th)
export function ChartTable({ caption, columns, rows }) {
    const visible = useContext(TableVisible)
    const table = (
        <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">{caption}</caption>
            <thead>
                <tr className="text-mb-text-2">
                    {columns.map((column, index) => (
                        <th
                            key={column}
                            scope="col"
                            className={`${STICKY} ${HEAD_RULE} top-0 pb-2 font-normal ${index === 0 ? 'left-0 z-[2] pr-3 text-left' : 'z-[1] pl-3 text-right'}`}
                        >
                            {column}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-mb-border">
                {rows.map((row) => (
                    <tr key={row.key}>
                        <th scope="row" className={`${STICKY} left-0 py-2 pr-3 text-left font-normal text-mb-text`}>{row.cells[0]}</th>
                        {row.cells.slice(1).map((cell, index) => (
                            <td key={index} className="py-2 pl-3 text-right text-mb-text">{cell}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    )
    // 표는 1px 폭 제한을 무시하고 내용만큼 넓어져 문서 폭을 밀므로 1px 감싸개 안에 숨김
    if (!visible) return <div className="sr-only">{table}</div>
    // 30~90줄·25열이 넘는 표도 카드를 늘리지 않도록 높이를 묶고 이 칸 안에서만 넘김. 키보드로도 넘기도록 초점을 받는 영역
    return (
        <div role="region" aria-label={caption} tabIndex={0} className="mt-4 max-h-80 overflow-auto rounded-sm [contain:paint]">
            {table}
        </div>
    )
}
