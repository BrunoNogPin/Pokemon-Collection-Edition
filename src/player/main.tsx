import { createRoot } from 'react-dom/client';
import { OverlayScreen } from './OverlayScreen';
import { PlayerScreen } from './PlayerScreen';
import { measureFit } from '../domain/fit';
import './player.css';

measureFit();

// Sem StrictMode: ele montaria a tela duas vezes e abriria dois núcleos.
createRoot(document.getElementById('root')!).render(window.location.hash === '#overlay' ? <OverlayScreen /> : <PlayerScreen />);
