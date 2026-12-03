import { toast, type ExternalToast } from 'svelte-sonner';
import type { ComponentType } from 'svelte';
import ToastLink from './ToastLink.svelte';

export function linkedSuccessToast(
  title: string,
  href: string,
  linkLabel: string,
  options: ExternalToast = {},
) {
  const id = toast.success(ToastLink as unknown as ComponentType, {
    ...options,
    classes: {
      ...options.classes,
      toast: ['linked-toast', options.classes?.toast].filter(Boolean).join(' '),
    },
    componentProps: {
      ...options.componentProps,
      title,
      href,
      linkLabel,
      onfollow: () => toast.dismiss(id),
    },
  });
  return id;
}
