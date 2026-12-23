import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './ui/App';
import { boot } from './store/sky';

void boot();
createRoot(document.getElementById('root')!).render(<App />);
