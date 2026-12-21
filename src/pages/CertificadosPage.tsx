import React, { useState } from 'react';
import { CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { verifyCertificateCode } from '../lib/firestoreService';
import { CertificateVerification } from '../types/academic';

export function CertificadosPage() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [result, setResult] = useState<CertificateVerification | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setResult(null);
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length < 6) {
      setErrorMsg('Informe um código de autenticidade válido (mínimo 6 caracteres).');
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const found = await verifyCertificateCode(trimmed);
      setResult(found);
    } catch {
      setErrorMsg('Não foi possível consultar o banco de dados agora. Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-canvas min-h-[70vh]">
      <section className="bg-navy-900 text-white">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <p className="text-sm font-medium text-gold-300 mb-2">Consulta Pública</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white mb-3">
            Validação de certificados
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Digite o código de autenticidade impresso no certificado digital para confirmar sua
            emissão oficial, carga horária e origem institucional.
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-6 py-14">
        <form onSubmit={handleValidate} className="bg-white border border-line p-8">
          <label
            htmlFor="cert-code"
            className="block text-sm font-semibold text-navy-900 mb-2"
          >
            Código de autenticidade
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="cert-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex.: ITC-2026-AB12CD34"
              className="flex-1 px-4 py-2.5 border border-line-strong bg-white text-sm font-mono text-navy-900 placeholder:text-ink-subtle focus:outline-none focus:border-navy-900"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              {loading ? 'Validando...' : 'Validar'}
            </button>
          </div>
          {errorMsg && <p className="text-sm text-red-800 mt-3">{errorMsg}</p>}
          <p className="text-xs text-ink-subtle mt-4 leading-relaxed">
            A consulta pública é realizada por código exato para proteger a privacidade dos alunos e
            distinguir certificados próprios do COMBAVE daqueles emitidos por instituições parceiras.
          </p>
        </form>

        {searched && !loading && !errorMsg && !result && (
          <div className="mt-6 bg-white border border-line p-6 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-navy-900 mb-1">
                Certificado não localizado
              </h2>
              <p className="text-sm text-ink-muted">
                Nenhum registro corresponde ao código informado. Confira os caracteres e tente
                novamente.
              </p>
            </div>
          </div>
        )}

        {result && (
          <div className="mt-6 bg-white border border-gold-500 p-8">
            <div className="flex items-start gap-3 pb-5 border-b border-line mb-5">
              <CheckCircle2
                className={`w-6 h-6 shrink-0 mt-0.5 ${
                  result.status === 'emitido' ? 'text-emerald-700' : 'text-red-700'
                }`}
              />
              <div>
                <h2 className="font-display text-xl font-semibold text-navy-900">
                  {result.status === 'emitido'
                    ? 'Certificado autêntico e válido'
                    : 'Certificado revogado'}
                </h2>
                <p className="text-xs text-ink-subtle font-mono mt-0.5">
                  Nº {result.certificateNumber} · Código {result.authenticityCode}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-ink-subtle">Aluno(a)</dt>
                <dd className="font-semibold text-navy-900 mt-0.5">{result.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Curso</dt>
                <dd className="font-semibold text-navy-900 mt-0.5">{result.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Carga horária</dt>
                <dd className="font-medium text-ink tabular-nums mt-0.5">
                  {result.workloadHours} horas
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Data de conclusão</dt>
                <dd className="font-medium text-ink tabular-nums mt-0.5">{result.completedAt}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Origem da certificação</dt>
                <dd className="font-medium text-ink mt-0.5">
                  {result.issuerType === 'parceiro'
                    ? `Instituição parceira (${result.partnerInstitution || 'Conveniada'})`
                    : 'Própria — Instituto Teológico COMBAVE'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Assinatura institucional</dt>
                <dd className="font-medium text-ink mt-0.5">{result.institutionalSignature}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
