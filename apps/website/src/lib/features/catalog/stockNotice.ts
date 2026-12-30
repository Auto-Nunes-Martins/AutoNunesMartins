import { catalogUiLabels } from '$lib/catalogUiFilters';
import { fuelLabels, vehicleName } from '$lib/publicVehicles';

export type Criteria = Record<keyof typeof catalogUiLabels, string>;

export function appliedCriteria(params: URLSearchParams): Criteria {
  const clean = (key: keyof Criteria) => params.get(key)?.replace(/\s+/g, ' ').trim() ?? '';
  return {
    marca: clean('marca'), modelo: clean('modelo'), preco_max: clean('preco_max'),
    ano_min: clean('ano_min'), combustivel: clean('combustivel'), q: clean('q'),
  };
}

const euros = new Intl.NumberFormat('pt-PT', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
export function describeNotice(criteria: Criteria) {
  const { marca, modelo, preco_max, ano_min, combustivel, q } = criteria;
  const make = marca.trim();
  const model = modelo.trim();
  const name = make ? vehicleName(make, model) : model;
  const limit = preco_max && Number.isFinite(Number(preco_max)) ? 'até ' + euros.format(Number(preco_max)) : '';
  const other = [
    ano_min && 'A partir de ' + ano_min,
    fuelLabels[combustivel as keyof typeof fuelLabels], q.trim() && 'Pesquisa «' + q.trim() + '»',
  ].filter(Boolean);
  const extra = name.length > 42 ? [name, ...other] : other;
  const details = [name, limit, ...other].filter(Boolean);
  const target = name && name.length <= 42 ? 'um ' + name : limit ? 'uma viatura' : 'o carro que procura';
  return {
    title: 'Avisamos quando chegar ' + target + (limit ? ' ' + limit : ''),
    details, extra,
    message: [
      'Peço à equipa que me avise por email quando chegar ao stand uma viatura com estas características.',
      ...details.map(item => '• ' + item),
      'Este pedido diz respeito apenas a novas entradas compatíveis. Não inclui subscrição da newsletter.',
    ].join('\n'),
  };
}
