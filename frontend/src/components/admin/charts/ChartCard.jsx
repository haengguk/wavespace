import { createContext, useContext, useState } from 'react'

// 카드 안 차트들의 표를 화면에 펼칠지. 카드 밖에서 쓴 차트는 늘 낭독기 전용 표
const TableVisible = createContext(false)

// 회색 타일 카드. 머리 = 제목 + 오른쪽 보조 값(합계·평균), 아래 그림, 맨 아래 한 줄 해석과 "표로 보기".
// 표는 늘 DOM에 있어 낭독기는 펼치지 않아도 읽고, 단추는 눈으로 보는 사람에게만 표를 펼침
export default function ChartCard({ title, meta, note, table = true, className = '', children }) {
    const [showTable, setShowTable] = useState(false)
    const footer = note || table

    return (
        <div className={`mb-tile flex flex-col p-4 md:p-5 ${className}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3 className="text-lead font-semibold text-mb-text">{title}</h3>
                {meta && <p className="text-sm text-mb-text-2">{meta}</p>}
            </div>
            <div className="mt-3 min-w-0 flex-1">
                <TableVisible.Provider value={table && showTable}>{children}</TableVisible.Provider>
            </div>
            {footer && (
                <div className="mt-3 flex items-center justify-between gap-3">
                    {note ? <p className="min-w-0 text-sm text-mb-text-2">{note}</p> : <span aria-hidden="true" />}
                    {table && (
                        <button
                            type="button"
                            aria-expanded={showTable}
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

// columns: 머리 칸 이름. rows: [{ key, cells }]. 첫 칸은 행 머리(th)
export function ChartTable({ caption, columns, rows }) {
    const visible = useContext(TableVisible)
    const table = (
        <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">{caption}</caption>
            <thead>
                <tr className="text-mb-text-2">
                    {columns.map((column, index) => (
                        <th key={column} scope="col" className={`pb-2 font-normal ${index === 0 ? 'text-left' : 'text-right'}`}>{column}</th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-mb-border">
                {rows.map((row) => (
                    <tr key={row.key}>
                        <th scope="row" className="py-2 pr-3 text-left font-normal text-mb-text">{row.cells[0]}</th>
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
    // 휴대폰에서 넓은 표는 이 칸 안에서만 가로로 넘김
    return <div className="mt-4 overflow-x-auto [contain:paint]">{table}</div>
}
