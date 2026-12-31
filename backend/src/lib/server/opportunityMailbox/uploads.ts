import { z } from 'zod';
import { OpportunityError } from '../opportunityService.js';
import type { MailUpload } from './resend.js';

const files = z
  .array(
    z
      .object({
        filename: z
          .string()
          .trim()
          .min(1)
          .max(120)
          .refine((value) => !/[/\\\u0000-\u001f\u007f]/.test(value)),
        content: z.string().min(4).max(5592408),
      })
      .strict(),
  )
  .max(5);
const signatures = [
  { type: 'application/pdf', pattern: /\.pdf$/i, prefix: '255044462d' },
  { type: 'image/jpeg', pattern: /\.jpe?g$/i, prefix: 'ffd8ff' },
  { type: 'image/png', pattern: /\.png$/i, prefix: '89504e470d0a1a0a' },
  { type: 'image/webp', pattern: /\.webp$/i, prefix: '52494646' },
];

export function mailUploads(input: unknown): MailUpload[] {
  const parsed = files.safeParse(input ?? []);
  const invalid = () =>
    new OpportunityError(
      400,
      'Escolha até 5 imagens ou PDF, com 4 MB por ficheiro e 8 MB no total.',
    );
  if (!parsed.success) throw invalid();
  let total = 0;
  return parsed.data.map(({ filename, content }) => {
    const bytes = Buffer.from(content, 'base64');
    total += bytes.length;
    const prefix = bytes.subarray(0, 12).toString('hex');
    const format = signatures.find((s) => s.pattern.test(filename) && prefix.startsWith(s.prefix));
    if (
      total > 8388608 ||
      bytes.length > 4194304 ||
      bytes.toString('base64') !== content ||
      !format ||
      (format.type === 'image/webp' && prefix.slice(16) !== '57454250')
    )
      throw invalid();
    return { filename, content, content_type: format.type };
  });
}
