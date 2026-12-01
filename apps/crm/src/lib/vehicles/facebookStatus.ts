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
type Post = FacebookHistory['posts'][number];

function galleryScheduled(post: Post) {
  return (
    post.kind === 'gallery' &&
    post.state === 'queued' &&
    !!post.dueAt &&
    Date.parse(post.dueAt) > Date.now()
  );
}

export function publicationState(post: Post) {
  if (post.dueAt && galleryScheduled(post))
    return 'Agendada para ' + publicationDate.format(new Date(post.dueAt));
  if (post.kind === 'link' && post.state === 'published') return 'Ligação atualizada';
  return states[post.state];
}

export function facebookDestinationStatus(history: FacebookHistory | null | undefined) {
  const posts = history?.posts.filter((post) => post.kind !== 'link') ?? [];
  const attention = posts.find((post) => post.state === 'failed' || post.state === 'review');
  const active = posts.find((post) =>
    post.state === 'preparing' || post.state === 'sending' || (post.state === 'queued' && !galleryScheduled(post)),
  );
  const scheduled = posts.find(galleryScheduled);
  const gallery = posts.find((post) => post.kind === 'gallery');
  const arrival = posts.find((post) => post.kind === 'arrival');
  if (gallery?.state === 'published' && arrival?.state === 'published') return 'Anúncio e galeria publicados';
  const post = attention ?? active ?? scheduled ?? gallery ?? arrival;
  if (!post) return '';
  if (post === scheduled) return 'Galeria agendada';
  const name = post.kind === 'gallery' ? 'Galeria' : 'Anúncio';
  if (post.state === 'published') return `${name} publicad${post.kind === 'gallery' ? 'a' : 'o'}`;
  if (post.state === 'cancelled') return `${name} cancelad${post.kind === 'gallery' ? 'a' : 'o'}`;
  return `${name} · ${publicationState(post)}`;
}
