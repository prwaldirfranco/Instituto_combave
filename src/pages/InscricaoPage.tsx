import { ArrowRight, Check } from 'lucide-react';
import { INSTITUTIONAL_INFO } from '../data/officialCurriculum';
import { useAuth } from '../context/AuthContext';
import { AppRoute } from '../components/Navbar';

export function InscricaoPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { user } = useAuth();

  return (
    <div className="bg-canvas min-h-[70vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <p className="text-sm font-medium text-gold-300 mb-2">Inscrição Gratuita</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white mb-3">
            Ingresse no {INSTITUTIONAL_INFO.name}
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Aberto ao público em geral, sem cobrança de mensalidades e sem necessidade de cartão de
            crédito.
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 bg-white border border-line p-8">
          <h2 className="font-display text-2xl font-semibold text-navy-900 mb-6">
            Como funciona a matrícula
          </h2>
          <ol className="space-y-6">
            {[
              {
                step: '01',
                title: 'Crie sua conta de aluno',
                text: 'Entre com sua conta Google ou cadastre-se com e-mail e senha. Por segurança, contas criadas com e-mail precisam ser confirmadas antes de registrar matrículas.',
              },
              {
                step: '02',
                title: 'Escolha o curso desejado',
                text: 'Selecione a Formação Teológica Completa (8 meses) ou qualquer um dos 6 Cursos Livres de três meses disponíveis no catálogo.',
              },
              {
                step: '03',
                title: 'Estude e acompanhe seu progresso',
                text: 'No Painel do Aluno, consulte os módulos matriculados, progresso percentual, notas, média geral e certificados digitais emitidos.',
              },
            ].map((item) => (
              <li key={item.step} className="flex gap-4 pb-6 border-b border-line last:border-b-0 last:pb-0">
                <span className="font-mono text-sm font-semibold text-gold-700 tabular-nums mt-0.5 shrink-0">
                  {item.step}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-navy-900 mb-1">{item.title}</h3>
                  <p className="text-sm text-ink-muted leading-relaxed">{item.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 pt-6 border-t border-line flex flex-wrap gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('cursos')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
              >
                Escolher curso para matrícula
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
              >
                Criar conta ou entrar
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <aside className="lg:col-span-5 bg-white border border-line p-8 h-fit">
          <h2 className="font-display text-xl font-semibold text-navy-900 mb-5">
            Compromisso do estudante
          </h2>
          <ul className="space-y-3 text-sm text-ink-muted">
            {[
              'Acesso gratuito e aberto a todas as denominações cristãs.',
              'Realização obrigatória da prova (60%) e do trabalho acadêmico (40%) em cada módulo.',
              'Nota mínima de 7,0 para aprovação modular.',
              'Respeito às normas de integridade acadêmica e convivência cristã.',
              'Certificado digital emitido com código de autenticidade após conclusão.',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-gold-700 shrink-0 mt-0.5" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
