import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS = ['.pdf', '.docx'];
const ALLOWED_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export function validateAcademicFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt || (file.type && !ALLOWED_MIMES.includes(file.type))) {
    return 'Formato inválido. Envie apenas arquivos PDF (.pdf) ou Word (.docx).';
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'O arquivo excede o limite máximo de 10 MB.';
  }
  if (file.size <= 0) {
    return 'O arquivo selecionado está vazio.';
  }
  return null;
}

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

export const STORAGE_SPARK_ALTERNATIVE_NOTE =
  'No plano gratuito (Firebase Spark) com banco Firestore nomeado, recomenda-se anexar apostilas por link HTTPS externo (ex.: Google Drive, OneDrive ou repositório institucional com permissão de leitura).';

export function mapStorageError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (code === 'storage/unauthorized') {
    return 'Permissão negada no Firebase Storage. No plano gratuito sem backend de Custom Claims, utilize links HTTPS externos (ex.: Google Drive ou OneDrive com acesso controlado).';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return 'O Firebase Storage não está ativo neste projeto. Você pode anexar materiais por link HTTPS externo gratuitamente.';
  }
  if (code === 'storage/canceled') {
    return 'O envio do arquivo foi cancelado.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Tempo limite excedido ao enviar arquivo. Verifique sua conexão e tente novamente.';
  }
  return 'Falha ao enviar arquivo para o Firebase Storage. Como alternativa gratuita, utilize um link HTTPS externo.';
}

export async function uploadStudentSubmissionFile(params: {
  courseId: string;
  moduleId: string;
  studentId: string;
  file: File;
}): Promise<{ fileUrl: string; storagePath: string; fileName: string; contentType: string; fileSizeBytes: number }> {
  const validationError = validateAcademicFile(params.file);
  if (validationError) throw new Error(validationError);

  const safeName = `${Date.now()}_${sanitizeFileName(params.file.name)}`;
  const storagePath = `submissions/${params.courseId}/${params.moduleId}/${params.studentId}/${safeName}`;
  const storageRef = ref(storage, storagePath);
  const contentType =
    params.file.type ||
    (params.file.name.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

  await uploadBytes(storageRef, params.file, { contentType });
  const fileUrl = await getDownloadURL(storageRef);

  return {
    fileUrl,
    storagePath,
    fileName: params.file.name.slice(0, 180),
    contentType,
    fileSizeBytes: params.file.size,
  };
}

export async function uploadCourseMaterialFile(params: {
  courseId: string;
  moduleId: string;
  file: File;
}): Promise<{ fileUrl: string; storagePath: string; fileName: string }> {
  const validationError = validateAcademicFile(params.file);
  if (validationError) throw new Error(validationError);

  const safeName = `${Date.now()}_${sanitizeFileName(params.file.name)}`;
  const storagePath = `materials/${params.courseId}/${params.moduleId}/${safeName}`;
  const storageRef = ref(storage, storagePath);
  const contentType =
    params.file.type ||
    (params.file.name.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

  await uploadBytes(storageRef, params.file, { contentType });
  const fileUrl = await getDownloadURL(storageRef);

  return {
    fileUrl,
    storagePath,
    fileName: params.file.name.slice(0, 180),
  };
}

const MAX_LIBRARY_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export async function uploadLibraryPdfFile(params: {
  disciplineSlug: string;
  file: File;
}): Promise<{ fileUrl: string; storagePath: string; fileName: string }> {
  const lower = params.file.name.toLowerCase();
  if (!lower.endsWith('.pdf') || (params.file.type && params.file.type !== 'application/pdf')) {
    throw new Error('Formato inválido. Na Biblioteca Digital, envie apenas arquivos PDF (.pdf).');
  }
  if (params.file.size <= 0) {
    throw new Error('O arquivo selecionado está vazio.');
  }
  if (params.file.size > MAX_LIBRARY_PDF_BYTES) {
    throw new Error('O arquivo PDF excede o limite máximo de 15 MB.');
  }

  const safeFolder = sanitizeFileName(params.disciplineSlug || 'geral').toLowerCase();
  const safeName = `${Date.now()}_${sanitizeFileName(params.file.name)}`;
  const storagePath = `library/${safeFolder}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, params.file, { contentType: 'application/pdf' });
  const fileUrl = await getDownloadURL(storageRef);

  return {
    fileUrl,
    storagePath,
    fileName: params.file.name.slice(0, 180),
  };
}
