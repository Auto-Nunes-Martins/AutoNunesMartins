<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { afterNavigate, beforeNavigate, goto, invalidate, invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';
  import { useClerkContext } from 'svelte-clerk';
  import { TriangleAlert } from 'lucide-svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { crmPath, crmRoute } from '$lib/paths';
  import { hasUnsavedForms } from '$lib/forms/formFeedback';
  import {
    bindCrmSession,
    crmSessionState,
    deferSessionNavigation,
    refreshCrmSession,
    currentCrmSessionIdentity,
    SessionUnavailable,
  } from '$lib/auth/session';

  const clerk = useClerkContext();
  const privatePage = $derived(crmRoute($page.url.pathname) !== '/');
  const overviewRoutes = new Set([
    '/dashboard',
    '/viaturas',
    '/clientes',
    '/vendas',
    '/tarefas',
    '/financeiro',
    '/atividade',
  ]);
  let lastCheck = 0;
  let checking = $state(false);
  let disposed = false;
  let navigationAttempt = 0;
  let checkedSessionId: string | null | undefined;
  const identityChanged = () =>
    checkedSessionId !== undefined && checkedSessionId !== (clerk.session?.id ?? null);

  $effect(() => {
    // Track SDK logout/account changes even when the current page stays open.
    if (clerk.isLoaded) currentCrmSessionIdentity();
  });

  if (typeof window !== 'undefined') {
    const unbind = bindCrmSession(
      async (options) => {
        // Hydration can precede Clerk's script. Wait for the SDK, not an assumed logout.
        const started = Date.now();
        while (!clerk.isLoaded && !disposed && Date.now() - started < 10000) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        if (disposed || !clerk.isLoaded) throw new SessionUnavailable(503);
        const session = clerk.session;
        const token = (await session?.getToken(options)) ?? null;
        if (session?.id !== clerk.session?.id) throw new SessionUnavailable(503);
        return token;
      },
      () => clerk.session?.id,
    );
    onDestroy(() => {
      disposed = true;
      deferSessionNavigation(false);
      unbind();
    });
  }

  async function recover(force = true, reload = false) {
    if (checking || !privatePage) return;
    checking = true;
    try {
      const resetLayout = force || identityChanged();
      await refreshCrmSession(resetLayout);
      lastCheck = Date.now();
      checkedSessionId = clerk.session?.id ?? null;
      // Revalidate overview data after resume, but never reset an editor or form.
      if (reload && overviewRoutes.has(crmRoute($page.url.pathname)) && !hasUnsavedForms()) {
        if (resetLayout) await invalidateAll();
        else await invalidate('crm:overview');
      }
    } catch {
      /* The session banner supplies recovery without discarding page state. */
    } finally {
      checking = false;
    }
  }

  beforeNavigate((navigation) => {
    deferSessionNavigation(false);
    const attempt = ++navigationAttempt;
    if (
      navigation.type === 'popstate' ||
      navigation.willUnload ||
      !navigation.to ||
      crmRoute(navigation.to.url.pathname) === '/'
    )
      return;
    if (Date.now() - lastCheck < 45000 && $crmSessionState === 'ready' && !identityChanged())
      return;
    navigation.cancel();
    // The app's unsaved-form guard runs next. Ask only on the resumed navigation,
    // after session renewal, rather than twice for a navigation already cancelled.
    deferSessionNavigation(true);
    const destination = navigation.to.url.href;
    // A normal idle check may reuse the SDK's still-valid token. Only recovery
    // after a rejected session needs to bypass that cache and reload the shell.
    const force = $crmSessionState !== 'ready' || identityChanged();
    void refreshCrmSession(force)
      .then(async () => {
        if (disposed || attempt !== navigationAttempt) return;
        const resetLayout = force || identityChanged();
        lastCheck = Date.now();
        checkedSessionId = clerk.session?.id ?? null;
        await goto(destination, {
          replaceState: crmRoute(navigation.from?.url.pathname ?? '') === '/a-entrar',
          invalidateAll: resetLayout,
        });
      })
      .catch(() => {
        /* Stay on the current page; the banner offers recovery. */
      });
  });

  // Cancelling a popstate makes Kit undo the browser's history movement.
  // Let it restore the entry and scroll first, then check the session in place.
  afterNavigate(({ type }) => {
    if (type !== 'popstate') return;
    const force = $crmSessionState !== 'ready' || identityChanged();
    if (force || Date.now() - lastCheck >= 45000) void recover(force, force);
  });

  onMount(() => {
    void recover(false);
    const resume = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 45000)
        void recover($crmSessionState !== 'ready', true);
    };
    const online = () => {
      lastCheck = 0;
      resume();
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('online', online);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', online);
    };
  });
</script>

{#if privatePage && ($crmSessionState === 'expired' || $crmSessionState === 'unavailable')}
  <aside class="session-notice status-surface" data-tone="warning">
    <div class="notice-copy" role="alert">
      <span class="notice-icon" aria-hidden="true"><TriangleAlert size={18} /></span>
      <div>
        <strong>{$crmSessionState === 'expired' ? 'A sessão precisa de ser validada' : 'Não foi possível validar a sessão'}</strong>
        <p>{$crmSessionState === 'expired'
          ? 'As alterações por guardar mantêm-se nesta página.'
          : 'Verifique a ligação e tente novamente.'}</p>
      </div>
    </div>
    <div>
      <Button variant="outline" loading={checking} onclick={() => recover(true, true)}>Tentar novamente</Button>
      <a href={crmPath('/')} target="_blank" rel="noopener noreferrer">Entrar noutra janela</a>
    </div>
  </aside>
{/if}

<style>
  .session-notice {
    position: fixed;
    z-index: 100;
    bottom: 84px;
    left: 50%;
    transform: translateX(-50%);
    width: min(600px, calc(100% - 32px));
    padding: 16px;
    border-radius: var(--radius-card);
    color: var(--color-text);
    box-shadow: var(--shadow-floating, 0 12px 30px #0005);
  }
  .notice-copy { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
  .notice-icon {
    display: grid;
    place-items: center;
    flex: 0 0 32px;
    height: 32px;
    color: var(--status-accent);
    background: color-mix(in srgb, currentColor 11%, transparent);
    border-radius: var(--radius-btn);
  }
  strong { font-size: 14px; font-weight: 650; }
  p { margin: 3px 0 0; color: var(--color-text-muted); font-size: 13px; }
  .session-notice > div:last-child {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    font-size: 13px;
    padding: 8px 12px;
    color: var(--color-text-muted);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
