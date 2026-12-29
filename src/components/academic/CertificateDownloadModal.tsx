import React, { useEffect, useRef, useState } from 'react';
import { Download, FileImage, X } from 'lucide-react';
import {
  downloadCertificateAsPdf,
  downloadCertificateAsPng,
  renderCertificateToCanvas,
} from '../../lib/certificateGenerator';
import { CertificateRecord } from '../../types/academic';

interface CertificateDownloadModalProps {
  certificate: CertificateRecord;
  onClose: () => void;
}

export function CertificateDownloadModal({
  certificate,
  onClose,
}: CertificateDownloadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [downloading, setDownloading] = useState<'pdf' | 'png' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setRendering(true);
    setError(null);
    if (!canvasRef.current) return;
    renderCertificateToCanvas(certificate, canvasRef.current)
      .catch(() => {
        if (active) setError('Não foi possível renderizar a prévia do certificado.');
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [certificate]);

  async function handleDownloadPdf() {
    setDownloading('pdf');
    setError(null);
    try {
      await downloadCertificateAsPdf(certificate);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar o PDF do certificado.'
      );
    } finally {
      setDownloading(null);
    }
  }

  async function handleDownloadPng() {
    setDownloading('png');
    setError(null);
    try {
      await downloadCertificateAsPng(certificate);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar a imagem do certificado.'
      );
    } finally {
      setDownloading(null);
    }
  }

  const canDownload = certificate.status === 'emitido';

  return (
    <div className="fixed inset-0 z-50 bg-navy-950/80 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-navy-900 w-full max-w-5xl max-h-[94vh] flex flex-col">
        <div className="bg-navy-900 text-white px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-gold-300 font-medium">Modelo Oficial de Certificado</p>
            <h2 className="font-display text-xl font-semibold mt-0.5">
              {certificate.courseTitle}
            </h2>
            <p className="text-xs text-white/75 font-mono mt-1">
              Nº {certificate.certificateNumber} · Código {certificate.authenticityCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white cursor-pointer"
            aria-label="Fechar certificado"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4 bg-canvas">
          {error && (
            <div className="bg-white border border-red-700/40 p-3 text-sm text-red-900">
              {error}
            </div>
          )}

          {!canDownload && (
            <div className="bg-white border border-red-700/40 p-3 text-sm text-red-900">
              Este certificado consta como <strong>revogado</strong> e não está disponível para download oficial.
            </div>
          )}

          <div className="bg-white border border-line p-3 shadow-sm">
            {rendering && (
              <p className="text-xs text-ink-muted text-center py-2">
                Preparando prévia em alta resolução...
              </p>
            )}
            <canvas
              ref={canvasRef}
              className="w-full h-auto block border border-line/60"
              aria-label={`Prévia do certificado de ${certificate.studentName}`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-ink-muted">
              A autenticidade deste certificado pode ser confirmada publicamente pelo código{' '}
              <span className="font-mono font-semibold text-navy-900">
                {certificate.authenticityCode}
              </span>
              .
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {canDownload && (
                <>
                  <button
                    type="button"
                    disabled={downloading !== null}
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-navy-900 text-navy-900 bg-white text-xs font-semibold hover:bg-navy-900 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <FileImage className="w-4 h-4" />
                    {downloading === 'png' ? 'Gerando PNG...' : 'Baixar imagem (PNG)'}
                  </button>
                  <button
                    type="button"
                    disabled={downloading !== null}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {downloading === 'pdf' ? 'Gerando PDF...' : 'Baixar certificado (PDF)'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 border border-line-strong text-xs text-ink-muted hover:text-navy-900 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
