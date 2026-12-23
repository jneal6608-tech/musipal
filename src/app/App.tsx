import { Route, Routes } from 'react-router'
import { CalibrationPage } from '../shell/latency/CalibrationPage'
import { GlossaryPage } from '../shell/lessons/GlossaryPage'
import { MicPage } from '../shell/mic/MicPage'
import { ProgressPage } from '../shell/progress/ProgressPage'
import { TakesPage } from '../shell/recorder/TakesPage'
import { SettingsPage } from '../shell/settings/SettingsPage'
import { VaultPage } from '../shell/vault/VaultPage'
import { Home } from './Home'
import { Layout } from './Layout'
import { NotFound, RoomPage } from './RoomPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="room/:roomId" element={<RoomPage />} />
        <Route path="room/:roomId/:drillId" element={<RoomPage />} />
        <Route path="vault" element={<VaultPage />} />
        <Route path="takes" element={<TakesPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="setup/mic" element={<MicPage />} />
        <Route path="setup/calibrate" element={<CalibrationPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="glossary" element={<GlossaryPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
