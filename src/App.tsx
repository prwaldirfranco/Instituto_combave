/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { AppRoute, Navbar } from './components/Navbar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { AuthPage } from './pages/AuthPage';
import { CertificadosPage } from './pages/CertificadosPage';
import { CursosPage } from './pages/CursosPage';
import { HomePage } from './pages/HomePage';
import { InscricaoPage } from './pages/InscricaoPage';
import { InstitutoPage } from './pages/InstitutoPage';
import { LibraryPage } from './pages/LibraryPage';
import { ProfessorDashboard } from './pages/ProfessorDashboard';
import { StudentDashboard } from './pages/StudentDashboard';

const ROUTE_TO_PATH: Record<AppRoute, string> = {
  home: '/',
  instituto: '/instituto',
  cursos: '/cursos',
  biblioteca: '/biblioteca',
  inscricao: '/inscricao',
  certificados: '/certificados',
  login: '/login',
  painel: '/painel',
};

function getRouteFromPathname(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const match = (Object.entries(ROUTE_TO_PATH) as [AppRoute, string][]).find(
    ([, path]) => path === clean
  );
  return match ? match[0] : 'home';
}

function AppContent() {
  const [route, setRouteState] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? getRouteFromPathname(window.location.pathname) : 'home'
  );
  const { authReady, user, isAdmin, isProfessor } = useAuth();

  const setRoute = useCallback((nextRoute: AppRoute) => {
    setRouteState(nextRoute);
    const targetPath = ROUTE_TO_PATH[nextRoute] || '/';
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({ route: nextRoute }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRouteState(getRouteFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function renderView() {
    if (route === 'painel') {
      if (!authReady) {
        return (
          <div className="min-h-[60vh] flex items-center justify-center text-sm text-ink-muted">
            Verificando sessão segura...
          </div>
        );
      }
      if (!user) {
        return <AuthPage onNavigate={setRoute} />;
      }
      if (isAdmin) {
        return <AdminDashboard onNavigate={setRoute} />;
      }
      if (isProfessor) {
        return <ProfessorDashboard onNavigate={setRoute} />;
      }
      return <StudentDashboard onNavigate={setRoute} />;
    }

    switch (route) {
      case 'instituto':
        return <InstitutoPage onNavigate={setRoute} />;
      case 'cursos':
        return <CursosPage onNavigate={setRoute} />;
      case 'biblioteca':
        return <LibraryPage />;
      case 'inscricao':
        return <InscricaoPage onNavigate={setRoute} />;
      case 'certificados':
        return <CertificadosPage />;
      case 'login':
        return user ? (
          isAdmin ? (
            <AdminDashboard onNavigate={setRoute} />
          ) : isProfessor ? (
            <ProfessorDashboard onNavigate={setRoute} />
          ) : (
            <StudentDashboard onNavigate={setRoute} />
          )
        ) : (
          <AuthPage onNavigate={setRoute} />
        );
      default:
        return <HomePage onNavigate={setRoute} />;
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Navbar currentRoute={route} onNavigate={setRoute} />
      <main className="flex-1">{renderView()}</main>
      <Footer onNavigate={setRoute} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
