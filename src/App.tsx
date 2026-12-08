import { useState } from 'react'
import GameScreen from './GameScreen'
import TitleScreen from './TitleScreen'

export default function App() {
  const [screen, setScreen] = useState<'title' | 'game'>('title')

  return screen === 'title' ? <TitleScreen onStart={() => setScreen('game')} /> : <GameScreen onTitle={() => setScreen('title')} />
}
