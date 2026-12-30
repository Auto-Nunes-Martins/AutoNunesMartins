import { describe, expect, it } from 'vitest';
import { appliedCriteria, describeNotice } from './stockNotice';

const notice = (search: string) => describeNotice(appliedCriteria(new URLSearchParams(search)));

describe('catalogue arrival requests', () => {
  it('only carries committed vehicle criteria, never tracking or pagination', () => {
    const data = notice('ordem=preco_asc&marca=Audi&modelo=Audi+A3&preco_max=15000&pagina=2&utm_source=ignore&email=private');
    expect(data.title.replaceAll('\u00a0', ' ')).toBe('Avisamos quando chegar um Audi A3 até 15 000 €');
    expect(data.extra).toEqual([]);
    expect(data.message).toContain('Audi A3');
    expect(data.message).not.toMatch(/private|ignore|pagina|ordem/);
  });
  it('keeps optional choices even without a make and does not invent defaults', () => {
    expect(notice('ordem=relevancia&pagina=1').details).toEqual([]);
    const data = notice('q=caixa+automática&ano_min=2018&combustivel=ELECTRIC&preco_max=0');
    expect(data.extra).toEqual(['A partir de 2018', 'Elétrico', 'Pesquisa «caixa automática»']);
    expect(data.message).toContain('até 0');
    for (const criterion of data.extra) expect(data.message).toContain(criterion);
  });
  it('keeps long models visible without repeating short names', () => {
    const model = 'Modelo de edição especial com nome muito comprido';
    expect(notice('marca=Audi&modelo=' + model).extra).toContain('Audi ' + model);
    expect(notice('marca=Audi&modelo=A3').extra).toEqual([]);
  });
});
