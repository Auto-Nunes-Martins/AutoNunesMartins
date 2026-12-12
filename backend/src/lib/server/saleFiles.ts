import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
const item = z.object({
  name: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[^\x00-\x1f\\/]+$/),
  data: z.string().min(4).max(5592408).base64(),
  warranty: z.boolean().default(false),
});
export function decodeSaleFiles(raw: unknown) {
  const files = z
    .array(item)
    .max(5)
    .parse(raw)
    .map((f) => {
      const bytes = Buffer.from(f.data, 'base64');
      const mime =
        bytes.subarray(0, 5).toString() === '%PDF-'
          ? 'application/pdf'
          : bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
            ? 'image/jpeg'
            : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
              ? 'image/png'
              : null;
      if (!mime || bytes.length > 4194304) throw Error('Formato ou tamanho inválido');
      return { name: f.name, mime, bytes, warranty: f.warranty };
    });
  if (
    files.reduce((s, f) => s + f.bytes.length, 0) > 8388608 ||
    files.filter((f) => f.warranty).length > 1
  )
    throw Error('Limite excedido');
  return files;
}
export async function saveSaleFiles(
  tx: Prisma.TransactionClient,
  saleId: string,
  vehicleId: string,
  files: ReturnType<typeof decodeSaleFiles>,
) {
  for (const f of files)
    await tx.$executeRaw`INSERT INTO "SaleDocument" ("id","saleId","vehicleId","name","mime","bytes","warranty") VALUES (${randomUUID()},${saleId},${vehicleId},${f.name},${f.mime},${f.bytes},${f.warranty})`;
}
