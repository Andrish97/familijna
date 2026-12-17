import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '@verseon/shared-styles/index.css';
import './admin.css';
import {App} from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Brak elementu #root');
createRoot(root).render(<StrictMode><App /></StrictMode>);
