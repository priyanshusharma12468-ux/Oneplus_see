import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/prism.css';
import './styles/foundation.css';
import App from './App.jsx';

const root=createRoot(document.getElementById('root'));
if(import.meta.env.DEV && new URLSearchParams(location.search).has('perf')){
  Promise.all([import('react'),import('./performance/Dashboard.jsx'),import('./performance/engine.js')])
    .then(([{Profiler},{default:Dashboard},{metrics}])=>{
      root.render(<StrictMode>
        <Profiler id="Luminous" onRender={(_id,_phase,time)=>{metrics.commit=time;}}><App/></Profiler>
        <Dashboard/>
      </StrictMode>);
    });
}else root.render(<StrictMode><App/></StrictMode>);
