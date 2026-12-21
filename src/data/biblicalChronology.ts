export type ChronologySectionId =
  | 'todos'
  | 'at'
  | 'nt'
  | 'patriarcas'
  | 'juizes'
  | 'reis'
  | 'profetas'
  | 'jesus'
  | 'igreja_primitiva'
  | 'viagens_paulo';

export interface ChronologySection {
  id: ChronologySectionId;
  label: string;
  periodSummary: string;
}

export interface ChronologyMilestone {
  id: string;
  section: Exclude<ChronologySectionId, 'todos'>;
  eraGroup: 'at' | 'nt';
  period: string;
  title: string;
  description: string;
  scriptureRef: string;
}

export interface MissionaryStop {
  id: string;
  name: string;
  x: number;
  y: number;
  journey: 1 | 2 | 3;
  ref: string;
  note: string;
}

export const CHRONOLOGY_SECTIONS: ChronologySection[] = [
  { id: 'todos', label: 'Visão completa', periodSummary: 'Panorama bíblico geral' },
  { id: 'at', label: 'Antigo Testamento', periodSummary: 'Da criação ao retorno do exílio' },
  { id: 'nt', label: 'Novo Testamento', periodSummary: 'Do nascimento de Cristo ao século I' },
  { id: 'patriarcas', label: 'Patriarcas', periodSummary: 'c. 2100–1800 a.C.' },
  { id: 'juizes', label: 'Juízes', periodSummary: 'c. 1380–1050 a.C.' },
  { id: 'reis', label: 'Reis de Israel e Judá', periodSummary: 'c. 1050–586 a.C.' },
  { id: 'profetas', label: 'Profetas', periodSummary: 'c. 840–430 a.C.' },
  { id: 'jesus', label: 'Vida e ministério de Jesus', periodSummary: 'c. 6/4 a.C.–30/33 d.C.' },
  { id: 'igreja_primitiva', label: 'Igreja primitiva', periodSummary: 'c. 30–65 d.C.' },
  { id: 'viagens_paulo', label: 'Viagens de Paulo', periodSummary: 'c. 46–58 d.C.' },
];

