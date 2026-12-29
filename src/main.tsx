import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './styles.css';
import { WorkspaceApp } from './workspace.tsx';
import { TrackingPage } from './tracking.tsx';

const path = window.location.pathname.replace(/\/$/, '');
createRoot(document.getElementById('root')!).render(
  path === '/track' ? <TrackingPage /> : <WorkspaceApp priorityPage={path === '/priority'} />,
);
