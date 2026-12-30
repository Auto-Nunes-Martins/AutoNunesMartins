import type { ServiceSlug } from './services';

type Detail = [title: string, text: string];

export type Guide = {
  lead: string;
  searchTitle?: string;
  description: string;
  action: string;
  intro: string;
  heading: string;
  details: [Detail, Detail, Detail];
  related: ServiceSlug[];
};

export const guides: Record<ServiceSlug, Guide> = {
  'consultoria-automovel': {
    description:
      'Precisa de ajuda para escolher um carro? Compare motorizações, espaço e equipamento com a nossa equipa em Castelo Branco.',
    lead: 'Comparamos consigo os modelos que se adaptam à sua rotina e ao seu orçamento.',
    heading: 'A escolha dos modelos',
    details: [
      [
        'Os seus percursos',
        'Partimos das viagens que faz e dos quilómetros que percorre por semana para comparar motorizações e consumos.',
      ],
      [
        'Espaço e equipamento',
        'Diga-nos quanto quer gastar e o que é indispensável, da caixa automática ao espaço para duas cadeiras de criança.',
      ],
      [
        'Comparação no stand',
        'Envie-nos os anúncios que guardou. Identificamos o que muda entre versões e combinamos uma visita para ver as diferenças ao vivo.',
      ],
    ],
    action: 'Pedir sugestões',
    intro: 'Gostava de receber sugestões de viaturas para o meu dia a dia.',
    related: ['retoma', 'financiamento'],
  },
  retoma: {
    description:
      'Quer dar o seu carro à retoma? Saiba que dados enviar e como avaliamos a sua viatura no stand em Castelo Branco.',
    lead: 'Avaliamos o seu carro e explicamos quanto falta pagar pela viatura que escolheu.',
    heading: 'Como avaliamos o seu carro',
    details: [
      [
        'Dados da viatura',
        'Começamos pela marca, modelo, versão, ano e quilometragem do seu carro. Indique também a viatura que procura.',
      ],
      [
        'Estado e manutenção',
        'Conte-nos que reparações fez e se há danos visíveis. Fotografias do exterior e do interior ajudam a preparar a avaliação.',
      ],
      [
        'Avaliação presencial',
        'Vemos o carro consigo no stand, explicamos como chegámos ao valor da retoma e indicamos a diferença a pagar.',
      ],
    ],
    action: 'Pedir avaliação',
    intro: 'Gostava de apresentar a minha viatura para retoma.',
    related: ['consultoria-automovel', 'financiamento'],
  },
  'revisao-e-preparacao': {
    searchTitle: 'Revisão e preparação de viaturas',
    description:
      'Saiba que registos de manutenção pode consultar e peça à equipa os detalhes da revisão e dos trabalhos previstos antes da entrega.',
    lead: 'Conheça o historial disponível e os trabalhos previstos para a sua viatura antes da entrega.',
    heading: 'Da revisão à entrega',
    details: [
      [
        'Histórico de manutenção',
        'Nos registos disponíveis, vemos quando foi feita a última revisão, com quantos quilómetros e o que foi substituído.',
      ],
      [
        'Estado atual do carro',
        'Quer saber como estão os pneus ou os travões? Indique a viatura para lhe explicarmos o que já foi verificado.',
      ],
      [
        'Preparação para a entrega',
        'Antes de combinar a recolha, confirmamos consigo os trabalhos concluídos e os que ainda estão previstos.',
      ],
    ],
    action: 'Pedir detalhes',
    intro: 'Gostava de conhecer os detalhes da revisão e preparação de uma viatura.',
    related: ['garantia', 'assistencia-pos-venda'],
  },
  garantia: {
    description:
      'Consulte as condições de garantia da viatura que lhe interessa e saiba que informações enviar à Auto Nunes Martins em caso de avaria.',
    lead: 'Esclarecemos o que a garantia cobre e como pedir ajuda se surgir um problema.',
    heading: 'A garantia da sua viatura',
    details: [
      [
        'Antes da compra',
        'Envie-nos a ligação do anúncio. Se tiver dúvidas sobre uma peça em particular, podemos verificar consigo as condições dessa viatura.',
      ],
      [
        'Na entrega',
        'Mostramos-lhe onde consultar as condições da garantia. Guarde essa informação com os documentos de compra.',
      ],
      [
        'Em caso de avaria',
        'Indique o modelo, a data de entrega e os quilómetros atuais. Diga-nos quando notou o problema e em que circunstâncias se repete.',
      ],
    ],
    action: 'Consultar garantia',
    intro: 'Gostava de conhecer por escrito a duração e a cobertura da garantia de uma viatura.',
    related: ['assistencia-pos-venda', 'revisao-e-preparacao'],
  },
  financiamento: {
    searchTitle: 'Financiamento automóvel',
    description:
      'Saiba como preparar um pedido de financiamento automóvel e comparar o efeito da entrada, da retoma e do prazo na prestação e no total a pagar.',
    lead: 'Ajudamos a perceber como a entrada e o prazo influenciam a prestação e o custo total do crédito.',
    heading: 'Como preparar o pedido',
    details: [
      [
        'Escolha da viatura',
        'Envie-nos a ligação do anúncio. Partimos do preço dessa viatura para ver consigo quanto pretende financiar.',
      ],
      [
        'Entrada e retoma',
        'Se quiser entregar o seu carro, distinguimos o valor da retoma do montante que pensa dar em dinheiro.',
      ],
      [
        'Prazo e prestação',
        'Podemos comparar prazos diferentes para perceber o que muda na prestação mensal e no total a pagar.',
      ],
    ],
    action: 'Pedir informações',
    intro: 'Gostava de conhecer as opções de entrada, prazo e prestação para uma viatura.',
    related: ['retoma', 'consultoria-automovel'],
  },
  'assistencia-pos-venda': {
    description:
      'Comprou uma viatura na Auto Nunes Martins? Peça apoio à equipa de Castelo Branco sobre a utilização do carro, documentos ou pedidos em curso.',
    lead: 'Depois da entrega, pode contar connosco para dúvidas sobre o carro ou a documentação.',
    heading: 'Apoio depois da entrega',
    details: [
      [
        'Utilização do carro',
        'Tem dúvidas sobre uma função do carro? Diga-nos o modelo, quando o recebeu e o que está a tentar fazer.',
      ],
      [
        'Documentação',
        'Se lhe faltar um documento, indique qual é. Verificamos o que já foi entregue e o que ainda está pendente.',
      ],
      [
        'Um pedido em curso',
        'Indique quando falámos e o que ficou combinado. Usamos essa referência para dar seguimento ao pedido.',
      ],
    ],
    action: 'Pedir assistência',
    intro: 'Comprei uma viatura na Auto Nunes Martins e gostaria de pedir apoio pós-venda.',
    related: ['garantia', 'revisao-e-preparacao'],
  },
};