export const CHRONOLOGY_MILESTONES: ChronologyMilestone[] = [
  // Antigo Testamento — Patriarcas
  {
    id: 'pat-1',
    section: 'patriarcas',
    eraGroup: 'at',
    period: 'c. 2100–2000 a.C.',
    title: 'Chamado de Abraão e aliança',
    description: 'Saída de Ur e Harã em direção a Canaã, com a promessa de descendência e bênção a todas as famílias da terra.',
    scriptureRef: 'Gn 12.1-9; 15.1-21',
  },
  {
    id: 'pat-2',
    section: 'patriarcas',
    eraGroup: 'at',
    period: 'c. 2066–1886 a.C.',
    title: 'Isaque e Jacó (Israel)',
    description: 'Continuidade da aliança patriarcal; Jacó recebe o nome Israel e origina as doze tribos.',
    scriptureRef: 'Gn 21–35',
  },
  {
    id: 'pat-3',
    section: 'patriarcas',
    eraGroup: 'at',
    period: 'c. 1915–1805 a.C.',
    title: 'José no Egito',
    description: 'Preservação da família de Jacó durante a grande fome e estabelecimento em Gósen.',
    scriptureRef: 'Gn 37–50',
  },
  {
    id: 'at-exodo',
    section: 'at',
    eraGroup: 'at',
    period: 'c. 1446 / 1260 a.C.',
    title: 'Êxodo e Aliança no Sinai',
    description: 'Libertação do Egito, entrega da Lei no Sinai e construção do tabernáculo (datas refletem debates cronológicos clássico e tardio).',
    scriptureRef: 'Êx 12–24; 40',
  },
  {
    id: 'at-conquista',
    section: 'at',
    eraGroup: 'at',
    period: 'c. 1406–1380 a.C.',
    title: 'Liderança de Josué e entrada em Canaã',
    description: 'Travessia do Jordão, conquista inicial e repartição da terra entre as tribos de Israel.',
    scriptureRef: 'Js 1–24',
  },
  // Juízes
  {
    id: 'jz-1',
    section: 'juizes',
    eraGroup: 'at',
    period: 'c. 1380–1150 a.C.',
    title: 'Ciclo dos juízes: Otniel, Débora e Gideão',
    description: 'Líderes levantados em períodos de opressão para libertar e julgar Israel antes da monarquia.',
    scriptureRef: 'Jz 3.7–8.35',
  },
  {
    id: 'jz-2',
    section: 'juizes',
    eraGroup: 'at',
    period: 'c. 1100–1050 a.C.',
    title: 'Sansão e transição com Samuel',
    description: 'Fim da época tribal; Samuel atua como juiz, sacerdote e profeta na preparação da monarquia.',
    scriptureRef: 'Jz 13–16; 1Sm 1–8',
  },
  // Reis de Israel e Judá
  {
    id: 'reis-1',
    section: 'reis',
    eraGroup: 'at',
    period: 'c. 1050–930 a.C.',
    title: 'Monarquia Unida: Saul, Davi e Salomão',
    description: 'Estabelecimento de Jerusalém como capital, aliança davídica e construção do primeiro Templo.',
    scriptureRef: '1Sm 10; 2Sm 7; 1Rs 6–8',
  },
  {
    id: 'reis-2',
    section: 'reis',
    eraGroup: 'at',
    period: '931 a.C.',
    title: 'Divisão do Reino (Israel e Judá)',
    description: 'Reino do Norte (Israel, capital Samaria) sob Jeroboão e Reino do Sul (Judá, capital Jerusalém) sob Roboão.',
    scriptureRef: '1Rs 12',
  },
  {
    id: 'reis-3',
    section: 'reis',
    eraGroup: 'at',
    period: '722 a.C.',
    title: 'Queda de Samaria (Reino do Norte)',
    description: 'Império Assírio conquista Israel e deporta parte da população.',
    scriptureRef: '2Rs 17.1-23',
  },
  {
    id: 'reis-4',
    section: 'reis',
    eraGroup: 'at',
    period: '586 a.C.',
    title: 'Queda de Jerusalém e Exílio Babilônico',
    description: 'Nabucodonosor destrói o Templo e leva Judá ao exílio na Babilônia.',
    scriptureRef: '2Rs 25.1-21',
  },
  // Profetas
  {
    id: 'prof-1',
    section: 'profetas',
    eraGroup: 'at',
    period: 'c. 870–750 a.C.',
    title: 'Profetas do Norte: Elias, Eliseu, Amós e Oséias',
    description: 'Chamado ao arrependimento, fidelidade à aliança e denúncia da idolatria e injustiça social.',
    scriptureRef: '1Rs 17–2Rs 13; Am 5; Os 6',
  },
  {
    id: 'prof-2',
    section: 'profetas',
    eraGroup: 'at',
    period: 'c. 740–586 a.C.',
    title: 'Isaías, Miquéias e Jeremias',
    description: 'Advertências pré-exílicas, promessas messiânicas e anúncio da nova aliança.',
    scriptureRef: 'Is 7–11; 53; Mq 5.2; Jr 31.31-34',
  },
  {
    id: 'prof-3',
    section: 'profetas',
    eraGroup: 'at',
    period: 'c. 593–430 a.C.',
    title: 'Profetas exílicos e pós-exílicos',
    description: 'Ezequiel e Daniel no exílio; Ageu, Zacarias e Malaquias no retorno e reconstrução de Jerusalém.',
    scriptureRef: 'Ez 36–37; Dn 7; Ag 1; Zc 9; Ml 4',
  },
  {
    id: 'at-retorno',
    section: 'at',
    eraGroup: 'at',
    period: 'c. 538–432 a.C.',
    title: 'Retorno do exílio: Zorobabel, Esdras e Neemias',
    description: 'Decreto de Ciro, reconstrução do segundo Templo e reforma religiosa e urbana.',
    scriptureRef: 'Ed 1–10; Ne 1–13',
  },
  // Novo Testamento — Vida e ministério de Jesus
  {
    id: 'jes-1',
    section: 'jesus',
    eraGroup: 'nt',
    period: 'c. 6/4 a.C.',
    title: 'Encarnação e nascimento em Belém',
    description: 'Cumprimento das promessas messiânicas sob o reinado de Herodes, o Grande.',
    scriptureRef: 'Mt 1–2; Lc 1–2',
  },
  {
    id: 'jes-2',
    section: 'jesus',
    eraGroup: 'nt',
    period: 'c. 26/27–30 d.C.',
    title: 'Batismo, pregação do Reino e milagres',
    description: 'Ministério público na Galileia, Judeia e Pereia; chamado dos doze apóstolos e Sermão do Monte.',
    scriptureRef: 'Mt 3–7; Mc 1–10; Lc 3–19; Jo 1–12',
  },
  {
    id: 'jes-3',
    section: 'jesus',
    eraGroup: 'nt',
    period: 'c. 30/33 d.C.',
    title: 'Crucificação, ressurreição e ascensão',
    description: 'Obra redentora na Páscoa em Jerusalém, aparições pós-ressurreição e Grande Comissão.',
    scriptureRef: 'Mt 26–28; Lc 22–24; Jo 18–21; At 1.1-11',
  },
  // Igreja Primitiva
  {
    id: 'ig-1',
    section: 'igreja_primitiva',
    eraGroup: 'nt',
    period: 'c. 30/33 d.C.',
    title: 'Pentecostes e nascimento da Igreja',
    description: 'Derramamento do Espírito Santo, pregação de Pedro e comunhão apostólica em Jerusalém.',
    scriptureRef: 'At 2.1-47',
  },
  {
    id: 'ig-2',
    section: 'igreja_primitiva',
    eraGroup: 'nt',
    period: 'c. 34–46 d.C.',
    title: 'Expansão, Estêvão, Filipe e conversão de Saulo',
    description: 'Perseguição impulsiona o evangelho para Judeia e Samaria; encontro de Cornélio abre a missão aos gentios.',
    scriptureRef: 'At 6–11',
  },
  {
    id: 'ig-3',
    section: 'igreja_primitiva',
    eraGroup: 'nt',
    period: 'c. 49 d.C.',
    title: 'Concílio de Jerusalém',
    description: 'Confirmação de que a salvação é pela graça mediante a fé, sem imposição da circuncisão aos gentios.',
    scriptureRef: 'At 15.1-35',
  },
  // Viagens missionárias de Paulo
  {
    id: 'paulo-1',
    section: 'viagens_paulo',
    eraGroup: 'nt',
    period: 'c. 46–48 d.C.',
    title: '1ª Viagem Missionária (Chipre e Galácia)',
    description: 'Enviados de Antioquia, Paulo e Barnabé fundam igrejas em Antioquia da Pisídia, Icônio, Listra e Derbe.',
    scriptureRef: 'At 13–14',
  },
  {
    id: 'paulo-2',
    section: 'viagens_paulo',
    eraGroup: 'nt',
    period: 'c. 49–52 d.C.',
    title: '2ª Viagem Missionária (Macedônia e Acaia)',
    description: 'O evangelho chega à Europa: Filipos, Tessalônica, Bereia, Atenas e Corinto.',
    scriptureRef: 'At 15.36–18.22',
  },
  {
    id: 'paulo-3',
    section: 'viagens_paulo',
    eraGroup: 'nt',
    period: 'c. 53–57 d.C.',
    title: '3ª Viagem Missionária (Éfeso e consolidação)',
    description: 'Ministério prolongado em Éfeso, fortalecimento das igrejas da Ásia, Macedônia e Grécia e coleta para Jerusalém.',
    scriptureRef: 'At 18.23–21.17',
  },
  {
    id: 'nt-patmos',
    section: 'nt',
    eraGroup: 'nt',
    period: 'c. 60–95 d.C.',
    title: 'Epístolas tardias, prisão em Roma e Apocalipse',
    description: 'Consolidação da doutrina apostólica no século I e revelação confiada a João em Patmos.',
    scriptureRef: 'At 28; 2Tm 4; Ap 1.9',
  },
];

