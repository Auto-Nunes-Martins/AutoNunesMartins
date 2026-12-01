import type { FacebookHistory, FacebookState } from '@anm/types';
const states: Record<FacebookState, string> = {
  waiting: 'A aguardar o anúncio',
  queued: 'Em fila',
  preparing: 'A preparar',
  sending: 'A confirmar no Facebook',
  published: 'Publicado',
  cancelled: 'Cancelado',
  failed: 'Precisa de revisão',
  review: 'Resultado por confirmar',
};
export const publicationDate = new Intl.DateTimeFormat('pt-PT', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Lisbon',
});

export function facebookPostUrl(id: string | null) {
  return id && /^\d+(?:_\d+)?$/.test(id)
    ? 'https://www.facebook.com/' + id.replace('_', '/posts/')
    : null;
}
export function publicationState(post: FacebookHistory['posts'][number]) {
  if (
    post.kind === 'gallery' &&
    post.state === 'queued' &&
    post.dueAt &&
    Date.parse(post.dueAt) > Date.now()
  )
    return 'Agendada para ' + publicationDate.format(new Date(post.dueAt));
  if (post.kind === 'link' && post.state === 'published') return 'Ligação atualizada';
  return states[post.state];
}
