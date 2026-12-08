import { Link } from 'react-router-dom'
import { SITE_NAME } from '../../brand'
import BrandLogo from '../layout/BrandLogo'

export default function AuthCard({ title, children, footer }) {
    return (
        <div className="mx-auto max-w-[432px] px-4 pb-16 pt-10">
            <Link to="/" className="mx-auto block w-fit rounded" aria-label={`${SITE_NAME} 홈`}>
                <BrandLogo height={36} alt="" />
            </Link>
            <div className="mt-6 rounded-lg border border-mb-border/80 bg-mb-surface p-6">
                <h1 className="text-2xl font-bold text-mb-text">{title}</h1>
                {children}
            </div>
            {footer && <p className="mt-4 text-center text-sm text-mb-text-2">{footer}</p>}
        </div>
    )
}
