import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { LandingScrollProvider } from './hooks/useSectionScroll'
import { DEFAULT_DESK_HOOK } from './lib/contracts'
import LandingPage from './pages/LandingPage'

const MarketsPage = lazy(() => import('./pages/MarketsPage'))
const DeskPage = lazy(() => import('./pages/DeskPage'))
const PortfolioPage = lazy(() => import('./pages/PortfolioPage'))
const MakerDashboardPage = lazy(() => import('./pages/MakerDashboardPage'))
const MakerNewDeskPage = lazy(() => import('./pages/MakerNewDeskPage'))
const MakerDeskManagePage = lazy(() => import('./pages/MakerDeskManagePage'))
const DocsPage = lazy(() => import('./docs/DocsPage'))

function SwapRedirect() {
  const [params] = useSearchParams()
  const qs = params.toString()
  return <Navigate to={`/desks/${DEFAULT_DESK_HOOK}${qs ? `?${qs}` : ''}`} replace />
}

function RouteFallback() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-xs text-ink-muted">
      Loading Moonglade…
    </div>
  )
}

function ScrollToTopOnNavigate() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [pathname, hash])
  return null
}

export default function App() {
  return (
    <LandingScrollProvider>
      <ScrollToTopOnNavigate />
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <AppShell>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/markets" element={<MarketsPage />} />
            <Route path="/makers" element={<MarketsPage />} />
            <Route path="/desks/:hookAddress" element={<DeskPage />} />
            <Route path="/swap" element={<SwapRedirect />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/maker" element={<MakerDashboardPage />} />
            <Route path="/maker/new" element={<MakerNewDeskPage />} />
            <Route path="/maker/desks/:hookAddress" element={<MakerDeskManagePage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/docs/:slug" element={<DocsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </LandingScrollProvider>
  )
}
