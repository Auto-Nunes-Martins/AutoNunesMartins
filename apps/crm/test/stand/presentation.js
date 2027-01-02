// Local, synthetic portraits and cutouts are available only in the stand preview.
const portraits = [
  'Laura Matos',
  'Duarte Ramos',
  'Madalena Silva',
  'Inês Moura',
  'Pedro Mourão',
  'Maria do Carmo Pereira',
  'Rui Baptista',
  'Gabriela Pinto',
  'João Neves',
  'Matilde Sousa',
  'Carlos Antunes',
  'Diana Correia',
  'Miguel Vale',
  'Sofia Nobre',
  'Luís Costa',
  'Rita Ferreira',
];
/** @param {string|null|undefined} name @param {string|null|undefined} url */
export function portrait(name, url) {
  const i = portraits.indexOf(name?.trim() ?? '');
  return url || (i >= 0 ? '/__stand/media/p' + i + '.webp' : null);
}
/** @param {string|null|undefined} url */
export function vehicleImage(url) {
  const photo = url?.match(
    /\/__stand\/(?:demo\/|c[0-9]{24}\/bd700000-abcd-40eb-8040-0{11})([0-8])\.webp$/,
  );
  return {
    src: url,
    focus: photo ? (['64% 57%', null, '61% 58%', '64% 59%'][Number(photo[1])] ?? null) : null,
    cutout: photo?.[1] === '0' ? '/__stand/media/profile-0.webp' : null,
  };
}
