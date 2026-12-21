import { INSTITUTIONAL_INFO } from '../data/officialCurriculum';
import { BrandEmblem } from './BrandMark';
import { AppRoute } from './Navbar';

export function Footer({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const go = (route: AppRoute) => {
    onNavigate(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-navy-950 text-white border-t border-navy-800">
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-navy-800/80">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3 mb-4">
              <BrandEmblem className="w-9 h-9 text-white shrink-0" />
              <div>
                <p className="font-display text-lg font-semibold leading-tight text-white">
                  {INSTITUTIONAL_INFO.name}
                </p>
                <p className="text-xs text-gold-300 mt-0.5">{INSTITUTIONAL_INFO.organization}</p>
              </div>
            </div>
            <p className="text-sm text-white/75 leading-relaxed max-w-sm">
              {INSTITUTIONAL_INFO.slogan}
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-sm font-semibold text-gold-300 mb-3">Portal</h3>
            <ul className="space-y-2 text-sm text-white/75">
              <li>
                <button type="button" onClick={() => go('home')} className="hover:text-white transition-colors cursor-pointer">
                  Página inicial
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('instituto')} className="hover:text-white transition-colors cursor-pointer">
                  Apresentação e missão
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('cursos')} className="hover:text-white transition-colors cursor-pointer">
                  Cursos disponíveis
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('biblioteca')} className="hover:text-white transition-colors cursor-pointer">
                  Biblioteca Teológica
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('inscricao')} className="hover:text-white transition-colors cursor-pointer">
                  Inscrição gratuita
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-sm font-semibold text-gold-300 mb-3">Acesso Acadêmico</h3>
            <ul className="space-y-2 text-sm text-white/75">
              <li>
                <button type="button" onClick={() => go('login')} className="hover:text-white transition-colors cursor-pointer">
                  Entrar ou criar conta
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('certificados')} className="hover:text-white transition-colors cursor-pointer">
                  Validar certificado
                </button>
              </li>
              <li className="pt-2 text-xs text-white/60 leading-relaxed">
                Ensino teológico digital, gratuito e aberto ao público. Média de aprovação 7,0 (Prova 60% · Trabalho 40%).
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-white/55">
          <p>© {new Date().getFullYear()} {INSTITUTIONAL_INFO.name} · {INSTITUTIONAL_INFO.organization}</p>
          <p>Todos os direitos reservados</p>
        </div>
      </div>
    </footer>
  );
}
