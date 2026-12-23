import React, { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Routes, Route, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { DarkModeProvider, useDarkMode } from './contexts/DarkModeContext';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthModal } from './components/AuthModal';

const NativeShellBridge: React.FC = () => {
  const { isDarkMode } = useDarkMode();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    document.documentElement.classList.add('native-app');

    StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    StatusBar.setStyle({ style: isDarkMode ? Style.Dark : Style.Light }).catch(() => {});
    StatusBar.setBackgroundColor({ color: isDarkMode ? '#0f172a' : '#ffffff' }).catch(() => {});
  }, [isDarkMode]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handlePromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      const rootPaths = ['/dashboard', '/book', '/driver', '/admin', '/login'];
      if (rootPaths.includes(location.pathname)) {
        CapApp.exitApp();
      } else if (canGoBack) {
        navigate(-1);
      } else {
        navigate('/dashboard');
      }
    });

    return () => {
      handlePromise.then((h) => h.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);

  return null;
};

const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Inventory = lazy(() => import('./pages/Inventory').then((m) => ({ default: m.Inventory })));
const Trucks = lazy(() => import('./pages/Trucks').then((m) => ({ default: m.Trucks })));
const BookService = lazy(() => import('./pages/BookService').then((m) => ({ default: m.BookService })));
const TrackOrders = lazy(() => import('./pages/TrackOrders').then((m) => ({ default: m.TrackOrders })));
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const DriverDashboard = lazy(() => import('./pages/DriverDashboard').then((m) => ({ default: m.DriverDashboard })));
const UnifiedOptimizer = lazy(() => import('./pages/UnifiedOptimizer').then((m) => ({ default: m.UnifiedOptimizer })));
const UnifiedRoutePlanner = lazy(() => import('./pages/UnifiedRoutePlanner').then((m) => ({ default: m.UnifiedRoutePlanner })));
const Performance = lazy(() => import('./pages/Performance').then((m) => ({ default: m.Performance })));

const PageLoader: React.FC = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
    <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-semibold uppercase tracking-wider">Loading Module...</span>
  </div>
);

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unknown error' };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="bg-white p-8 rounded-xl shadow-lg max-w-lg w-full text-center">
            <h2 className="text-2xl font-bold text-red-600 mb-4">Something went wrong</h2>
            <p className="text-gray-600 mb-2">We're sorry, but an unexpected error occurred.</p>
            {this.state.errorMessage && (
              <p className="text-xs text-red-500 font-mono bg-red-50 p-3 rounded mb-4 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              onClick={() => window.location.reload()}
              className="bg-brand-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-brand-700 transition"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <DarkModeProvider>
        <ToastProvider>
          <AuthProvider>
            <HashRouter>
              <NativeShellBridge />
              <AuthModal />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/login" element={<Login />} />

                <Route element={<Layout><Suspense fallback={<PageLoader />}><Outlet /></Suspense></Layout>}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />

                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/inventory" element={<Inventory />} />
                  <Route path="/trucks" element={<Trucks />} />
                  <Route path="/book" element={<ProtectedRoute requiredRole="customer"><BookService /></ProtectedRoute>} />
                  <Route path="/track" element={<ProtectedRoute requiredRole="customer"><TrackOrders /></ProtectedRoute>} />
                  <Route path="/customer" element={<ProtectedRoute requiredRole="customer"><Navigate to="/book" replace /></ProtectedRoute>} />

                  <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />
                  <Route path="/driver" element={<ProtectedRoute requiredRole="driver"><DriverDashboard /></ProtectedRoute>} />
                  <Route path="/optimizer" element={<ProtectedRoute><UnifiedOptimizer defaultMode="truck" /></ProtectedRoute>} />
                  <Route path="/air-optimizer" element={<ProtectedRoute><UnifiedOptimizer defaultMode="air" /></ProtectedRoute>} />
                  <Route path="/sea-optimizer" element={<ProtectedRoute><UnifiedOptimizer defaultMode="sea" /></ProtectedRoute>} />
                  <Route path="/route" element={<ProtectedRoute><UnifiedRoutePlanner defaultMode="road" /></ProtectedRoute>} />
                  <Route path="/air-route" element={<ProtectedRoute><UnifiedRoutePlanner defaultMode="air" /></ProtectedRoute>} />
                  <Route path="/sea-route" element={<ProtectedRoute><UnifiedRoutePlanner defaultMode="sea" /></ProtectedRoute>} />
                  <Route path="/performance" element={<ProtectedRoute><Performance /></ProtectedRoute>} />
                </Route>

                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </HashRouter>
        </AuthProvider>
        </ToastProvider>
      </DarkModeProvider>
    </ErrorBoundary>
  );
};

export default App;
