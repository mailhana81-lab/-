import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import TopNav from './components/TopNav'
import Scene1Select from './scenes/Scene1Select'
import Scene2NeuralStage from './scenes/Scene2NeuralStage'
import Scene3SpecimenCabinet from './scenes/Scene3SpecimenCabinet'
import SceneAvatarPrototype from './scenes/SceneAvatarPrototype'

export default function App() {
  return (
    <HashRouter>
      <div className="min-h-screen">
        <TopNav />
        <main>
          <Routes>
            <Route path="/" element={<Scene1Select />} />
            <Route path="/neural" element={<Scene2NeuralStage />} />
            <Route path="/cabinet" element={<Scene3SpecimenCabinet />} />
            <Route path="/avatar" element={<SceneAvatarPrototype />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}
