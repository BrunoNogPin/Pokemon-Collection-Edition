import { createRoot } from 'react-dom/client';
import { PlayerScreen } from './PlayerScreen';
import './player.css';

// Sem StrictMode: ele montaria a tela duas vezes e abriria dois núcleos.
createRoot(document.getElementById('root')!).render(<PlayerScreen />);
