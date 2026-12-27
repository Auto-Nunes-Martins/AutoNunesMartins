import { describe, expect, it } from 'vitest';
import { normalizeCatalogUi } from '$lib/catalogUiFilters';
import { heroSearchUrl } from '../home/hero/heroSearch';
import { standContact } from '../contact/standContact';
import { budget, contactCard, euros, tradeExample } from './serviceTools';

describe('service demonstrations', () => {
  it('keeps prices together and groups each set of three digits', () => {
    expect(euros(0)).toBe('0\u00a0€');
    expect(euros(tradeExample.initial)).toBe('6\u00a0000\u00a0€');
    expect(euros(tradeExample.price - tradeExample.initial)).toBe('12\u00a0000\u00a0€');
  });

  it('can open the catalogue at each selectable price', () => {
    for (let n = budget.minimum; n <= budget.maximum; n += budget.step) {
      const params = new URL(heroSearchUrl('', String(n), []), 'https://example.test/')
        .searchParams;
      expect(normalizeCatalogUi(params).get('preco_max')).toBe(String(n));
    }
  });

  it('exports the public phone numbers and email together as a vCard', () => {
    const data = decodeURIComponent(contactCard(standContact).split(',')[1]!);
    expect(data.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true);
    expect(data.endsWith('END:VCARD\r\n')).toBe(true);
    expect(data).toContain('FN:' + standContact.name + '\r\n');
    expect(data).toContain('TEL;TYPE=WORK,VOICE:' + standContact.phone!.international + '\r\n');
    expect(data).toContain(
      'TEL;TYPE=WORK,VOICE:' + standContact.additionalPhone!.international + '\r\n',
    );
    expect(data).toContain('EMAIL;TYPE=INTERNET,WORK:' + standContact.email + '\r\n');
  });

  it('escapes text and omits unavailable details', () => {
    const data = decodeURIComponent(
      contactCard({ name: 'Stand, Lda.; A\\B\nC', phone: null, email: null }),
    );
    expect(data).toContain('FN:Stand\\, Lda.\\; A\\\\B\\nC\r\n');
    expect(data).not.toContain('TEL;');
    expect(data).not.toContain('EMAIL;');
  });
});
