// 회색 채움 타일. 경계선·그림자 없음
export default function Card({ padded = true, className = '', children, ...rest }) {
    return (
        <div className={`mb-tile ${padded ? 'p-[18px] md:p-[22px]' : ''} ${className}`} {...rest}>
            {children}
        </div>
    )
}
