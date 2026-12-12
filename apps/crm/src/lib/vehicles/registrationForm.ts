// Official IRN form, originally published as DUA_Final_2022.pdf.
export { default as registrationFormUrl } from './templates/registo-automovel.pdf?url';

// The dealership supplies this PDF. Its absence is handled in the print dialog.
const warranties = import.meta.glob<string>('./templates/garantia.pdf', {
  eager: true, import: 'default', query: '?url',
});
export const warrantyFormUrl = warranties['./templates/garantia.pdf'];
