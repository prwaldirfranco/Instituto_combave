import { CourseCategory, IssuerType } from '../types/academic';

export interface OfficialCourseTemplate {
  id: string;
  title: string;
  slug: string;
  category: CourseCategory;
  summary: string;
  durationMonths: number;
  workloadHours: number;
  minPassingGrade: number;
  examWeight: number;
  assignmentWeight: number;
  issuerType: IssuerType;
  published: boolean;
  order: number;
  image?: string;
  modules: {
    id: string;
    order: number;
    title: string;
    description: string;
    workloadHours: number;
    requiredReading: string;
  }[];
}

export const GENERATED_IMAGES = {
  heroLibrary: '/src/assets/images/hero_seminary_library_1797858939031.jpg',
  teologiaCompleta: '/src/assets/images/course_teologia_completa_1797858939629.jpg',
  pregadores: '/src/assets/images/course_pregadores_1797858938972.jpg',
  lideranca: '/src/assets/images/course_lideranca_1797858939138.jpg',
  campusMission: '/src/assets/images/campus_mission_1797858940023.jpg',
};

export const OFFICIAL_CURRICULUM: OfficialCourseTemplate[] = [
  {
    id: 'formacao-teologica-completa',
    title: 'Formação Teológica Completa',
    slug: 'formacao-teologica-completa',
    category: 'formacao_completa',
    summary:
      'Percurso estruturado de 8 meses dedicado ao estudo sistemático das Escrituras, hermenêutica bíblica, teologia cristã e prática ministerial no serviço à igreja local.',
    durationMonths: 8,
    workloadHours: 320,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 1,
    image: GENERATED_IMAGES.teologiaCompleta,
    modules: [
      {
        id: 'ftc-mod-01',
        order: 1,
        title: 'Introdução à Teologia e Hermenêutica',
        description:
          'Fundamentos do método teológico, inspiração e autoridade das Escrituras e princípios de interpretação bíblica.',
        workloadHours: 40,
        requiredReading: 'Apostila oficial do Módulo 1 e seleção de textos introdutórios.',
      },
      {
        id: 'ftc-mod-02',
        order: 2,
        title: 'Pentateuco e História Bíblica',
        description:
          'Panorama histórico e teológico dos livros de Gênesis a Deuteronômio e da narrativa redentora de Israel.',
        workloadHours: 40,
        requiredReading: 'Leitura guiada do Pentateuco e guia cronológico do Antigo Testamento.',
      },
      {
        id: 'ftc-mod-03',
        order: 3,
        title: 'Teologia do Antigo Testamento',
        description:
          'Aliança, lei, sabedoria, profecia e promessa messiânica no conjunto das Escrituras Hebraicas.',
        workloadHours: 40,
        requiredReading: 'Apostila do Módulo 3 e leituras dirigidas sobre aliança e profecia.',
      },
      {
        id: 'ftc-mod-04',
        order: 4,
        title: 'Teologia do Novo Testamento',
        description:
          'A mensagem do Reino nos Evangelhos, Atos dos Apóstolos, teologia paulina e epístolas gerais.',
        workloadHours: 40,
        requiredReading: 'Leitura dirigida dos Evangelhos e Epístola aos Romanos.',
      },
      {
        id: 'ftc-mod-05',
        order: 5,
        title: 'Teologia Sistemática I',
        description:
          'Estudo doutrinário de Teologia Própria (Deus), Criação, Providência, Antropologia Bíblica e Hamartiologia.',
        workloadHours: 40,
        requiredReading: 'Compêndio do Módulo 5 e declarações doutrinárias históricas.',
      },
      {
        id: 'ftc-mod-06',
        order: 6,
        title: 'Teologia Sistemática II',
        description:
          'Estudo doutrinário de Cristologia, Pneumatologia e Soteriologia sob perspectiva bíblica.',
        workloadHours: 40,
        requiredReading: 'Apostila do Módulo 6 e textos de referência em Cristologia e Salvação.',
      },
      {
        id: 'ftc-mod-07',
        order: 7,
        title: 'Eclesiologia e Escatologia',
        description:
          'Natureza, missão, ordenanças e governo da igreja local, além dos fundamentos da esperança cristã.',
        workloadHours: 40,
        requiredReading: 'Apostila do Módulo 7 e estudo confessional sobre a igreja.',
      },
      {
        id: 'ftc-mod-08',
        order: 8,
        title: 'Formação Ministerial e Prática Pastoral',
        description:
          'Ética cristã, cuidado pastoral, discipulado, liturgia e exercício responsável do ministério.',
        workloadHours: 40,
        requiredReading: 'Guia de prática ministerial e síntese final do curso.',
      },
    ],
  },
  {
    id: 'escola-de-pregadores',
    title: 'Escola de Pregadores',
    slug: 'escola-de-pregadores',
    category: 'curso_livre',
    summary:
      'Capacitação bíblica e homilética para exposição fiel do texto sagrado, estruturação de sermões e comunicação clara no púlpito.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 2,
    image: GENERATED_IMAGES.pregadores,
    modules: [
      {
        id: 'edp-mod-01',
        order: 1,
        title: 'Fundamentos da Pregação Bíblica',
        description: 'Teologia da pregação, vocação do pregador e preparo espiritual.',
        workloadHours: 20,
        requiredReading: 'Apostila oficial de fundamentos homiléticos.',
      },
      {
        id: 'edp-mod-02',
        order: 2,
        title: 'Exegese Aplicada ao Sermão',
        description: 'Transição do texto bíblico à ideia central e à estrutura expositiva.',
        workloadHours: 20,
        requiredReading: 'Guia prático de análise textual e esboço.',
      },
      {
        id: 'edp-mod-03',
        order: 3,
        title: 'Comunicação e Prática de Púlpito',
        description: 'Clareza verbal, aplicação pastoral e avaliação de sermões.',
        workloadHours: 20,
        requiredReading: 'Manual de entrega e revisão de sermão escrito.',
      },
    ],
  },
  {
    id: 'lideranca-crista',
    title: 'Liderança Cristã',
    slug: 'lideranca-crista',
    category: 'curso_livre',
    summary:
      'Princípios bíblicos de liderança servidora, gestão de equipes ministeriais, tomada de decisão e integridade no serviço à igreja.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 3,
    image: GENERATED_IMAGES.lideranca,
    modules: [
      {
        id: 'lc-mod-01',
        order: 1,
        title: 'Caráter e Liderança Servidora',
        description: 'O modelo de Cristo e as qualificações bíblicas para líderes.',
        workloadHours: 20,
        requiredReading: 'Apostila sobre caráter cristão e serviço.',
      },
      {
        id: 'lc-mod-02',
        order: 2,
        title: 'Gestão de Ministérios e Equipes',
        description: 'Planejamento, delegação, comunicação saudável e resolução de conflitos.',
        workloadHours: 20,
        requiredReading: 'Guia de organização e cuidado de equipes.',
      },
      {
        id: 'lc-mod-03',
        order: 3,
        title: 'Formação de Novos Líderes',
        description: 'Discipulado multiplicador e continuidade ministerial.',
        workloadHours: 20,
        requiredReading: 'Leitura dirigida sobre mentoria bíblica.',
      },
    ],
  },
  {
    id: 'formacao-de-diaconos',
    title: 'Formação de Diáconos',
    slug: 'formacao-de-diaconos',
    category: 'curso_livre',
    summary:
      'Preparação bíblica e prática para o ofício diaconal, enfatizando serviço, misericórdia, zelo pela unidade e cooperação pastoral.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 4,
    modules: [
      {
        id: 'fd-mod-01',
        order: 1,
        title: 'Teologia do Ofício Diaconal',
        description: 'Origens bíblicas em Atos 6 e qualificações em 1 Timóteo 3.',
        workloadHours: 20,
        requiredReading: 'Estudo textual de Atos 6 e 1 Timóteo 3.',
      },
      {
        id: 'fd-mod-02',
        order: 2,
        title: 'Serviço, Misericórdia e Acolhimento',
        description: 'Ação social cristã, visitação e atenção às necessidades da igreja.',
        workloadHours: 20,
        requiredReading: 'Apostila de diaconia prática.',
      },
      {
        id: 'fd-mod-03',
        order: 3,
        title: 'Apoio Litúrgico e Administrativo',
        description: 'Ordenanças, mordomia cristã e cooperação com a liderança local.',
        workloadHours: 20,
        requiredReading: 'Manual de procedimentos da igreja local.',
      },
    ],
  },
  {
    id: 'evangelismo-e-missoes',
    title: 'Evangelismo e Missões',
    slug: 'evangelismo-e-missoes',
    category: 'curso_livre',
    summary:
      'Bases bíblicas da missão de Deus, evangelismo pessoal relacional e engajamento missionário local e transcultural.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 5,
    modules: [
      {
        id: 'em-mod-01',
        order: 1,
        title: 'Teologia Bíblica da Missão',
        description: 'A missão de Deus de Gênesis a Apocalipse e a Grande Comissão.',
        workloadHours: 20,
        requiredReading: 'Apostila de teologia da missão.',
      },
      {
        id: 'em-mod-02',
        order: 2,
        title: 'Evangelismo Pessoal e Discipulado',
        description: 'Apresentação fiel do Evangelho e acompanhamento de novos convertidos.',
        workloadHours: 20,
        requiredReading: 'Guia de conversação e discipulado inicial.',
      },
      {
        id: 'em-mod-03',
        order: 3,
        title: 'Missões Locais e Transculturais',
        description: 'Contextualização bíblica, intercessão e sustento missionário.',
        workloadHours: 20,
        requiredReading: 'Panorama de atuação missionária contemporânea.',
      },
    ],
  },
  {
    id: 'aconselhamento-pastoral',
    title: 'Aconselhamento Pastoral',
    slug: 'aconselhamento-pastoral',
    category: 'curso_livre',
    summary:
      'Introdução ao cuidado de almas fundamentado nas Escrituras, escuta responsável, acolhimento familiar e limites éticos do aconselhamento.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 6,
    modules: [
      {
        id: 'ap-mod-01',
        order: 1,
        title: 'Fundamentos do Cuidado Pastoral',
        description: 'Antropologia bíblica, sofrimento humano e consolo das Escrituras.',
        workloadHours: 20,
        requiredReading: 'Apostila de fundamentos do cuidado pastoral.',
      },
      {
        id: 'ap-mod-02',
        order: 2,
        title: 'Escuta e Condução de Atendimentos',
        description: 'Postura acolhedora, sigilo, discernimento e orientação bíblica.',
        workloadHours: 20,
        requiredReading: 'Guia de ética e escuta pastoral.',
      },
      {
        id: 'ap-mod-03',
        order: 3,
        title: 'Família, Crises e Encaminhamento',
        description: 'Apoio em crises familiares, luto e cooperação com profissionais de saúde.',
        workloadHours: 20,
        requiredReading: 'Estudos de caso e protocolos de encaminhamento.',
      },
    ],
  },
  {
    id: 'historia-da-igreja',
    title: 'História da Igreja',
    slug: 'historia-da-igreja',
    category: 'curso_livre',
    summary:
      'Percurso histórico do cristianismo desde a igreja primitiva até os movimentos contemporâneos e o desenvolvimento da tradição batista.',
    durationMonths: 3,
    workloadHours: 60,
    minPassingGrade: 7,
    examWeight: 60,
    assignmentWeight: 40,
    issuerType: 'proprio',
    published: true,
    order: 7,
    modules: [
      {
        id: 'hi-mod-01',
        order: 1,
        title: 'Igreja Antiga e Medieval',
        description: 'Pais da Igreja, concílios ecumênicos, credos e expansão cristã.',
        workloadHours: 20,
        requiredReading: 'Linha do tempo e trechos dos credos históricos.',
      },
      {
        id: 'hi-mod-02',
        order: 2,
        title: 'Reforma Protestante e Herança Batista',
        description: 'Os princípios reformados e o surgimento das igrejas batistas.',
        workloadHours: 20,
        requiredReading: 'Apostila sobre Reforma e princípios batistas.',
      },
      {
        id: 'hi-mod-03',
        order: 3,
        title: 'Cristianismo Moderno e no Brasil',
        description: 'Movimentos missionários, avivamentos e história evangélica brasileira.',
        workloadHours: 20,
        requiredReading: 'Síntese histórica do cristianismo no Brasil.',
      },
    ],
  },
];

export const INSTITUTIONAL_INFO = {
  name: 'Instituto Teológico COMBAVE',
  shortBrand: 'Instituto COMBAVE',
  organization: 'Comunidade Batista Vida Efatá (COMBAVE)',
  slogan: 'Conhecimento bíblico. Formação teológica. Serviço cristão.',
  mission:
    'Oferecer formação bíblica e teológica acessível, gratuita e rigorosa, capacitando discípulos, obreiros e líderes para servir à igreja local e anunciar o Evangelho com fidelidade e maturidade.',
  vision:
    'Ser uma referência comunitária de educação teológica online aberta ao público, unindo profundidade bíblica, responsabilidade acadêmica e vocação pastoral.',
};
