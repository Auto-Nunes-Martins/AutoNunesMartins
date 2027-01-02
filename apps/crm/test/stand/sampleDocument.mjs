// A visibly fictitious file for exercising the local attachment and search flows.
// Never an issued invoice, and no contact, tax or real business information.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function sampleDocument(label, vehicle) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Simulação sem valor fiscal');
  const title = await pdf.embedFont(StandardFonts.HelveticaBold);
  const face = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([480, 280]);
  const ink = rgb(0.08, 0.08, 0.105);
  page.drawRectangle({ x: 0, y: 208, width: 480, height: 72, color: ink });
  page.drawText('SIMULAÇÃO    /    SEM VALOR FISCAL', {
    font: title,
    size: 17,
    x: 30,
    y: 235,
    color: rgb(1, 1, 1),
  });
  page.drawText(label, { font: title, size: 25, x: 30, y: 149, color: ink });
  page.drawText(vehicle, { font: face, size: 16, x: 30, y: 117, color: ink });
  page.drawText('Documento fictício para testar a pesquisa no CRM.', {
    font: face,
    size: 12,
    x: 30,
    y: 40,
    color: ink,
  });
  return Buffer.from(await pdf.save());
}
