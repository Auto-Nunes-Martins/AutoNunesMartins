// Only called from the isolated preview after verifying the loopback cluster and database.
export async function examples(db) {
  const now = new Date();
  const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(now);
  const day = (delta) => new Date(Date.parse(localDay + 'T00:00:00Z') + 86400000 * delta);
  const ago = (minutes) => new Date(+now - minutes * 60000);
  const catalogue = [5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  const key = (kind, i) =>
    kind === 'vehicle' && catalogue.includes(i)
      ? 'c' + String(i).padStart(24, '0')
      : kind === 'request'
        ? 'cc940d54-0234-4572-8857-' + String(i).padStart(12, '0')
        : kind + String(i).padStart(6, '0');
  const photo = (i) =>
    key('vehicle', i) + '/bd700000-abcd-40eb-8040-' + String(i % 9).padStart(12, '0') + '.webp';
  const fleet = [
    ['Peugeot', '3008 BlueHDi Allure', 2021, 'DIESEL', 22950],
    ['Renault', 'Clio TCe Intens', 2022, 'GASOLINE', 15750],
    ['Mazda', 'CX-30 Skyactiv-G', 2021, 'HYBRID', 23900],
    ['BMW', '320d Touring', 2021, 'DIESEL', 32490],
    ['Peugeot', '208 PureTech', 2022, 'GASOLINE', 16800],
    ['Volkswagen', 'Golf 1.5 TSI', 2020, 'GASOLINE', 19500],
    ['Volvo', 'XC40 T3', 2022, 'GASOLINE', 31850],
    ['MINI', 'Cooper', 2022, 'GASOLINE', 23750],
    ['Audi', 'A3 Sportback', 2021, 'DIESEL', 26500],
  ];
  const names = [
    'Inês Moura',
    'Miguel Vale',
    'Diana Correia',
    'João Neves',
    'Matilde Sousa',
    'Beatriz Azevedo',
    'Luís Costa',
    'Rita Ferreira',
    'Tiago Ribeiro',
    'Sofia Nobre',
    'Vasco Manuel da Silva Rodrigues',
    'Carla Jardim',
    'Pedro Mourão',
    'Leonor Mendes',
    'Francisco Leitão',
    'Joana Martins',
    'Marta Gomes',
    'Carlos Antunes',
    'Gabriela Pinto',
    'Rui Baptista',
    'Maria do Carmo Pereira',
    'Rodrigo Silveira',
    'André Duarte',
    'Filipe Simões',
    'Iara Ribeiro',
    'Afonso Campos',
    'David Silva',
    'Nádia Mendes',
    'Teresa Cruz',
    'António Reis',
    'Bernardo Faria',
    'Raquel Barros',
    'Sara Cabral',
    'Vítor Garcia',
    'Andreia Romão',
    'Bárbara Reis',
  ];
  const staff = ['Laura Matos', 'Duarte Ramos', 'Madalena Silva'];
  const enquiries = [
    [
      'Visita e avaliação de retoma',
      'Podem ligar-me depois do almoço? Queria experimentar o 3008 e levar o meu carro para avaliação.',
    ],
    [
      'Disponibilidade para sábado',
      'Ainda têm o Clio? Vou de Coimbra e gostava de confirmar antes de sair.',
    ],
    [
      'Simulação com entrada',
      'Com uma entrada de 4 000 €, conseguem fazer uma simulação a 48 meses?',
    ],
    [
      'Histórico de manutenção',
      'Conseguem confirmar a última revisão e enviar fotografias do interior?',
    ],
    ['Marcar um ensaio', 'Consigo passar aí no sábado de manhã. É preciso marcar?'],
    ['Garantia e entrega', 'Que garantia está incluída e qual a previsão de entrega?'],
    ['Proposta de retoma', 'Aceitam uma carrinha de 2017 com cerca de 95 mil km?'],
    ['Equipamento', 'Tem sensores de estacionamento à frente e atrás?'],
    ['Financiamento', 'É possível financiar parte do preço e liquidar antecipadamente?'],
  ];
  const me = 'local0';
  const address = (i) =>
    names[i]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(' ')
      .filter((_, j, a) => !j || j === a.length - 1)
      .join('.') + '@example.invalid';
  await db.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(803091)');
      if (await tx.appSetting.findUnique({ where: { key: 'demo.stand.v1' } })) return;
      if ((await tx.user.count()) || (await tx.vehicle.count()) || (await tx.customer.count()))
        throw Error('Local database already used');
      for (const [i, name] of staff.entries())
        await tx.user.create({
          data: {
            id: 'local' + i,
            clerkId: 'preview' + i,
            name,
            email: 'perfil' + i + '@example.invalid',
            role: i ? 'MANAGER' : 'ADMIN',
          },
        });
      const stages = await tx.opportunityStage.findMany({ orderBy: { position: 'asc' } });
      if (!stages.length) throw Error('Apply opportunity migrations first');
      for (const [i, name] of names.entries()) {
        const digits = String(29990000 + i);
        const check =
          11 - (Array.from(digits).reduce((s, c, k) => s + Number(c) * (9 - k), 0) % 11);
        await tx.customer.create({
          data: {
            id: key('customer', i),
            name,
            email: address(i),
            phone: '000' + String(145601 + i * 21207),
            nif: digits + (check >= 10 ? 0 : check),
            lastContactDate: i % 7 === 4 ? null : ago(36 + i * i * 47),
            createdAt: day(-260 - i),
          },
        });
      }
      for (let i = 0; i < 58; i++) {
        const [brand, model, year, fuel, price] = fleet[i % 9];
        const id = key('vehicle', i),
          sold = i >= 29,
          delivered = i >= 32,
          saleDate = day(i < 31 ? 0 : -(i - 30) * 7);
        const acquisitionDate = day(sold ? -((i - 29) * 7 + 36) : -9 - i * 4);
        const salePrice = price + Math.floor(i / 9) * 150;
        const docs = i === 2 || i === 30 || i === 18;
        await tx.vehicle.create({
          data: {
            id,
            brand,
            model,
            year,
            fuel,
            mileage: 38910 + i * 1381,
            purchasePrice: salePrice - (1480 + ((i * 431) % 3027)),
            salePrice,
            status: sold
              ? delivered
                ? 'DELIVERED'
                : 'SOLD'
              : i === 28
                ? 'DRAFT'
                : docs
                  ? 'DOCS_PENDING'
                  : i === 4
                    ? 'RESERVED'
                    : 'AVAILABLE',
            licensePlate: 'XX-' + String(i + 10) + '-ZZ',
            webPublished: catalogue.includes(i),
            publicSlug: catalogue.includes(i) ? 'demonstracao-local-' + i : null,
            photos: catalogue.includes(i)
              ? [photo(i)]
              : i === 8 || i === 16
                ? []
                : ['demo/' + (i % 9) + '.webp'],
            description:
              i === 0 ? 'Confirmar a segunda chave com a oficina antes da entrega.' : null,
            acquisitionDate,
            createdAt: acquisitionDate,
            soldDate: sold ? saleDate : null,
            pendingDocFlags: { financing: i === 30, docs, registration: false, imt: false },
          },
        });
        if (sold) {
          const saleId = key('sale', i);
          await tx.sale.create({
            data: {
              id: saleId,
              vehicleId: id,
              originalVehicleId: id,
              customerId: key('customer', i < 32 ? i - 29 : i % 11 === 0 ? 0 : (i * 7) % 29),
              salePrice,
              vatAmount: 0,
              realProfit: 1480 + ((i * 431) % 3027),
              saleDate,
              createdAt: saleDate,
              origin: i % 2 ? 'WEBSITE' : 'WALK_IN',
              deliveryStatus: delivered ? 'DELIVERED' : i === 29 ? 'SCHEDULED' : 'PENDING',
              deliveryDate: delivered ? saleDate : i === 29 ? day(1) : null,
              financeExpected: i === 29 ? 12000 : null,
              receiptsReviewed: i !== 31,
            },
          });
          if (i !== 31)
            await tx.saleReceipt.create({
              data: {
                id: key('receipt', i),
                saleId,
                amount: delivered ? salePrice : i === 29 ? 3000 : i === 30 ? 7500 : 1250,
                method: 'TRANSFER',
                payer: 'CUSTOMER',
                kind: delivered ? 'PAYMENT' : 'DEPOSIT',
                recordedBy: me,
                recordedByName: staff[0],
                receivedOn: saleDate,
                createdAt: saleDate,
              },
            });
          await tx.activityLog.create({
            data: {
              actorId: i === 30 || i % 4 === 0 ? 'local1' : me,
              type: 'SALE_CREATED',
              entityType: 'sale',
              entityId: saleId,
              message: 'Registou a venda de ' + brand + ' ' + model,
              createdAt: delivered ? saleDate : ago(80 + i),
            },
          });
        }
      }
      for (let i = 0; i < names.length; i++) {
        const [brand, model] = fleet[i % 9];
        const [subject, body] = enquiries[i % 9];
        const when = ago(i === 0 ? 10200 : i === 3 ? 4880 : i * 34);
        const task = i === 0 || i === 2 || i === 3 || i === 4 || i === 7 || i === 12;
        const ownerId = i === 0 ? me : i === 3 ? 'local1' : i % 4 === 1 ? null : 'local' + (i % 3);
        const vehicleId = i === 9 ? null : key('vehicle', i % 27);
        const title =
          i === 0
            ? 'Ligar para confirmar a retoma'
            : i === 3
              ? 'Confirmar revisão com a oficina'
              : i === 2
                ? 'Preparar simulação a 48 meses'
                : i === 4
                  ? 'Confirmar hora do ensaio'
                  : 'Enviar proposta revista';
        const taskId = task ? key('task', i) : null;
        if (task)
          await tx.task.create({
            data: {
              id: taskId,
              title,
              vehicleId,
              priority: i === 0 ? 'URGENT' : 'HIGH',
              assigneeId: ownerId,
              dueDate: day(i === 0 ? -3 : i === 3 ? -1 : i === 7 ? 2 : 0),
              createdAt: when,
            },
          });
        await tx.opportunity.create({
          data: {
            id: key('request', i),
            buyerName: names[i],
            buyerEmail: address(i),
            subject,
            ownerId,
            customerId: i % 3 === 0 ? key('customer', i) : null,
            vehicleId,
            vehicleLabel: vehicleId ? brand + ' ' + model : null,
            stageId: stages[task ? Math.min(stages.length - 1, 1) : 0].id,
            needsReply: !task && i < 21,
            lastActivity: when,
            createdAt: when,
            taskId,
            events: {
              create: [
                { kind: 'WEB', senderName: names[i], subject, body, createdAt: when },
                ...(task
                  ? [
                      {
                        kind: 'CONTACT',
                        actorId: ownerId,
                        subject: 'Telefone',
                        body: 'Pediu novo contacto depois de confirmar os dados.',
                        createdAt: when,
                      },
                      { kind: 'TASK', actorId: ownerId, subject: title, createdAt: when },
                    ]
                  : []),
              ],
            },
          },
        });
      }
      for (const [i, title] of [
        'Verificar os documentos da entrega',
        'Pedir a segunda chave à oficina',
        'Confirmar entrada da financeira',
        'Fotografar o Golf',
        'Preparar o ensaio da tarde',
      ].entries()) {
        const task = await tx.task.create({
          data: {
            title,
            vehicleId: key('vehicle', [30, 0, 29, 5, 4][i]),
            assigneeId: i === 1 ? null : me,
            dueDate: day(i < 3 ? 0 : 1),
            priority: i ? 'HIGH' : 'URGENT',
            createdAt: ago(40 + i),
          },
        });
        await tx.activityLog.create({
          data: {
            actorId: me,
            entityType: 'task',
            entityId: task.id,
            type: 'TASK_CREATED',
            message: 'Criou a tarefa «' + title + '»',
            createdAt: ago(40 + i),
          },
        });
      }
      for (const [i, [description, category, amount]] of [
        ['Renda do stand', 'RENT', 1450],
        ['Energia e iluminação', 'BILLS', 177.52],
        ['Limpeza das instalações', 'SERVICES', 145],
        ['Software de faturação', 'SERVICES', 39.9],
        ['Água', 'BILLS', 48.75],
        ['Consumíveis da receção', 'OTHER', 68],
        ['Renda do stand', 'RENT', 1450],
        ['Manutenção do portão', 'SERVICES', 215],
      ].entries()) {
        await tx.operationalExpense.create({
          data: {
            id: key('expense', i),
            description,
            category,
            amount,
            date: day(-i * 5),
            createdAt: day(-i * 5),
          },
        });
      }
      // Fictional content, confined to the isolated stand. No publication or
      // external sync: the preview doesn't even mount public HTTP routes.
      await tx.webReview.createMany({
        data: [
          {
            authorName: 'Demonstração · Rita',
            rating: 5,
            text: 'O comercial confirmou o histórico do carro antes da visita. No dia da entrega estava tudo pronto.',
            createdAt: day(-3),
          },
          {
            authorName: 'Demonstração · Paulo',
            rating: 4,
            text: 'Experimentei duas viaturas e explicaram as duas propostas de retoma.',
            createdAt: day(-8),
          },
        ],
      });
      await tx.appSetting.createMany({
        data: [
          {
            key: 'homepageHighlights',
            value: {
              revision: '37fa00af-c004-4281-af24-ea8712010000',
              items: [6, 7].map((i) => ({ vehicleId: key('vehicle', i), photoPath: photo(i) })),
            },
          },
          {
            key: 'publicVehicleCampaigns',
            value: {
              revision: '37fa00af-c004-4281-af24-ea8712010001',
              items: [
                {
                  vehicleId: key('vehicle', 5),
                  price: '18950.00',
                  referencePrice: '19500.00',
                  applied: true,
                  durationDays: 7,
                  startsAt: day(-1).toISOString(),
                  endsAt: day(6).toISOString(),
                },
              ],
            },
          },
        ],
      });
      await tx.appSetting.create({
        data: { key: 'demo.stand.v1', value: { createdAt: now.toISOString() } },
      });
    },
    { timeout: 60000 },
  );
}
