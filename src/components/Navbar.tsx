import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type AppRoute =
  | 'home'
  | 'instituto'
  | 'cursos'
  | 'biblioteca'
  | 'inscricao'
  | 'certificados'
  | 'login'
  | 'painel';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const { user, isAdmin, isProfessor } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; route: AppRoute }[] = [
    { label: 'Instituto', route: 'instituto' },
    { label: 'Cursos', route: 'cursos' },
    { label: 'Biblioteca', route: 'biblioteca' },
    { label: 'Certificados', route: 'certificados' },
    { label: 'Inscrição', route: 'inscricao' },
  ];

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const actionLabel = user
    ? isAdmin
      ? 'Administração'
      : isProfessor
        ? 'Docente'
        : 'Meu Painel'
    : 'Entrar';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-line">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-lg sm:text-xl font-semibold tracking-tight text-navy-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-navy-700 transition-colors"
        >
          Instituto COMBAVE
        </button>

        <nav className="hidden md:flex items-center gap-7" aria-label="Navegação principal">
          {navItems.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b ${
                  active
                    ? 'text-navy-900 border-gold-500'
                    : 'text-ink-muted border-transparent hover:text-navy-900 hover:border-line-strong'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav(user ? 'painel' : 'login')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {actionLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-navy-900 hover:bg-canvas transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-line px-6 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`block w-full text-left py-2.5 text-sm font-medium border-b border-line/60 cursor-pointer ${
                currentRoute === item.route ? 'text-navy-900 font-semibold' : 'text-ink-muted'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav(user ? 'painel' : 'login')}
            className="w-full mt-3 py-2.5 px-4 bg-navy-900 text-white text-sm font-medium cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </header>
  );
}
