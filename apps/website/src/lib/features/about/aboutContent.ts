import { facade1, facade2 } from '$lib/localPhotos';

export type TeamMember = {
  name: string;
  text: string;
  phone: { display: string; international: string } | null;
  email: string | null;
  exampleContact?: boolean;
};

/** Editorial prototype. Verify the history, people and claims before publication. */
export const aboutContent = {
  introduction:
    'Somos um stand independente e familiar. Ajudamos a comparar viaturas e a escolher com tempo, da primeira conversa à entrega.',
  heroImage: {
    id: facade1.src,
    srcset: facade1.srcset,
    avif: facade1.avif,
    avifSrcset: facade1.avifSrcset,
    alt: 'Fachada da Auto Nunes Martins com toldos vermelhos e viaturas em exposição no exterior',
  },
  origins: {
    title: 'Um projeto de família. Dois stands.',
    paragraphs: [
      'Ao longo dos anos, mudaram os carros e cresceu a equipa. Mantivemos o hábito de ouvir quem nos visita antes de sugerir uma viatura.',
    ],
  },
  history: [
    {
      year: '2011',
      title: 'Abrimos as portas.',
      text: 'Começámos em Castelo Branco, com uma pequena seleção de automóveis.',
    },
    {
      year: '2017',
      title: 'Novas marcas.',
      text: 'Alargámos a oferta e reforçámos a preparação de cada viatura.',
    },
    {
      year: 'Hoje',
      title: 'Do catálogo à visita.',
      text: 'Pode comparar os carros online e conhecê-los nos nossos dois espaços.',
    },
  ],
  approach: {
    title: 'Antes da sua visita.',
    paragraphs: [
      'Conhecemos cada automóvel, cuidamos da sua apresentação e reunimos a informação que ajuda a comparar os carros.',
      'No stand, mostramos os pormenores de cada modelo e esclarecemos as suas dúvidas.',
    ],
    image: facade2.src,
    srcset: facade2.srcset,
    avif: facade2.avif,
    avifSrcset: facade2.avifSrcset,
    alt: 'Segundo stand da Auto Nunes Martins numa esquina, com fachada envidraçada e viaturas no interior',
  },
  teamIntroduction:
    'Fale diretamente com a nossa equipa para saber mais sobre uma viatura ou combinar uma visita.',
  essence: {
    eyebrow: 'A NOSSA ESSÊNCIA',
    lead: 'A confiança começa',
    middle: 'nas pessoas',
    highlight: 'que o acompanham.',
  },
  team: [
    {
      name: 'João Nunes',
      text: '',
      phone: { display: '964 243 323', international: '+351964243323' },
      email: 'geral@autonunesmartins.pt',
    },
    {
      name: 'Diogo Nunes',
      text: '',
      phone: { display: '968 392 633', international: '+351968392633' },
      email: 'diogomn99@gmail.com',
    },
    {
      name: 'Alexandre Nunes',
      text: '',
      phone: { display: '966 955 140', international: '+351966955140' },
      email: 'alex_nunes95@hotmail.com',
    },
  ] satisfies TeamMember[],
};
