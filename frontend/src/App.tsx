import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout, RequireAuth } from './layouts/AppLayout'
import { PublicLayout } from './layouts/PublicLayout'
import Landing from './pages/Landing'
import { Forgot, Login, Register, ResetPassword } from './pages/Auth'
import { About, Contact, Disclaimer, Privacy, Terms } from './pages/Static'
const Overview = lazy(() => import('./pages/app/Overview'))
const NewAssessment = lazy(() => import('./pages/app/NewAssessment'))
const AssessmentView = lazy(() => import('./pages/app/AssessmentView'))
const History = lazy(() => import('./pages/app/History'))
const Agents = lazy(() => import('./pages/app/Agents'))
const Lab = lazy(() => import('./pages/app/Lab'))
const Analytics = lazy(() => import('./pages/app/Analytics'))
const Reports = lazy(() => import('./pages/app/Reports'))
const Settings = lazy(() => import('./pages/app/Settings'))

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} /><Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<Forgot />} /><Route path="reset-password" element={<ResetPassword />} />
        <Route path="about" element={<About />} /><Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<Privacy />} /><Route path="terms" element={<Terms />} /><Route path="disclaimer" element={<Disclaimer />} />
      </Route>
      <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<Overview />} />
        <Route path="assessment/new" element={<NewAssessment />} />
        <Route path="assessments" element={<History />} />
        <Route path="assessments/:id" element={<AssessmentView />} />
        <Route path="agents" element={<Agents />} /><Route path="lab" element={<Lab />} />
        <Route path="analytics" element={<Analytics />} /><Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
