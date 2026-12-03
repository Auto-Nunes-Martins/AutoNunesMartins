const toastSelector = '[data-sonner-toast]';
const dragThreshold = 8;
const dismissDistance = { right: 56, down: 30 };

type Direction = keyof typeof dismissDistance;

interface Gesture {
  card: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
  direction?: Direction;
}

export function toastSwipe(node: HTMLElement) {
  const listenerController = new AbortController();
  const listeners = { capture: true, signal: listenerController.signal };
  let gesture: Gesture | undefined;
  let draggedCard: HTMLElement | undefined;

  function start(event: PointerEvent) {
    const target = event.target as Element;
    const card = target.closest<HTMLElement>(toastSelector);
    if (!card) return;
    if (event.isPrimary && !gesture) draggedCard = undefined;

    // Keep Sonner's drag capture off action buttons and their icons.
    if (
      !event.isPrimary || event.button !== 0 || gesture ||
      card.dataset.type === 'loading' || card.dataset.removed === 'true' ||
      target.closest('button, input, select, textarea, [role="button"]')
    ) {
      event.stopPropagation();
      return;
    }

    gesture = {
      card,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
  }

  function move(event: PointerEvent) {
    if (gesture?.pointerId !== event.pointerId) return;
    // Sonner captures the pointer and manages the stack. The CRM owns drag movement.
    event.stopPropagation();
    const x = event.clientX - gesture.startX;
    const y = event.clientY - gesture.startY;
    if (!gesture.moved) {
      if (Math.max(Math.abs(x), Math.abs(y)) < dragThreshold) return;
      gesture.moved = true;
      if (x >= Math.abs(y)) gesture.direction = 'right';
      else if (y >= Math.abs(x)) gesture.direction = 'down';
    }

    const { card, direction } = gesture;
    if (!direction) return;
    const distance = Math.max(0, direction === 'right' ? x : y);
    card.dataset.crmToastDrag = direction;
    card.style.setProperty('--crm-toast-distance', `${distance}px`);
    const progress = Math.min(distance / dismissDistance[direction], 1);
    card.style.setProperty('--crm-toast-opacity', String(1 - 0.22 * progress));
  }

  function finish(event: PointerEvent) {
    if (gesture?.pointerId !== event.pointerId) return;
    const { card, direction, moved, startX, startY } = gesture;
    gesture = undefined;
    delete card.dataset.crmToastDrag;
    if (moved) draggedCard = card;

    const released = event.type === 'pointerup';
    const distance = direction === 'right' ? event.clientX - startX : event.clientY - startY;
    if (released && direction && distance >= dismissDistance[direction] && card.dataset.removed !== 'true') {
      card.dataset.crmToastExit = direction;
      // Sonner's release handler reads this offset to dismiss the item and reflow the stack.
      card.style.setProperty('--swipe-amount', `${distance}px`);
      return;
    }

    card.style.removeProperty('--crm-toast-distance');
    card.style.removeProperty('--crm-toast-opacity');
    if (!released && card.isConnected) {
      // Sonner clears its gesture state and resumes the timer on pointerup.
      card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    }
  }

  node.addEventListener('pointerdown', start, listeners);
  node.addEventListener('pointermove', move, listeners);
  node.addEventListener('pointerup', finish, listeners);
  node.addEventListener('pointercancel', finish, listeners);
  node.addEventListener('lostpointercapture', finish, listeners);
  node.addEventListener('dragstart', (event) => {
    if (gesture) event.preventDefault();
  }, listeners);
  node.addEventListener('click', (event) => {
    if (!event.detail || (event.target as Element).closest(toastSelector) !== draggedCard) return;
    draggedCard = undefined;
    event.preventDefault();
    event.stopPropagation();
  }, listeners);

  return { destroy: () => listenerController.abort() };
}
