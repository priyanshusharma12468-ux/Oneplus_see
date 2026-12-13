import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { SkeletonLoader } from './components/SkeletonLoader.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { triggerFeedback } from './utils/feedback.js';
import { applyPreferenceEffects, loadUserPreferences } from './utils/preferences.js';

const ScannerPage = lazy(() => import('./pages/ScannerPage.jsx'));
const ResultsPage = lazy(() => import('./pages/ResultsPage.jsx'));
const ChatPage = lazy(() => import('./pages/ChatPage.jsx'));
const LibraryPage = lazy(() => import('./pages/LibraryPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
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
  useEffect(() => {
    applyPreferenceEffects(loadUserPreferences());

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
    <ThemeProvider>
      <NotificationProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<PageFallback />}>
              <AnimatePresence mode="wait">
                <Routes>
                  {/* 1. Scan (Primary Luminous Camera Viewfinder) */}
                  <Route path="/" element={<ScannerPage />} />
                  <Route path="/scan" element={<ScannerPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/results/:id" element={<ResultsPage />} />

                  {/* 2. History, 3. Profile, & Follow-up Chat */}
                  <Route element={<AppShell />}>
                    <Route path="/history" element={<LibraryPage />} />
                    <Route path="/library" element={<LibraryPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/settings/:section?" element={<SettingsPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/chat/:conversationId" element={<ChatPage />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AnimatePresence>
            </Suspense>
            <ToastContainer />
          </BrowserRouter>
        </AuthProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
}
