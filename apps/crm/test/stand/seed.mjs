import { imageId } from './fleetPhoto.mjs';
import { sampleDocument } from './sampleDocument.mjs';

// Only called from the isolated preview after verifying the loopback cluster and database.
export async function examples(db, computeSaleFigures) {
  const now = new Date();
  const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(now);
  const day = (delta) => new Date(Date.parse(localDay + 'T00:00:00Z') + 86400000 * delta);
  const ago = (minutes) => new Date(+now - minutes * 60000);
  const catalogue = [5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  const key = (kind, i) =>
    kind === 'vehicle' && (catalogue.includes(i) || i === 28)
      ? 'c' + String(i).padStart(24, '0')
      : kind === 'request'
        ? 'cc940d54-0234-4572-8857-' + String(i).padStart(12, '0')
        : kind + String(i).padStart(6, '0');
  const photo = (i) =>
    key('vehicle', i) +
    '/bd700000-abcd-40eb-8040-' +
    String(imageId(i)).padStart(12, '0') +
    '.webp';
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

  // Sample catalogue details for this local stand only. A couple of cars
  // intentionally have incomplete specifications, as new arrivals often do.
  const editions = [
    [
      'Allure',
      'AUTOMATIC',
      130,
      1499,
      'SUV',
      'Azul',
      ['Câmara traseira', 'Bancos em pele e tecido', 'Navegação'],
    ],
    [
      'Intens',
      'MANUAL',
      90,
      999,
      'Citadino',
      'Branco',
      ['Sensores traseiros', 'Bluetooth', 'Cruise control'],
    ],
    [
      'Skyactiv-G',
      'MANUAL',
      122,
      1998,
      'SUV',
      'Vermelho',
      ['Head-up display', 'Ar condicionado automático', 'Sensores de estacionamento'],
    ],
    [
      'Sport Line',
      'AUTOMATIC',
      190,
      1995,
      'Carrinha',
      'Cinzento',
      ['Portão elétrico', 'Faróis LED', 'Bancos aquecidos'],
    ],
    ['Style', 'MANUAL', 100, 1199, 'Citadino', null, ['Ar condicionado', 'Apple CarPlay']],
    [
      'Life',
      'MANUAL',
      130,
      1498,
      'Berlina',
      'Branco',
      ['Cruise control adaptativo', 'Sensores dianteiros e traseiros'],
    ],
    [
      'Momentum',
      'AUTOMATIC',
      163,
      1477,
      'SUV',
      'Branco',
      ['Câmara traseira', 'Travagem de emergência', 'Bancos em pele'],
    ],
    [
      'Classic',
      'AUTOMATIC',
      136,
      1499,
      'Citadino',
      'Verde',
      ['Teto panorâmico', 'Luzes automáticas'],
    ],
    ['Advanced', 'MANUAL', 116, 1968, 'Berlina', null, []],
  ];
  const variations = [
    ['3008 1.5 BlueHDi', 'DIESEL', 'GT Line', 130, 1499],
    ['Clio E-Tech', 'HYBRID', 'Intens', 140, 1598],
    ['CX-30 Skyactiv-X', 'HYBRID', 'Excellence', 186, 1998],
    ['320i Touring', 'GASOLINE', 'Sport Line', 184, 1998],
    ['208 PureTech', 'GASOLINE', 'Active', 75, 1199],
    ['Golf 2.0 TDI', 'DIESEL', 'Life', 115, 1968],
    ['XC40 T4 Recharge', 'PLUGIN_HYBRID', 'Inscription', 211, 1477],
    ['Cooper S', 'GASOLINE', 'Classic', 178, 1998],
    ['A3 Sportback 35 TFSI', 'GASOLINE', 'S line', 150, 1498],
  ];
  function commercialDetails(i) {
    const variant = i >= 9 && i < 18 ? variations[i % 9] : null;
    const [version, gear, powerHp, engineCc, category, color, equipment] = editions[i % 9];
    const automatic = variant && [1, 6].includes(i % 9);
    return {
      ...(variant ? { model: variant[0], fuel: variant[1] } : {}),
      publicTransmission: i === 16 ? null : automatic ? 'AUTOMATIC' : gear,
      publicSpecifications:
        i === 16 || i === 28
          ? undefined
          : {
              version: variant?.[2] ?? version,
              powerHp: variant?.[3] ?? powerHp,
              engineCc: variant?.[4] ?? engineCc,
              category,
              ...(i === 4
                ? { color: 'Vermelho' }
                : i === 13
                  ? { color: 'Azul petróleo' }
                  : i === 26
                    ? { color: 'Azul grafite' }
                    : color
                      ? { color }
                      : {}),
              equipment,
              doors: i % 9 === 7 ? 3 : 5,
              seats: i % 9 === 7 ? 4 : 5,
            },
    };
  }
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
            createdAt: day([-812, -487, -351][i]),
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
            phone:
              i === 6 || i === 17
                ? '+99955522110'
                : i === 12
                  ? '+99955548032'
                  : '+999' + String(145601 + i * 21207),
            ...(i === 0
              ? {
                  notes:
                    'Prefere o contacto depois das 14h. Levar a segunda chave no dia da entrega.',
                }
              : {}),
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
          delivered = i >= 32 && i !== 35,
          saleDate = day(i < 31 ? 0 : i === 35 ? -1 : -(i - 30) * 7);
        // Stagger arrivals so different models and the example awaiting photos
        // are visible before similar stock. This never changes the real sort.
        const arrival = { 10: 13, 11: 10, 12: 11, 13: 17, 17: 12 }[i] ?? i;
        const acquisitionDate = day(sold ? -((i - 29) * 7 + 36) : -9 - arrival * 4);
        const salePrice = price + Math.floor(i / 9) * 150;
        const purchasePrice = salePrice - (1480 + ((i * 431) % 3027));
        const docs = i === 2 || i === 30 || i === 18;
        await tx.vehicle.create({
          data: {
            id,
            brand,
            model,
            year: year + (i >= 9 && i < 18 ? 1 : i >= 18 && i <= 26 ? -1 : 0),
            fuel,
            ...commercialDetails(i),
            mileage:
              i === 17 ? null : i > 0 && i < 28 ? 19390 + ((i * 13723) % 89490) : 38910 + i * 1381,
            publicPriceOnRequest: i === 14,
            purchasePrice,
            salePrice,
            status: sold
              ? delivered
                ? 'DELIVERED'
                : 'SOLD'
              : i === 28
                ? 'DRAFT'
                : docs
                  ? 'DOCS_PENDING'
                  : i === 4 || i === 13
                    ? 'RESERVED'
                    : 'AVAILABLE',
            licensePlate: 'XX-' + String(i + 10) + '-ZZ',
            webPublished: catalogue.includes(i),
            publicSlug: catalogue.includes(i) ? 'demonstracao-local-' + i : null,
            photos: catalogue.includes(i)
              ? [photo(i)]
              : i === 8 || i === 16 || i === 38
                ? []
                : ['demo/' + imageId(i) + '.webp'],
            description:
              i === 0 ? 'Confirmar a segunda chave com a oficina antes da entrega.' : null,
            acquisitionDate,
            createdAt: acquisitionDate,
            soldDate: sold ? saleDate : null,
            pendingDocFlags: { financing: i === 30, docs, registration: false, imt: false },
          },
        });
        await tx.activityLog.create({
          data: {
            type: 'VEHICLE_ADDED',
            actorId: 'local' + (i % staff.length),
            entityType: 'vehicle',
            entityId: id,
            createdAt: acquisitionDate,
            message: 'Adicionou ' + brand + ' ' + model,
          },
        });
        // Two independent examples. Car 4 has only a historic status.
        if (i === 13) {
          await tx.vehicleReservation.create({
            data: {
              id: '69c61a36-2586-4f13-88a5-c08f5fe4a00d',
              vehicleId: id,
              customerId: key('customer', 13),
              priorStatus: 'AVAILABLE',
              deposit: 750,
              receivedOn: day(-1),
              method: 'TRANSFER',
              recordedBy: me,
              recordedByName: staff[0],
              createdAt: day(-1),
            },
          });
        }
        if (sold) {
          const saleId = key('sale', i);
          const repair =
            i === 37 ? 4920 : i === 31 ? 165.5 : i % 3 === 0 ? 246 : i % 4 === 0 ? 123 : 0;
          const vat =
            i === 31 ? null : repair === 4920 ? 920 : repair === 246 ? 46 : repair === 123 ? 23 : 0;
          const commissionGross = i === 33 || i === 39 ? 246 : i === 30 ? 369 : null;
          if (repair) {
            const date = new Date(saleDate.getTime() - 4 * 86400000);
            await tx.vehicleExpense.create({
              data: {
                vehicleId: id,
                category: i === 37 ? 'REPAIR' : 'INSPECTION',
                description:
                  i === 37 ? 'Reparação de caixa e embraiagem' : 'Revisão antes da entrega',
                amount: repair,
                vatAmount: vat,
                vatDate: vat == null ? null : date,
                date,
                createdAt: date,
              },
            });
          }
          const figures = computeSaleFigures({
            salePrice,
            purchasePrice,
            expensesTotal: repair,
            expensesVat: vat ?? 0,
            commissionGross,
          });
          await tx.sale.create({
            data: {
              id: saleId,
              vehicleId: id,
              originalVehicleId: id,
              customerId: key('customer', i < 32 ? i - 29 : i % 11 === 0 ? 0 : (i * 7) % 29),
              salePrice,
              vatAmount: figures.vatAmount.toFixed(2),
              commission: figures.commission.toFixed(2),
              commissionGross,
              commissionVat: commissionGross ? figures.commissionVat.toFixed(2) : null,
              commissionDate: commissionGross ? saleDate : null,
              realProfit: figures.realProfit.toFixed(2),
              saleDate,
              createdAt: saleDate,
              origin: i % 2 ? 'WEBSITE' : 'WALK_IN',
              deliveryStatus: delivered ? 'DELIVERED' : i === 29 ? 'SCHEDULED' : 'PENDING',
              deliveryDate: delivered ? saleDate : i === 29 ? day(1) : null,
              financeExpected: i === 29 ? 12000 : i === 34 ? 1200.55 : null,
              receiptsReviewed: i !== 31,
            },
          });
          if (i === 32) {
            const officialNumber = 'FT DEMO/032';
            // The Sale trigger already reserved an issuance key for this new fixture.
            await tx.saleInvoice.update({
              where: { saleId },
              data: {
                status: 'LINKED',
                officialNumber,
                numberKey: officialNumber,
                linkedBy: me,
                linkedAt: saleDate,
                pdf: await sampleDocument(officialNumber, brand + ' ' + model),
              },
            });
          }
          if (i !== 31)
            await tx.saleReceipt.create({
              data: {
                id: key('receipt', i),
                saleId,
                amount:
                  i === 34
                    ? (salePrice - 1200.55).toFixed(2)
                    : i === 29
                      ? 3000
                      : i === 30
                        ? 7500
                        : salePrice,
                method: 'TRANSFER',
                payer: 'CUSTOMER',
                kind: i === 29 || i === 30 ? 'DEPOSIT' : 'PAYMENT',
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
        // Only these fixtures have actual appointments. The other deadlines
        // remain full-day tasks, including the urgent request at the front.
        if (taskId && [3, 4, 12].includes(i)) {
          const time = i === 3 ? '10:15' : i === 4 ? '11:45' : '14:00';
          await tx.$executeRaw`INSERT INTO "TaskAppointment" ("taskId", "localTime") VALUES (${taskId}, ${time})`;
        }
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
        // Existing website requests, with independent unread states per
        // profile. These are local notices only. No queue or send attempt.
        if ([1, 5, 8, 17].includes(i)) {
          const eventKey = String(i).padStart(64, '0');
          await tx.activityLog.create({
            data: {
              id: 'contact:' + eventKey,
              type: 'CONTACT_REQUEST_RECEIVED',
              entityType: 'contact',
              entityId: eventKey,
              message: 'Novo contacto de ' + names[i],
              metadata: { name: names[i], subject, opportunityId: key('request', i) },
              createdAt: when,
            },
          });
        }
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
            reminderDate: i === 2 || i === 3 ? day(0) : null,
            priority: i ? 'HIGH' : 'URGENT',
            createdAt: ago(40 + i),
          },
        });
        if (i === 0)
          await tx.sale.update({
            where: { id: key('sale', 30) },
            data: { documentTaskId: task.id },
          });
        if (i === 2 || i === 4) {
          const time = i === 2 ? '16:30' : '15:15';
          await tx.$executeRaw`INSERT INTO "TaskAppointment" ("taskId","localTime") VALUES (${task.id},${time})`;
        }
        await tx.activityLog.create({
          data: {
            actorId: me,
            entityType: 'task',
            entityId: task.id,
            type: 'TASK_CREATED',
            message: 'Tarefa criada: ' + title,
            createdAt: ago(40 + i),
          },
        });
      }
      // Several phases, a genuinely unscheduled task and an occurrence that
      // can be completed without affecting the first person in the queue.
      for (const [i, example] of [
        { title: 'Rever orçamento da oficina', status: 'IN_PROGRESS', vehicle: 6 },
        { title: 'Conferir livros de revisões', status: 'DONE', vehicle: 3 },
        {
          title: 'Verificar pressão dos pneus em exposição',
          status: 'TODO',
          recurrence: 'WEEKLY',
          date: 3,
        },
        {
          title: 'Comparar duas propostas de crédito',
          status: 'IN_PROGRESS',
          vehicle: 22,
          date: 1,
          owner: 'local1',
        },
        { title: 'Confirmar duplicado da chave', status: 'DONE', vehicle: 24, owner: 'local1' },
      ].entries()) {
        const { title, status, owner = me } = example;
        const id = key('task', 51 + i);
        const createdAt = ago(210 + i * 13);
        const finished = status === 'DONE';
        const completedAt = ago(135 + i * 7);
        await tx.task.create({
          data: {
            id,
            title,
            status,
            assigneeId: owner,
            createdAt,
            ...(example.vehicle != null && { vehicleId: key('vehicle', example.vehicle) }),
            ...(example.date != null && { dueDate: day(example.date) }),
            ...(example.recurrence && { recurrence: example.recurrence }),
            ...(finished && { completedAt }),
          },
        });
        await tx.activityLog.create({
          data: {
            type: 'TASK_CREATED',
            actorId: owner,
            entityType: 'task',
            entityId: id,
            message: 'Tarefa criada: ' + title,
            createdAt,
          },
        });
        if (finished)
          await tx.activityLog.create({
            data: {
              type: 'TASK_COMPLETED',
              actorId: owner,
              entityType: 'task',
              entityId: id,
              message: 'Tarefa concluída: ' + title,
              createdAt: completedAt,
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
            authorName: 'Rita Faria · demonstração',
            rating: 5,
            text: 'O comercial confirmou o histórico do carro antes da visita. No dia da entrega estava tudo pronto.',
            createdAt: day(-3),
          },
          {
            authorName: 'Paulo Guerra · demonstração',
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
