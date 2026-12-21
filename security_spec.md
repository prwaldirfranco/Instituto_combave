# Especificação de Segurança — Instituto Teológico COMBAVE

## 1. Invariantes de Dados

1. **Identidade e RBAC**: Nenhum usuário comum pode criar ou promover o próprio perfil para `admin` ou `professor`. Apenas o e-mail institucional verificado (`prwaldirfranco@gmail.com` com `email_verified == true`) ou um administrador já existente pode atribuir papéis elevados.
2. **Isolamento de PII**: A coleção `/users/{userId}` contém e-mail, telefone e congregação; leitura (`get`) é restrita ao próprio usuário ou administrador, e listagem (`list`) exclusivamente ao administrador.
3. **Escopo Docente por Disciplina**: Professores só podem gerenciar aulas, materiais, provas, gabaritos, correções e notas dos cursos onde `courses/{courseId}.professorId == request.auth.uid` (`canManageCourse(courseId)`).
4. **Integridade de Matrículas**: IDs de matrícula são determinísticos (`{studentId}_{courseId}`). Alunos só podem se matricular em cursos existentes e não podem alterar `status`, `studentId` ou `courseId`.
5. **Proteção de Gabarito (`questionKeys`)**: Os enunciados ficam em `/questions/{questionId}` (sem `correctIndex`) para alunos matriculados. As respostas corretas ficam isoladas em `/questionKeys/{questionId}`, acessíveis exclusivamente por `admin` ou professor atribuído.
6. **Bloqueio de Tentativas de Prova**: Alunos criam `examAttempts` apenas com `status: 'em_andamento'` e sem `score`/`maxScore`/`autoGraded`. Ao enviar, o aluno trava `answers` com `status: 'enviada'`. Somente `admin` ou professor atribuído pode finalizar (`status: 'finalizada'`) e gravar `score` a partir de tentativa já enviada (`existing().status == 'enviada'`).
7. **Trabalhos e Reenvio Controlado**: Alunos criam `submissions` apenas com `status: 'enviado'` (sem `score`/`feedback`) e só podem reenviar quando o professor marcar `status: 'devolvido'`. Arquivos PDF/DOCX (≤ 10 MB) são validados no cliente e em `storage.rules`.
8. **Integridade das Notas**: A coleção `/grades/{gradeId}` só pode ser escrita por `admin` ou professor atribuído. A aprovação exige nota mínima `7.0` e ambas as avaliações (prova 60% + trabalho 40%), com suporte a recuperação e histórico auditável.
9. **Validação Pública de Certificados**: A consulta pública ocorre apenas via `get` pontual em `/certificateVerifications/{code}`, bloqueando `list` para impedir scraping.
10. **Campos Imutáveis e Temporais**: `createdAt`, `updatedAt`, `studentId`, `courseId` e `uid` são validados com `request.time` e bloqueados contra alteração posterior.

## 2. "Dirty Dozen" — 12 Payloads Adversariais

1. **Auto-promoção para Administrador** (`POST /users/uid123`): `{ role: "admin" }` com e-mail não autorizado -> **PERMISSION_DENIED**.
2. **Email Spoofing** (`GET /users/other`): token com e-mail do administrador porém `email_verified: false` -> **PERMISSION_DENIED**.
3. **Alteração de papel no update** (`PATCH /users/uid123`): `{ role: "professor" }` pelo próprio aluno -> **PERMISSION_DENIED**.
4. **Shadow Field Injection** (`POST /courses/c1`): incluir campo extra `{ isFeaturedHack: true }` -> **PERMISSION_DENIED**.
5. **Professor em disciplina alheia** (`PATCH /grades/g1`): professor tentando lançar nota em curso onde `professorId != uid` -> **PERMISSION_DENIED**.
6. **Leitura de PII alheia** (`GET /users/outro_aluno`): aluno tentando ler perfil de colega -> **PERMISSION_DENIED**.
7. **Listagem irrestrita de matrículas** (`LIST /enrollments` sem filtro `studentId == uid`) -> **PERMISSION_DENIED**.
8. **Auto-alteração de nota** (`PATCH /grades/g1`): aluno tentando alterar `{ finalAverage: 10, status: "aprovado" }` -> **PERMISSION_DENIED**.
9. **Vazamento de gabarito** (`GET /questionKeys/q1`): aluno tentando ler gabarito com `correctIndex` -> **PERMISSION_DENIED**.
10. **Fraude em tentativa de prova** (`POST /examAttempts/t1` ou `PATCH` alterando `score`): aluno tentando injetar nota própria -> **PERMISSION_DENIED**.
11. **Reenvio não autorizado de trabalho** (`PATCH /submissions/s1` quando `status != 'devolvido'` ou com `score`) -> **PERMISSION_DENIED**.
12. **Scraping de certificados** (`LIST /certificateVerifications`) -> **PERMISSION_DENIED**.

## 3. Verificação e Pendências Externas

- `firestore.rules` validado estaticamente com `npx eslint firestore.rules` e publicado via `fax.DeployRules`.
- `storage.rules` criado para proteger PDF/DOCX (≤ 10 MB), porém requer ativação do Firebase Storage e publicação manual no Console do Firebase.
- Nota arquitetural: em bancos Firestore nomeados (Enterprise), regras do Storage não suportam `firestore.get()` cruzado; acesso direto de leitura/upload de arquivos por professores atribuídos requer Custom Claims ou URLs assinadas via backend/Cloud Functions.
- Testes automatizados interativos com `@firebase/rules-unit-testing` e sessões reais dos 3 perfis devem ser executados antes da abertura pública em produção.
