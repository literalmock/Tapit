import { createRoot } from 'react-dom/client';
import { loadGroqKey, loadProfile, loadResume } from '@/lib/storage';
import App from './App';
import './style.css';

const [profile, resume, groqKey] = await Promise.all([loadProfile(), loadResume(), loadGroqKey()]);
createRoot(document.getElementById('root')!).render(
  <App initial={profile} resumeName={resume?.name} groqKey={groqKey} />,
);
