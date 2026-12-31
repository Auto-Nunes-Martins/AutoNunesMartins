<script lang="ts">
  import { disclosure } from '$lib/features/ui/disclosure';
  import { ChevronDown } from 'lucide-svelte';
  import PublicLegalPage from './PublicLegalPage.svelte';
  import LegalFields from './LegalFields.svelte';
  import readiness from '$lib/publicationReadiness.json';
  import {
    complaintsPortal,
    legalValue,
    officialLegalUrl,
    registeredOfficeAddress,
  } from '$lib/publicLegal';
  import { standContact } from '../features/contact/standContact';
  const sections = [
    { id: 'operador', label: 'Identificação do operador' },
    { id: 'litigios', label: 'Resolução de litígios' },
    { id: 'livro-de-reclamacoes', label: 'Livro de Reclamações' },
  ];
  const corporate = readiness.operator.filter((field) =>
    ['legalForm', 'registration'].includes(field.id),
  );
  const corporateKnown = corporate.some((field) => Boolean(field.value));
  const operatorFields = readiness.operator
    .filter(
      ({ id, value }) =>
        ['legalName', 'taxId', 'registeredAddress'].includes(id) ||
        (id === 'registeredPostalCode' && (!value || !registeredOfficeAddress)),
    )
    .map((field) =>
      field.id === 'registeredAddress' ? { ...field, value: registeredOfficeAddress } : field,
    );
  const ralUrl = officialLegalUrl(legalValue('ralUrl'));
</script>

<PublicLegalPage
  title="Informação legal"
  description="Identificação do operador, resolução de litígios e acesso ao Livro de Reclamações."
  path="/informacao-legal"
  {sections}
>
  <section id="operador">
    <h2>Identificação do operador</h2>
    <p>Auto Nunes Martins é o nome comercial do site.</p>
    <LegalFields fields={operatorFields} />
    <details class="reading-disclosure" use:disclosure open={corporateKnown}>
      <summary>Menções societárias <ChevronDown size={18} aria-hidden="true" /></summary>
      <div class="disclosure-body">
        <LegalFields fields={corporate} />
      </div>
    </details>
    {#if standContact.email}<p>
        Contacto: <a href={`mailto:${standContact.email}`}>{standContact.email}</a>.
        <a href="/#contactos">Horários e contactos do stand</a>.
      </p>{/if}
  </section>
  <section id="litigios">
    <span id="ral" aria-hidden="true"></span><span id="resolver" aria-hidden="true"></span>
    <h2>Resolução de litígios</h2>
    <p>
      Em caso de litígio de consumo, o consumidor pode recorrer ao {legalValue('ralEntity')}, dentro
      dos limites da sua competência.
    </p>
    {#if ralUrl}<p>
        <a href={ralUrl}>{ralUrl}</a>
      </p>{/if}
    <p>{legalValue('ralMembership')}</p>
  </section>
  <section id="livro-de-reclamacoes">
    <span id="reclamacoes" aria-hidden="true"></span>
    <h2>Livro de Reclamações</h2>
    <p><a href={complaintsPortal}>Aceder ao Livro de Reclamações Eletrónico</a></p>
    <p>
      O stand dispõe de registo no Livro de Reclamações Eletrónico. A ligação acima abre o portal
      oficial.
    </p>
    <p>
      O <a href="/#contactos">contacto com o stand</a> não substitui o Livro de Reclamações nem impede
      os meios legais ao dispor do consumidor.
    </p>
  </section>
</PublicLegalPage>

<style>
  summary {
    cursor: pointer;
    min-height: 44px;
    align-content: center;
    font-size: 13px;
  }
  summary:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }
</style>
