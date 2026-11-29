import { contactEmailLogoId, contactEmailArrowId } from './contactEmailLogo.js';

/** Presentation only. No provider, credentials, tracking or official contact details. */
export interface ContactEmailData {
  name: string;
  email: string;
  subject: string;
  message: string;
  page: string;
}
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!,
  );

export function contactEmailHtml(data: ContactEmailData, options: { logo?: boolean; taskUrl?: string } = {}): string {
  const name = escapeHtml(data.name);
  const email = escapeHtml(data.email);
  const subject = escapeHtml(data.subject);
  const message = escapeHtml(data.message).replace(/\r\n|\r|\n/g, '<br>');
  const page = escapeHtml(data.page);
  const reply = escapeHtml(
    `mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent('Re: Pedido do site: ' + data.subject)}`,
  );
  const vehicle = data.page.startsWith('/viaturas/') ? 'Referência da viatura' : 'Página de origem';
  const brand =
    options.logo !== false
      ? `<img src="cid:${contactEmailLogoId}" width="174" height="94" alt="Auto Nunes Martins" style="display:block;width:174px;max-width:100%;height:auto;border:0;color:#ffffff;font-size:18px;line-height:26px;">`
      : '<p style="margin:0;color:#ffffff;font-size:22px;line-height:28px;font-weight:700;font-style:italic;letter-spacing:-0.7px;">AUTO NUNES MARTINS<span style="color:#e30613;">.</span></p>';
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Nova mensagem — Auto Nunes Martins</title>
<style>
:root { color-scheme:only light; supported-color-schemes:light; }
@media only screen and (max-width:600px) {
  .email-outer { padding:16px 10px !important; }
  .email-pad { padding-left:22px !important; padding-right:22px !important; }
  .email-heading { font-size:28px !important; line-height:34px !important; }
  .contact-column { display:block !important; width:100% !important; padding-left:0 !important; padding-right:0 !important; }
  .contact-email { padding-top:20px !important; }
  .message-pad { padding:20px !important; }
}
</style>
<!--[if mso]><style>table { border-collapse:collapse; } td,a,p,h1,h2 { font-family:Arial,Helvetica,sans-serif !important; }</style><![endif]-->
</head>
<body bgcolor="#101112" style="margin:0;padding:0;background-color:#101112;color:#f1f2ef;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div aria-hidden="true" style="display:none;font-size:1px;line-height:1px;color:#101112;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">Novo contacto de ${name}: ${subject}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#101112" style="background-color:#101112;table-layout:fixed;"><tr><td class="email-outer" align="center" bgcolor="#101112" style="padding:36px 16px;background-color:#101112;">
<!--[if mso]><table role="presentation" width="640" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:640px;table-layout:fixed;border-collapse:separate;border-spacing:0;">
<tr><td bgcolor="#e30613" style="height:3px;line-height:3px;font-size:1px;background-color:#e30613;">&nbsp;</td></tr>
<tr><td class="email-pad" bgcolor="#0b0c0d" style="padding:28px 36px 26px;background-color:#0b0c0d;">
${brand}
<p style="margin:20px 0 0;color:#b7b9b8;font-size:10px;font-weight:400;line-height:16px;letter-spacing:2px;">CONTACTOS DO WEBSITE</p>
</td></tr>
<tr><td class="email-pad" bgcolor="#191b1c" style="padding:32px 36px 28px;background-color:#191b1c;">
<p style="margin:0 0 12px;color:#c3c5c4;font-size:10px;line-height:16px;font-weight:700;letter-spacing:1.8px;">NOVA MENSAGEM</p>
<h1 class="email-heading" style="margin:0 0 14px;color:#f1f2ef;font-size:32px;line-height:39px;font-weight:600;letter-spacing:-1px;overflow-wrap:anywhere;word-break:break-word;">${subject}</h1>
<p style="margin:0;color:#b7b9b8;font-size:14px;line-height:23px;overflow-wrap:anywhere;word-break:break-word;">${name} enviou uma mensagem através do website.</p>
</td></tr>
<tr><td class="email-pad" bgcolor="#191b1c" style="padding:0 36px 28px;background-color:#191b1c;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;border-top:1px solid #383a3b;border-bottom:1px solid #383a3b;">
<tr><td style="padding:20px 0;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;"><tr>
<td class="contact-column" width="40%" valign="top" style="width:40%;padding:0 20px 0 0;overflow-wrap:anywhere;word-break:break-word;"><p style="margin:0 0 7px;color:#a6aaa8;font-size:10px;line-height:16px;font-weight:400;letter-spacing:1.3px;">NOME</p><p style="margin:0;color:#f1f2ef;font-size:15px;font-weight:600;line-height:23px;">${name}</p></td>
<td class="contact-column contact-email" width="60%" valign="top" style="width:60%;padding:0;overflow-wrap:anywhere;word-break:break-word;"><p style="margin:0 0 7px;color:#a6aaa8;font-size:10px;line-height:16px;font-weight:400;letter-spacing:1.3px;">EMAIL</p><a href="${reply}" style="color:#f1f2ef;font-size:15px;line-height:23px;text-decoration:underline;">${email}</a></td>
</tr></table>
</td></tr></table>
</td></tr>
<tr><td class="email-pad" bgcolor="#191b1c" style="padding:0 36px 28px;background-color:#191b1c;">
<h2 style="margin:0 0 12px;color:#a6aaa8;font-size:10px;font-weight:400;line-height:16px;letter-spacing:1.3px;">MENSAGEM</h2>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#242627" style="table-layout:fixed;background-color:#242627;border:1px solid #383a3b;border-radius:6px;"><tr><td class="message-pad" style="padding:22px 24px;color:#f1f2ef;font-size:16px;line-height:27px;overflow-wrap:anywhere;word-break:break-word;">${message}</td></tr></table>
</td></tr>
<tr><td class="email-pad" bgcolor="#191b1c" style="padding:0 36px 34px;background-color:#191b1c;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="#e30613" style="background-color:#e30613;border-radius:3px;mso-padding-alt:15px 22px;"><a href="${reply}" style="display:inline-block;padding:15px 22px;border:1px solid #e30613;border-radius:3px;color:#ffffff;font-size:13px;line-height:18px;font-weight:600;text-decoration:none;">Responder ao contacto&nbsp;&nbsp; <img src="cid:${contactEmailArrowId}" width="14" height="14" alt="" aria-hidden="true" style="display:inline-block;width:14px;height:14px;vertical-align:-2px;border:0;"></a></td></tr></table>${options.taskUrl ? `<a href="${escapeHtml(options.taskUrl)}" style="display:inline-block;margin-top:14px;padding:11px 18px;border:1px solid #626568;border-radius:3px;color:#fff;font-size:14px;text-decoration:none;">Criar tarefa</a>` : ''}
</td></tr>
<tr><td class="email-pad" bgcolor="#141617" style="padding:24px 36px;background-color:#141617;border-top:1px solid #383a3b;overflow-wrap:anywhere;word-break:break-word;">
<p style="margin:0 0 7px;color:#a6aaa8;font-size:10px;font-weight:400;line-height:16px;letter-spacing:1.3px;">${vehicle}</p>
<p style="margin:0 0 18px;color:#d6d8d6;font-size:12px;line-height:20px;">${page}</p>
<p style="margin:0;color:#a6aaa8;font-size:12px;line-height:20px;">Um pedido de visita não constitui um agendamento confirmado. Responda ao cliente para combinar o horário.</p>
</td></tr>
<tr><td align="center" style="padding:22px 12px 0;color:#a6aaa8;font-size:10px;line-height:18px;">Auto Nunes Martins &nbsp;&middot;&nbsp; Notificação interna do website</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}
