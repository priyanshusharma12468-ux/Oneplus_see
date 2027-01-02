import {ProtectedRoute} from './components/ProtectedRoute.jsx';
import CountrySharing from './components/CountrySharing.jsx';
import Offer from './guide/Offer.jsx';
import {resume,destination} from './personal/activity.js';
import './personal/personal.css';
import { installMotion } from './performance/animation.js';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import {GuestSheet} from './components/GuestAccess.jsx';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { SkeletonLoader } from './components/SkeletonLoader.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { triggerFeedback } from './utils/feedback.js';
import { UpdateMonitor } from './updates/UpdateNotice.jsx';


function ResumeGuard({children}){
  const {pathname,search}=useLocation();
  const valid=useMemo(()=>{
    const params=new URLSearchParams(search);
    if(!params.has('resume'))return true;
    const row=resume(params.get('resume'));
    return row&&destination(row)===pathname+search;
  },[pathname,search]);
  return valid?children:<Navigate replace to="/home"/>;
}

const Guide=lazy(()=>import('./guide/Guide.jsx'));
const Preview=import.meta.env.DEV?lazy(()=>import("./components/DesignPreview.jsx")):null;
const ComparePage=lazy(()=>import('./pages/ComparePage.jsx'));
const Home=lazy(()=>import('./personal/Home.jsx'));
const ShoppingPage = lazy(()=>import('./pages/ShoppingPage.jsx'));
const AccountNotice=lazy(()=>import('./pages/AccountNotice.jsx'));
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const ScannerPage = lazy(() => import('./pages/ScannerPage.jsx'));
const ResultsPage = lazy(() => import('./pages/ResultsPage.jsx'));
const ChatPage = lazy(() => import('./pages/ChatPage.jsx'));
const LibraryPage = lazy(() => import('./pages/LibraryPage.jsx'));
const SettingsIndex = lazy(() => import('./pages/SettingsIndex.jsx'));
const ControlCentre = lazy(() => import('./updates/ControlCentre.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const IntelligencePage = lazy(() => import('./pages/IntelligencePage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));

function PageFallback() {
  return (
    <div className="osee-app-stage">
      <div className="osee-app-frame" style={{ padding: 20 }}>
        <SkeletonLoader variant="card" count={3} />
      </div>
    </div>
  );
}

export default function App() {
  useEffect(installMotion, []);
  useEffect(() => {


    const handleInteractiveClick = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const interactive = target.closest(
        'button, a.osee-minimal-nav-item, a.osee-buy-link-btn, [role="button"], [role="switch"]'
      );
      if (!interactive) return;
      if (interactive.matches(':disabled, [aria-disabled="true"], [data-feedback="custom"]')) {
        return;
      }
      const feedbackType = interactive.matches('[role="switch"],[aria-pressed],.tr-orb') ? 'toggle' : 'tap';
      triggerFeedback(feedbackType);
    };

    document.addEventListener('click', handleInteractiveClick, { passive: true });
    return () => {
      document.removeEventListener('click', handleInteractiveClick);
    };
  }, []);

  return (
    <NotificationProvider>
      <AuthProvider>
        <ThemeProvider>
          <BrowserRouter>
            <UpdateMonitor>
            <CountrySharing/>
            <Suspense fallback={<PageFallback />}>
              <ResumeGuard><Routes>
                <Route path="/guide/:course?/:step?" element={<Guide/>}/>
                <Route path="/shopping" element={<ShoppingPage />} />
                <Route path="/terms" element={<AccountNotice/>}/>
                <Route path="/privacy" element={<AccountNotice privacy/>}/>
                <Route path="/control" element={<ProtectedRoute><ControlCentre/></ProtectedRoute>}/>
                <Route path="/auth" element={<AuthPage />} />
                {/* 1. Scan (Primary Luminous Camera Viewfinder) */}
                {import.meta.env.DEV&&<Route path="/dev/design" element={<Preview/>}/>}
                <Route path="/compare" element={<ComparePage/>}/>
                <Route path="/tools" element={<Home tools/>}/>
                <Route path="/" element={<Home />} />
                <Route path="/home" element={<Home />} />
                <Route path="/scan" element={<ScannerPage />} />
                <Route path="/results" element={<ResultsPage />} />
                <Route path="/results/:id" element={<ResultsPage />} />

                {/* 2. History, 3. Profile, & Follow-up Chat */}
                <Route element={<AppShell />}>
                  <Route path="/history" element={<LibraryPage />} />
                  <Route path="/library/cloud" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
                  <Route path="/library" element={<LibraryPage />} />
                  <Route path="/profile/intelligence" element={<IntelligencePage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsIndex />} />
                  <Route path="/settings/:section" element={<SettingsPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/chat/:conversationId" element={<ChatPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes></ResumeGuard>
            </Suspense>
            <GuestSheet/>
            <Offer/>
            <ToastContainer />
            </UpdateMonitor>
          </BrowserRouter>
        </ThemeProvider>
      </AuthProvider>
    </NotificationProvider>
  );
}
