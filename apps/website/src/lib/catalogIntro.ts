import { hasCatalogSelection, publicMileage, vehicleName, type PublicStock } from './publicVehicles';

const list = new Intl.ListFormat('pt-PT');

/** The visible introduction uses committed results only, never draft filters or raw search text. */
export function catalogSummary(params: URLSearchParams, stock: PublicStock, label: string) {
  const { items, total, totalPages } = stock.catalog;
  const filtered = hasCatalogSelection(params);
  if (stock.status === 'unavailable')
    return 'Não foi possível consultar a seleção. Tente novamente mais tarde.';
  if (stock.status === 'invalid')
    return 'Verifique os valores dos filtros para voltar a consultar as viaturas.';
  if (!items.length || !total)
    return filtered
      ? 'Experimente outra combinação ou fale connosco sobre a viatura que procura.'
      : 'De momento não há viaturas publicadas. Fale connosco sobre o que procura.';

  const complete = totalPages <= 1 && items.length === total;
  if (filtered && complete) {
    const [a, b] = items;
    if (total === 1 && a) {
      const km = a.mileage === null ? '' : ` com ${publicMileage(a.mileage)}`;
      const name = vehicleName(a.brand, a.model);
      const summary = a.availability === 'RESERVED'
        ? `${name} de ${a.year}${km}. Esta viatura está reservada.`
        : `Conheça o ${name} de ${a.year}${km} em Castelo Branco.`;
      return summary;
    }
    const names = [...new Set(items.map((v) => vehicleName(v.brand, v.model)))];
    if (names.length === 1 && a && b && total === 2 && a.year !== b.year) {
      const [first, last] = a.year < b.year ? [a, b] : [b, a];
      if (first.mileage !== null && last.mileage !== null)
        return `O exemplar de ${first.year} tem ${publicMileage(first.mileage)} e o de ${last.year} tem ${publicMileage(last.mileage)}.`;
    }
    if (names.length > 1 && names.length <= 3) {
      const models = names.map((name) => label && name.startsWith(label + ' ') ? name.slice(label.length + 1) : name);
      const options = list.format(models.sort((a, b) => a.localeCompare(b, 'pt-PT')).map((name) => 'o ' + name));
      if (options.length <= 48)
        return `Compare ${options} antes de nos visitar em Castelo Branco.`;
    }
  }

  let summary = 'Explore as viaturas dos nossos dois stands em Castelo Branco.';
  if (params.get('preco_max'))
    summary = 'Compare a idade e a quilometragem das viaturas dentro do seu orçamento.';
  else if (params.get('ano_min'))
    summary = 'Compare a quilometragem e o equipamento a partir do ano que escolheu.';
  else if (params.get('combustivel') === 'ELECTRIC')
    summary = 'Consulte as fichas e fale connosco sobre as opções de carregamento.';
  else if (filtered)
    summary = 'Compare o ano, a quilometragem e o equipamento das viaturas que encontrou.';
  return summary;
}
