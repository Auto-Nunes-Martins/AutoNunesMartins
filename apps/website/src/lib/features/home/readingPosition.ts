import type { Snapshot } from '@sveltejs/kit';

type Reading = {
  service: number;
  review: number;
  answers: boolean[];
  focus: number;
};

const questions = () => document.querySelectorAll<HTMLDetailsElement>('#sobre details');
const links = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('#why-us a, #sobre a'));

// Save a card instead of a pixel offset so returning at a different width
// still places a whole card at the start of the row.
function leadingCard(id: string) {
  const row = document.getElementById(id);
  if (!row?.scrollLeft) return 0;
  return Array.from(row.querySelectorAll<HTMLElement>(':scope > *')).findIndex(
    card => card.offsetLeft + card.offsetWidth / 2 > row.scrollLeft,
  );
}

function resumeRow(id: string, index: number) {
  if (index <= 0) return;
  const row = document.getElementById(id);
  const card = row?.children[index];
  if (row && card instanceof HTMLElement) row.scrollLeft = card.offsetLeft;
}

// Scoped to the homepage history entry. Leave page scroll to Kit and never
// store form values or the text of a review.
export const readingPosition: Snapshot<Reading | null> = {
  capture() {
    const service = leadingCard('service-photos');
    const review = leadingCard('reviews-track');
    const answers = Array.from(questions(), question => question.open);
    const focus = links().findIndex(link => link.matches(':focus-visible'));
    if (!service && !review && !answers.some(Boolean) && focus < 0) return null;
    return { service, review, answers, focus };
  },
  restore(saved) {
    if (!saved) return;
    // Older history entries can contain several open answers. Prioritise the
    // one the visitor followed and restore it without replaying the animation.
    const focused = links()[saved.focus];
    const answer = focused?.closest('details') ??
      Array.from(questions()).find((_, index) => saved.answers[index]);
    if (answer) {
      answer.setAttribute('data-resuming', '');
      answer.open = true;
      answer.getBoundingClientRect();
      answer.removeAttribute('data-resuming');
    }
    resumeRow('service-photos', saved.service);
    resumeRow('reviews-track', saved.review);
    if (!focused) return;
    // Kit resets hash focus on the next task. Restore keyboard focus after
    // that, without moving the viewport or overriding a subsequent choice.
    setTimeout(() => {
      if (focused.isConnected && document.activeElement === document.body) {
        focused.focus({ preventScroll: true });
      }
    }, 0);
  },
};
