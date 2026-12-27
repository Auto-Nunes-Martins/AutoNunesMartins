export const services = [
  {
    slug: 'consultoria-automovel',
    title: 'Consultoria automóvel',
    short: 'Consultoria',
    copy: 'Conte-nos o que procura no seu próximo automóvel.',
  },
  {
    slug: 'retoma',
    title: 'Retoma do seu veículo',
    short: 'Retoma',
    copy: 'Fale connosco sobre a viatura que quer trocar.',
  },
  {
    slug: 'revisao-e-preparacao',
    title: 'Revisão e preparação',
    short: 'Preparação',
    copy: 'Conheça os detalhes da preparação da sua viatura.',
  },
  {
    slug: 'garantia',
    title: 'Viaturas com garantia',
    short: 'Garantia',
    copy: 'Esclareça a cobertura e as condições da garantia.',
  },
  {
    slug: 'financiamento',
    title: 'Financiamento',
    short: 'Financiamento',
    copy: 'Converse com a equipa sobre financiamento e condições.',
  },
  {
    slug: 'assistencia-pos-venda',
    title: 'Assistência pós-venda',
    short: 'Pós-venda',
    copy: 'A conversa continua também depois da compra.',
  },
] as const;
export type ServiceSlug = (typeof services)[number]['slug'];
export const servicePath = (slug: ServiceSlug) => '/servicos/' + slug;