// Coordenadas esquemáticas do Mediterrâneo Oriental para visualização didática das rotas de Paulo
export const PAUL_JOURNEY_STOPS: MissionaryStop[] = [
  { id: 'antioquia', name: 'Antioquia', x: 520, y: 185, journey: 1, ref: 'At 13.1-3', note: 'Base missionária de envio' },
  { id: 'chipre', name: 'Chipre', x: 455, y: 220, journey: 1, ref: 'At 13.4-12', note: 'Salamina e Pafos' },
  { id: 'listra', name: 'Icônio / Listra', x: 410, y: 135, journey: 1, ref: 'At 14.1-20', note: 'Região da Galácia' },
  { id: 'efeso', name: 'Éfeso', x: 300, y: 155, journey: 3, ref: 'At 19.1-10', note: 'Centro da 3ª viagem (c. 3 anos)' },
  { id: 'filipos', name: 'Filipos', x: 245, y: 80, journey: 2, ref: 'At 16.12-40', note: 'Primeira igreja na Europa' },
  { id: 'tessalonica', name: 'Tessalônica', x: 195, y: 95, journey: 2, ref: 'At 17.1-9', note: 'Macedônia' },
  { id: 'atenas', name: 'Atenas', x: 205, y: 170, journey: 2, ref: 'At 17.16-34', note: 'Discurso no Areópago' },
  { id: 'corinto', name: 'Corinto', x: 170, y: 190, journey: 2, ref: 'At 18.1-18', note: '1 ano e 6 meses de ministério' },
  { id: 'jerusalem', name: 'Jerusalém', x: 510, y: 270, journey: 3, ref: 'At 21.15-17', note: 'Retorno e entrega da coleta' },
];
