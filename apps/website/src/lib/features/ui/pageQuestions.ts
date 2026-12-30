import type { ServiceSlug } from '../services/services';

export type Question = { question: string; answer: string };

export const contactQuestions: Question[] = [
  {
    question: 'A que stand devo ir?',
    answer: 'Envie-nos o anúncio ou indique a marca e o modelo. Confirmamos em qual dos dois stands de Castelo Branco pode ver a viatura.',
  },
  {
    question: 'Como marco uma visita?',
    answer: 'Ligue-nos ou escolha «Enviar mensagem». Indique o dia e a hora que prefere e aguarde a confirmação da equipa.',
  },
  {
    question: 'Posso ir num feriado?',
    answer: 'Nos feriados, só atendemos por marcação. Combine a visita connosco antes de se deslocar.',
  },
];

export const catalogQuestions: Question[] = [
  {
    question: 'Porque falta uma marca?',
    answer: 'Escolha «Limpar filtros» e volte a abrir a lista de marcas. O preço ou o ano que selecionou podem estar a excluir alguns modelos.',
  },
  {
    question: 'Onde ficam os favoritos?',
    answer: 'Use o coração na viatura e abra os favoritos no mesmo navegador. Se mudar de dispositivo, a seleção não acompanha a mudança.',
  },
  {
    question: 'Como comparo dois carros?',
    answer: 'Selecione «Comparar» nas duas viaturas e abra a comparação no menu. Pode ver lado a lado o preço, os quilómetros e o equipamento.',
  },
];

export const serviceQuestions = {
  'consultoria-automovel': [
    {
      question: 'Já preciso de ter um modelo?',
      answer: 'Pode começar pela sua rotina. Diga-nos onde costuma conduzir, quem viaja consigo e quanto quer gastar. A partir daí, procuramos opções consigo.',
    },
    {
      question: 'Como comparo duas versões?',
      answer: 'Envie-nos os dois anúncios e diga-nos o que mais valoriza. Por exemplo, podemos ver se ambas têm câmara traseira ou se a bagageira tem o espaço de que precisa.',
    },
    {
      question: 'O carro cabe na garagem?',
      answer: 'Meça a largura da entrada e o comprimento útil da garagem. Com a referência da viatura, ajudamos a comparar essas medidas com as do carro, incluindo os espelhos.',
    },
  ],
  retoma: [
    {
      question: 'Que fotografias envio?',
      answer: 'Fotografe a frente, a traseira, os dois lados e o interior com boa luz. Inclua o painel com os quilómetros e um pormenor de cada dano visível.',
    },
    {
      question: 'O exemplo é uma proposta?',
      answer: 'Não. Os valores do exemplo só mostram como calcular a diferença a pagar. Para avaliar o seu carro, precisamos de o ver no stand.',
    },
    {
      question: 'Levo o registo da revisão?',
      answer: 'Se tiver a fatura ou o registo da oficina, traga-o consigo. A data, os quilómetros e as peças substituídas ajudam a perceber a manutenção que já fez.',
    },
  ],
  'revisao-e-preparacao': [
    {
      question: 'Há registo da última revisão?',
      answer: 'Indique-nos a viatura. Consultamos os registos disponíveis e dizemos-lhe que informação existe sobre a data, os quilómetros e os trabalhos realizados.',
    },
    {
      question: 'O que falta fazer no carro?',
      answer: 'Se tem uma dúvida concreta, por exemplo sobre os pneus, mencione-a no pedido. A equipa distingue o que já verificou do que está previsto antes da entrega.',
    },
    {
      question: 'O carro tem duas chaves?',
      answer: 'O número de chaves varia de carro para carro. Envie-nos o anúncio para confirmarmos quantas acompanham essa viatura.',
    },
  ],
  garantia: [
    {
      question: 'Esta peça está coberta?',
      answer: 'Indique a peça e a viatura em causa. A equipa consulta as condições e as exclusões aplicáveis antes de lhe dar uma resposta.',
    },
    {
      question: 'Onde vejo o prazo?',
      answer: 'Consulte a data de início e o prazo nos documentos da garantia. Se não os encontrar, diga-nos qual é o carro e quando o recebeu.',
    },
    {
      question: 'E se a falha for ocasional?',
      answer: 'Ao comunicar a avaria, descreva o que acontece, quando notou a falha e em que situações se repete. Se apareceu um aviso no painel, inclua o texto do aviso.',
    },
  ],
  financiamento: [
    {
      question: 'Como indico a entrada?',
      answer: 'Diga-nos quanto pensa dar em dinheiro. Se também tiver uma retoma, indique o carro à parte para distinguirmos os dois valores.',
    },
    {
      question: 'Posso comparar dois prazos?',
      answer: 'Sim. Envie o anúncio, a entrada que tem em mente e os dois prazos. Podemos ver consigo a prestação e o total a pagar em cada opção.',
    },
    {
      question: 'Já estou a pedir crédito?',
      answer: 'O formulário serve para pedir informações. As condições de financiamento dependem da análise do pedido.',
    },
  ],
  'assistencia-pos-venda': [
    {
      question: 'Como retomo um pedido?',
      answer: 'Diga-nos quando falou com a equipa, qual era o assunto e o que ficou combinado. Se tiver a mensagem anterior, pode responder na mesma conversa.',
    },
    {
      question: 'Falta um documento?',
      answer: 'Indique o documento que procura, a viatura e a data de entrega. Verificamos o que já recebeu e o que está pendente.',
    },
    {
      question: 'Como explico a minha dúvida?',
      answer: 'Identifique o modelo e a função que quer utilizar. Por exemplo, se não conseguir ligar o telemóvel ao carro, diga-nos em que passo ficou e o que aparece no ecrã.',
    },
  ],
} satisfies Record<ServiceSlug, Question[]>;
