import type { StandContact } from '../contact/standContact';

// Same thousands grouping on the server and on the visitor's device, including four-digit amounts.
export function euros(amount: number) {
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0€';
}

export const tradeExample = { price: 18000, initial: 6000, step: 500 } as const;

export const budget = { minimum: 5000, maximum: 50000, initial: 20000, step: 500 } as const;

function escapeCard(text: string) {
  return text.replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
}

export function contactCard(
  stand: Pick<StandContact, 'name' | 'phone' | 'additionalPhone' | 'email'>,
) {
  const name = escapeCard(stand.name);
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:' + name + ';;;;',
    'FN:' + name,
    'ORG:' + name,
    ...[stand.phone, stand.additionalPhone].flatMap((phone) =>
      phone ? ['TEL;TYPE=WORK,VOICE:' + escapeCard(phone.international)] : [],
    ),
    ...(stand.email ? ['EMAIL;TYPE=INTERNET,WORK:' + escapeCard(stand.email)] : []),
    'END:VCARD',
    '',
  ];
  return 'data:text/vcard;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
}
