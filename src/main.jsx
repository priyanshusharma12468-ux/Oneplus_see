import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/prism.css';
import './styles/foundation.css';
import App from './App.jsx';

class StartupBoundary extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(error){
    console.error('Luminous could not render this page',error);
    // An older open tab can reference a chunk removed by a deployment.
    // Only reload on a failed module load and never loop or clear user data.
    if(!/dynamically imported module|module script|importing a module|loading chunk/i.test(error?.message))return;
    try{
      const key='luminous.lastModuleRetry';
      if(navigator.onLine && Date.now()-Number(sessionStorage.getItem(key))>60000){
        sessionStorage.setItem(key,String(Date.now()));
        location.reload();
      }
    }catch{ /* The manual recovery link also works without browser storage. */ }
  }
  render(){
    if(!this.state.failed)return this.props.children;
    return <main className="luminous-boot" role="alert">
      <img src="/favicon.svg" width="52" height="52" alt=""/>
      <strong>Couldn’t open this page</strong>
      <a href="/home">Open Home</a>
      <a href="/settings">Open Settings</a>
    </main>;
  }
}
if(window.Capacitor?.getPlatform?.()==='android')import('./android.js').then(m=>m.start());
const root=createRoot(document.getElementById('root'));
if(import.meta.env.DEV && new URLSearchParams(location.search).has('perf')){
  Promise.all([import('react'),import('./performance/Dashboard.jsx'),import('./performance/engine.js')])
    .then(([{Profiler},{default:Dashboard},{metrics}])=>{
      root.render(<StrictMode>
        <Profiler id="Luminous" onRender={(_id,_phase,time)=>{metrics.commit=time;}}><App/></Profiler>
        <Dashboard/>
      </StrictMode>);
    });
}else root.render(<StrictMode><StartupBoundary><App/></StartupBoundary></StrictMode>);
