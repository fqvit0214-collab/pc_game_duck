import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const root=createRoot(document.getElementById('root')!);
window.addEventListener('pagehide',event=>{
  if(!event.persisted)root.unmount();
},{once:true});
root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
