<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { useClerkContext } from 'svelte-clerk';
  import { dark } from '@clerk/themes';
  import { theme } from '$lib/stores/theme';
  import { invalidateAll } from '$app/navigation';
  import {
    ArrowUpRight,
    Camera,
    Check,
    ChevronDown,
    Eye,
    EyeOff,
    Monitor,
    Smartphone,
    RotateCw,
    Plus,
    Trash2,
  } from 'lucide-svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import AccountVerification from './AccountVerification.svelte';
  import AccountDeletion from './AccountDeletion.svelte';
  import { securityModalHost } from '$lib/account/securityModal';
  import {
    accountSettings,
    accountFailure,
    avatarProblem,
    extraAccountOptions,
    needsReverification,
    passwordProblem,
    passwordRequirements,
    verificationLevel,
    type AccountUser,
    type Email,
  } from '$lib/account/profile';
  import { clearFormErrors, showFormErrors, showInvalidFormFields } from '$lib/forms/formFeedback';
  import '$lib/styles/accountProfile.css';

  const ctx = useClerkContext();
  const user = $derived(ctx.user);
  const settings = $derived(accountSettings(ctx.clerk));
  const extraOptions = $derived(user ? extraAccountOptions(user, settings) : []);
  let verify: AccountVerification;
  let portalHost: HTMLDivElement;
  let securityPortal: ReturnType<typeof securityModalHost> | undefined;
  onMount(() => {
    securityPortal = securityModalHost(portalHost);
    return () => securityPortal?.destroy();
  });
  function openSecurity(path: string) {
    if (locked || !ctx.clerk) return;
    securityPortal?.open((getContainer) =>
      ctx.clerk?.openUserProfile({
        getContainer,
        __experimental_startPath: path,
        apiKeysProps: { hide: true },
        appearance: { baseTheme: $theme === 'dark' ? dark : undefined },
      }),
    );
  }
  let identity = $state('');
  let firstName = $state('');
  let lastName = $state('');
  let username = $state('');
  let busy = $state('');
  const disclosure = $derived({
    duration: prefersReducedMotion.current ? 0 : 190,
    easing: cubicOut,
  });
  let success = $state('');
  let feedbackFor = $state('');
  let passwordOpen = $state(false);
  let emailOpen = $state(false);
  let failedPhoto = $state('');
  let passwordToggle = $state<HTMLButtonElement>();
  let emailToggle = $state<HTMLButtonElement>();
  let pendingConfirmation = $state<{
    account: AccountUser;
    message: string;
    after?: () => void;
  } | null>(null);
  const locked = $derived(!!busy || !!pendingConfirmation);
  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmation = $state('');
  let visiblePasswords = $state(false);
  let signOutOthers = $state(false);
  let avatar = $state<File | null>(null);
  let preview = $state('');
  let email = $state('');
  let code = $state('');
  let verifyingEmail = $state<Email | null>(null);
  let sessions = $state<Awaited<ReturnType<AccountUser['getSessions']>>>([]);
  let sessionsLoading = $state(false);
  let sessionsError = $state('');
  let sessionRequest = 0;
  let profileForm = $state<HTMLFormElement>(null!);
  let avatarForm = $state<HTMLFormElement>(null!);
  let passwordForm = $state<HTMLFormElement>(null!);
  let emailForm = $state<HTMLFormElement>(null!);
  let securityForm = $state<HTMLFormElement>(null!);
  let active = true;
  const enabled = (field: string) => !!settings?.attributes[field]?.enabled;
  const required = (field: string) => !!settings?.attributes[field]?.required;
  const emailCodeEnabled = $derived(
    settings?.attributes.email_address?.verifications?.includes('email_code') ?? false,
  );
  const displayName = $derived(user?.fullName || user?.username || 'A tua conta');
  const initials = $derived(
    displayName
      .split(/\s+/)
      .map((s) => s[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );
  const profileDirty = $derived(
    !!user &&
      (firstName !== (user.firstName ?? '') ||
        lastName !== (user.lastName ?? '') ||
        username !== (user.username ?? '')),
  );

  function resetName() {
    firstName = user?.firstName ?? '';
    lastName = user?.lastName ?? '';
    username = user?.username ?? '';
  }
  function cancelName() {
    if (locked) return;
    clearFormErrors(profileForm);
    resetName();
    profileForm.querySelector('input')?.focus({ preventScroll: true });
  }
  function clearPreview() {
    if (preview) URL.revokeObjectURL(preview);
    preview = '';
    avatar = null;
  }
  function clearPassword() {
    currentPassword = '';
    newPassword = '';
    confirmation = '';
    visiblePasswords = false;
    signOutOthers = false;
  }
  function clearSecrets() {
    clearPassword();
    code = '';
  }
  function togglePassword() {
    if (locked) return;
    clearFormErrors(passwordForm);
    clearPassword();
    if (feedbackFor === 'password') success = '';
    passwordOpen = !passwordOpen;
    if (!passwordOpen) passwordToggle?.focus({ preventScroll: true });
  }
  function toggleEmail() {
    if (locked) return;
    clearFormErrors(emailForm);
    code = '';
    email = '';
    verifyingEmail = null;
    if (feedbackFor === 'email') success = '';
    emailOpen = !emailOpen;
    if (!emailOpen) emailToggle?.focus({ preventScroll: true });
  }
  function cancelOnEscape(event: KeyboardEvent, cancel: () => void) {
    if (event.key === 'Escape' && !event.defaultPrevented && !locked) {
      event.preventDefault();
      cancel();
    }
  }
  function editFeedback(section: string) {
    if (feedbackFor === section && !locked) success = '';
  }
  onDestroy(() => {
    active = false;
    clearPreview();
    clearSecrets();
  });
  $effect(() => {
    const id = user?.id ?? '';
    if (id !== identity)
      untrack(() => {
        identity = id;
        resetName();
        emailOpen = passwordOpen = false;
        feedbackFor = failedPhoto = '';
        for (const form of [profileForm, avatarForm, emailForm, passwordForm, securityForm]) {
          if (form) clearFormErrors(form);
        }
        verify?.cancel();
        pendingConfirmation = null;
        clearPreview();
        clearSecrets();
        email = '';
        verifyingEmail = null;
        success = '';
        sessions = [];
        sessionRequest++;
        sessionsLoading = false;
        if (id) void loadSessions();
      });
  });

  async function protectedAction<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (!needsReverification(error)) throw error;
      if (!(await verify.verify(verificationLevel(error))))
        throw new Error('Verification cancelled');
      return await action(); // Clerk still authorizes the retried request; never skip its checks.
    }
  }
  async function run(
    form: HTMLFormElement,
    key: string,
    action: (account: AccountUser) => Promise<unknown>,
    message: string,
    after?: () => void,
  ) {
    if (locked || !user) return;
    const account = user;
    feedbackFor = key;
    busy = key;
    success = '';
    clearFormErrors(form);
    let sent = false;
    try {
      await protectedAction(() => action(account));
      sent = true;
      if (!active || ctx.user?.id !== account.id) return;
      // Mutations and their fresh read must both succeed before announcing success.
      await account.reload();
      if (!active || ctx.user?.id !== account.id) return;
      after?.();
      success = message;
      try {
        await ctx.session?.getToken({ skipCache: true });
        await invalidateAll();
      } catch {
        success += ' Dados guardados. Recarrega a página para atualizar o restante painel.';
      }
    } catch (error) {
      if (active && ctx.user?.id === account.id) {
        if (sent) pendingConfirmation = { account, message, after };
        else
          showFormErrors(
            form,
            error instanceof Error && error.message === 'Verification cancelled'
              ? { error: 'Confirmação cancelada. A alteração não foi concluída.' }
              : accountFailure(error, key === 'avatar' ? 'avatar' : undefined),
          );
      }
    } finally {
      busy = '';
    }
  }
  async function confirmCurrentAccount() {
    const pending = pendingConfirmation;
    if (!pending || busy) return;
    busy = 'confirm';
    try {
      await pending.account.reload();
      if (!active || ctx.user?.id !== pending.account.id) return;
      pending.after?.();
      pendingConfirmation = null;
      success = pending.message;
      try {
        await ctx.session?.getToken({ skipCache: true });
        await invalidateAll();
      } catch {
        success += ' Recarrega a página para atualizar o restante painel.';
      }
    } catch {
      success =
        'Ainda não foi possível confirmar os dados atuais. Verifica a ligação e repete a confirmação.';
    } finally {
      busy = '';
    }
  }
  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !settings || showInvalidFormFields(profileForm)) return;
    const payload: Parameters<AccountUser['update']>[0] = {};
    if (enabled('first_name') && firstName !== (user?.firstName ?? ''))
      payload.firstName = firstName.trim() || null;
    if (enabled('last_name') && lastName !== (user?.lastName ?? ''))
      payload.lastName = lastName.trim() || null;
    if (enabled('username') && username !== (user?.username ?? ''))
      payload.username = username.trim() || null;
    if (!Object.keys(payload).length) return;
    await run(
      profileForm,
      'profile',
      (account) => account.update(payload),
      'Perfil atualizado.',
      resetName,
    );
  }
  async function chooseAvatar(event: Event) {
    const input = event.currentTarget as HTMLInputElement,
      file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    success = '';
    clearFormErrors(avatarForm);
    const problem = avatarProblem(file);
    if (problem) {
      showFormErrors(avatarForm, { issues: [{ path: ['avatar'], message: problem }] });
      return;
    }
    busy = 'avatar-preview';
    const accountId = user?.id;
    const candidate = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = candidate;
      await image.decode();
      if (image.naturalWidth < 1 || image.naturalHeight < 1) throw new Error('Invalid image');
      if (!active || ctx.user?.id !== accountId) {
        URL.revokeObjectURL(candidate);
        return;
      }
      clearPreview();
      avatar = file;
      preview = candidate;
    } catch {
      URL.revokeObjectURL(candidate);
      showFormErrors(avatarForm, {
        issues: [
          {
            path: ['avatar'],
            message: 'Não foi possível abrir esta fotografia. Escolhe outra imagem válida.',
          },
        ],
      });
    } finally {
      busy = '';
    }
  }
  async function saveAvatar(event: SubmitEvent) {
    event.preventDefault();
    if (!avatar) return;
    const file = avatar;
    await run(
      avatarForm,
      'avatar',
      (account) => account.setProfileImage({ file }),
      'Fotografia atualizada.',
      clearPreview,
    );
  }
  async function savePassword(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !settings) return;
    clearFormErrors(passwordForm);
    const issues: { path: string[]; message: string }[] = [];
    if (user?.passwordEnabled && !currentPassword)
      issues.push({ path: ['currentPassword'], message: 'Introduz a palavra-passe atual.' });
    const problem = passwordProblem(newPassword, settings);
    if (problem) issues.push({ path: ['newPassword'], message: problem });
    if (newPassword !== confirmation || !confirmation)
      issues.push({
        path: ['confirmation'],
        message: 'A confirmação deve ser igual à nova palavra-passe.',
      });
    if (issues.length) {
      showFormErrors(passwordForm, { issues });
      return;
    }
    await run(
      passwordForm,
      'password',
      (account) =>
        account.updatePassword({
          ...(account.passwordEnabled ? { currentPassword } : {}),
          newPassword,
          signOutOfOtherSessions: signOutOthers,
        }),
      'Palavra-passe atualizada.',
      () => {
        clearPassword();
        passwordOpen = false;
        void tick().then(() => passwordToggle?.focus({ preventScroll: true }));
        void loadSessions();
      },
    );
  }
  async function sendCode(address: Email) {
    if (!emailCodeEnabled || locked) return;
    emailOpen = true;
    code = '';
    await run(
      emailForm,
      'email',
      async () => {
        verifyingEmail = address;
        await address.prepareVerification({ strategy: 'email_code' });
      },
      'Código enviado. Confirma o email para o poder utilizar.',
      () => {
        code = '';
      },
    );
    await tick();
    if (verifyingEmail && !locked) document.getElementById('account-email-code')?.focus();
  }
  async function addEmail(event: SubmitEvent) {
    event.preventDefault();
    if (busy || showInvalidFormFields(emailForm) || !emailCodeEnabled) return;
    const value = email.trim();
    await run(
      emailForm,
      'email',
      async (account) => {
        // Reuse an existing pending address after a failed send/read; do not create duplicates.
        const existing =
          verifyingEmail?.emailAddress === value
            ? verifyingEmail
            : account.emailAddresses.find(
                (a) => a.emailAddress.toLowerCase() === value.toLowerCase(),
              );
        const address = existing ?? (await account.createEmailAddress({ email: value }));
        verifyingEmail = address;
        await address.prepareVerification({ strategy: 'email_code' });
      },
      'Código enviado para o novo email. A conta ainda mantém o email principal atual.',
      () => {
        code = '';
      },
    );
    await tick();
    if (verifyingEmail && !locked) document.getElementById('account-email-code')?.focus();
  }
  async function confirmEmail(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !verifyingEmail) return;
    clearFormErrors(emailForm);
    if (!code.trim()) {
      showFormErrors(emailForm, {
        issues: [{ path: ['code'], message: 'Introduz o código recebido por email.' }],
      });
      return;
    }
    const address = verifyingEmail;
    await run(
      emailForm,
      'email',
      async () => {
        const result = await address.attemptVerification({ code: code.trim() });
        if (result.verification.status !== 'verified') throw new Error('Email not verified');
      },
      'Email verificado. Já podes defini-lo como principal.',
      () => {
        verifyingEmail = null;
        code = '';
        email = '';
        emailOpen = false;
        void tick().then(() => emailToggle?.focus({ preventScroll: true }));
      },
    );
  }
  async function loadSessions() {
    const account = ctx.user;
    if (!account || sessionsLoading) return;
    const request = ++sessionRequest;
    sessionsLoading = true;
    sessionsError = '';
    try {
      const result = await account.getSessions();
      if (active && request === sessionRequest && ctx.user?.id === account.id)
        sessions = result.filter((s) => s.status === 'active');
    } catch {
      if (active && request === sessionRequest)
        sessionsError = 'Não foi possível carregar as sessões. Tenta de novo.';
    } finally {
      if (request === sessionRequest) sessionsLoading = false;
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key !== 'Escape' || !(e.target instanceof Element)) return;
    const form = e.target.closest('form');
    if (form === passwordForm && passwordOpen) cancelOnEscape(e, togglePassword);
    if (form === emailForm && emailOpen) cancelOnEscape(e, toggleEmail);
    if (form === profileForm && profileDirty) cancelOnEscape(e, cancelName);
  }}
/>

{#snippet feedback(key: string)}
  {#if feedbackFor === key && pendingConfirmation}
    <div class="account-notice" transition:slide={disclosure}>
      <p role="alert">
        A alteração foi enviada. Confirma o estado da conta para atualizar os dados sem repetir o
        pedido.
      </p>
      {#if success}<p role="status">{success}</p>{/if}
      <Button variant="outline" loading={busy === 'confirm'} onclick={confirmCurrentAccount}
        >Confirmar estado da conta</Button
      >
    </div>
  {:else if feedbackFor === key && success}
    <p class="account-success" role="status" transition:slide={disclosure}>
      <Check size={16} aria-hidden="true" />{success}
    </p>
  {/if}
{/snippet}

<section
  id="perfil"
  tabindex="-1"
  class="account-profile crm-entry"
  aria-labelledby="profile-title"
>
  <h2 id="profile-title">Perfil e acesso</h2>
  {#if !ctx.isLoaded}
    <span class="sr-only" role="status">A carregar a tua conta…</span>
    <div class="account-pair" aria-hidden="true">
      <div class="account-panel account-placeholder">
        <div class="account-person">
          <Skeleton width="68px" height="68px" class="account-circle" /><Skeleton
            width="53%"
            height="16px"
          />
        </div>
        <div class="account-field-grid"><Skeleton height="44px" /><Skeleton height="44px" /></div>
        <Skeleton height="44px" /><Skeleton width="118px" height="44px" />
      </div>
      <div class="account-panel account-placeholder">
        <Skeleton width="50%" height="18px" /><Skeleton width="65%" /><Skeleton
          width="42%"
          height="18px"
        /><Skeleton width="78%" />
      </div>
    </div>
  {:else if !user}
    <p role="status">A sessão terminou. Volta a entrar para gerir a tua conta.</p>
  {:else}
    {#if !settings}
      <p role="alert" class="account-notice">
        Não foi possível obter as opções da tua conta. A edição está temporariamente indisponível.
        Recarrega a página para tentar novamente.
      </p>
    {/if}
    <div class="account-pair account-identity">
      <section class="account-panel" aria-label="Identificação e fotografia">
        <form
          bind:this={avatarForm}
          class="account-form account-photo-form"
          onsubmit={saveAvatar}
          novalidate
        >
          <div class="account-person">
            <div class="account-avatar">
              {#if preview || (user.hasImage && user.imageUrl && failedPhoto !== user.imageUrl)}
                <img
                  src={preview || user.imageUrl}
                  alt={preview ? 'Pré-visualização da nova fotografia' : 'A tua fotografia'}
                  onerror={(e) => (failedPhoto = e.currentTarget.getAttribute('src') ?? '')}
                />
              {:else}<span aria-hidden="true">{initials}</span>{/if}
            </div>
            <div>
              <h3>{displayName}</h3>
              <p id="photo-guidance">
                {preview ? 'Pré-visualização · por guardar' : 'JPEG, PNG ou WebP, até 5 MB.'}
              </p>
            </div>
          </div>
          <fieldset disabled={locked || !settings}>
            <div class="account-actions">
              <label class="account-upload" for="account-avatar-file"
                ><Camera size={18} aria-hidden="true" />{user.hasImage || preview
                  ? 'Escolher outra fotografia'
                  : 'Escolher fotografia'}</label
              >
              <input
                id="account-avatar-file"
                class="sr-only"
                type="file"
                name="avatar"
                aria-describedby="photo-guidance"
                accept="image/jpeg,image/png,image/webp"
                onchange={chooseAvatar}
              />
              {#if user.hasImage && !preview}
                <button
                  class="account-link account-remove-picture"
                  type="button"
                  aria-label="Remover fotografia"
                  onclick={async () => {
                    await run(
                      avatarForm,
                      'avatar',
                      (account) => account.setProfileImage({ file: null }),
                      'Fotografia removida.',
                      clearPreview,
                    );
                    await tick();
                    if (document.activeElement === document.body && !locked)
                      document
                        .getElementById('account-avatar-file')
                        ?.focus({ preventScroll: true });
                  }}><Trash2 size={16} aria-hidden="true" /><span>Remover</span></button
                >
              {/if}
            </div>
            {#if preview}
              <div class="account-actions" transition:slide={disclosure}>
                <Button type="submit" loading={busy === 'avatar'}>Guardar fotografia</Button>
                <Button
                  variant="ghost"
                  onclick={() => {
                    clearFormErrors(avatarForm);
                    clearPreview();
                    document.getElementById('account-avatar-file')?.focus({ preventScroll: true });
                  }}>Descartar</Button
                >
              </div>
            {/if}
          </fieldset>
          {@render feedback('avatar')}
        </form>
        <form
          bind:this={profileForm}
          class="account-form account-info"
          onsubmit={saveProfile}
          oninput={() => editFeedback('profile')}
          novalidate
        >
          <fieldset disabled={locked || !settings}>
            {#if enabled('first_name') || enabled('last_name')}
              <div class="account-field-grid">
                {#if enabled('first_name')}<div>
                    <label for="account-first-name">Nome {required('first_name') ? '*' : ''}</label
                    ><input
                      id="account-first-name"
                      name="firstName"
                      autocomplete="given-name"
                      required={required('first_name')}
                      bind:value={firstName}
                    />
                  </div>{/if}
                {#if enabled('last_name')}<div>
                    <label for="account-last-name">Apelido {required('last_name') ? '*' : ''}</label
                    ><input
                      id="account-last-name"
                      name="lastName"
                      autocomplete="family-name"
                      required={required('last_name')}
                      bind:value={lastName}
                    />
                  </div>{/if}
              </div>
            {:else if settings}<p>O nome é gerido pelo fornecedor de acesso da tua conta.</p>{/if}
            {#if enabled('username')}
              <div class="account-field">
                <label for="account-username"
                  >Nome de utilizador {required('username') ? '*' : ''}</label
                >
                <input
                  id="account-username"
                  name="username"
                  autocomplete="username"
                  required={required('username')}
                  minlength={settings?.usernameSettings.min_length}
                  maxlength={settings?.usernameSettings.max_length}
                  bind:value={username}
                  aria-describedby="username-limits"
                />
                <p id="username-limits">
                  Entre {settings?.usernameSettings.min_length} e {settings?.usernameSettings
                    .max_length} caracteres. A disponibilidade é confirmada ao guardar.
                </p>
              </div>
            {:else if settings}<p>O nome de utilizador não está disponível nesta conta.</p>{/if}
            {#if enabled('first_name') || enabled('last_name') || enabled('username')}
              <div class="account-actions">
                <Button
                  type="submit"
                  disabled={!profileDirty || locked}
                  loading={busy === 'profile'}
                  class="save-identity">Guardar perfil</Button
                >
                {#if profileDirty}<Button variant="ghost" onclick={cancelName}>Cancelar</Button
                  >{/if}
              </div>
            {/if}
          </fieldset>
          {@render feedback('profile')}
        </form>
      </section>
      <div class="account-access-stack">
        <section
          id="acesso"
          tabindex="-1"
          class="account-panel account-access"
          aria-label="Acesso e segurança"
        >
          <form
            bind:this={emailForm}
            class="account-form"
            onsubmit={verifyingEmail ? confirmEmail : addEmail}
            oninput={() => editFeedback('email')}
            novalidate
          >
            <div class="account-section-head">
              <h3>Email</h3>
              {#if enabled('email_address') && emailCodeEnabled}
                <button
                  type="button"
                  class="account-link"
                  bind:this={emailToggle}
                  disabled={locked}
                  aria-expanded={emailOpen}
                  aria-controls="email-editor"
                  onclick={toggleEmail}
                >
                  <Plus size={16} aria-hidden="true" /><span
                    >{emailOpen ? 'Fechar' : 'Adicionar email'}</span
                  >
                </button>
              {/if}
            </div>
            <ul class="account-list">
              {#each user.emailAddresses as address (address.id)}
                <li>
                  <div>
                    <strong>{address.emailAddress}</strong>
                    <p>
                      {address.id === user.primaryEmailAddressId ? 'Principal · ' : ''}{address
                        .verification.status === 'verified'
                        ? 'Verificado'
                        : 'Por verificar'}
                    </p>
                  </div>
                  {#if address.verification.status !== 'verified' && emailCodeEnabled && address.id !== verifyingEmail?.id}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={locked}
                      onclick={() => sendCode(address)}>Verificar email</Button
                    >
                  {:else if address.verification.status === 'verified' && address.id !== user.primaryEmailAddressId}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={locked}
                      onclick={() =>
                        run(
                          emailForm,
                          'email',
                          (account) => account.update({ primaryEmailAddressId: address.id }),
                          'Email principal atualizado.',
                        )}>Definir como principal</Button
                    >
                  {/if}
                </li>
              {:else}<li><p>Sem email associado.</p></li>{/each}
            </ul>
            {#if !(enabled('email_address') && emailCodeEnabled) && settings}
              <p>
                {extraOptions.some((option) => option.key === 'email')
                  ? 'Para alterar o email, use «Gerir email de acesso» nas opções de segurança.'
                  : 'O email de acesso não pode ser alterado nesta conta.'}
              </p>
            {/if}
            <div id="email-editor" class="account-editor" inert={!emailOpen}>
              {#if emailOpen}
                <fieldset
                  disabled={locked || !settings || !emailOpen}
                  transition:slide={disclosure}
                >
                  {#if verifyingEmail}
                    <div class="account-field">
                      <label for="account-email-code"
                        >Código para {verifyingEmail.emailAddress}</label
                      >
                      <input
                        id="account-email-code"
                        name="code"
                        type="text"
                        autocomplete="one-time-code"
                        inputmode="numeric"
                        bind:value={code}
                      />
                    </div>
                    <div class="account-actions">
                      <Button type="submit" loading={busy === 'email'}>Confirmar email</Button
                      ><Button variant="outline" onclick={() => sendCode(verifyingEmail!)}
                        >Reenviar código</Button
                      ><Button
                        variant="ghost"
                        onclick={() => {
                          verifyingEmail = null;
                          code = '';
                          clearFormErrors(emailForm);
                          success = '';
                          if (!enabled('email_address')) emailOpen = false;
                        }}>Voltar</Button
                      >
                    </div>
                  {:else}
                    <div class="account-field">
                      <label for="account-new-email">Adicionar novo email</label>
                      <input
                        id="account-new-email"
                        name="email"
                        type="email"
                        autocomplete="email"
                        required
                        bind:value={email}
                      />
                      <p>
                        O email atual mantém-se até verificar o novo endereço e o definir como
                        principal.
                      </p>
                    </div>
                    <div class="account-actions">
                      <Button type="submit" loading={busy === 'email'}
                        >Enviar código de verificação</Button
                      >
                      <Button variant="ghost" onclick={toggleEmail}>Cancelar</Button>
                    </div>
                  {/if}
                </fieldset>
              {/if}
            </div>
            {@render feedback('email')}
          </form>

          <form
            bind:this={passwordForm}
            onsubmit={savePassword}
            class="account-form"
            novalidate
            autocomplete="on"
          >
            <div class="account-section-head">
              <h3>Palavra-passe</h3>
              {#if enabled('password')}
                <button
                  class="account-link"
                  type="button"
                  bind:this={passwordToggle}
                  aria-label={passwordOpen
                    ? 'Fechar edição de palavra-passe'
                    : user.passwordEnabled
                      ? 'Alterar palavra-passe'
                      : 'Criar palavra-passe'}
                  aria-expanded={passwordOpen}
                  aria-controls="password-editor"
                  onclick={togglePassword}
                  disabled={locked}
                >
                  <span>{passwordOpen ? 'Fechar' : user.passwordEnabled ? 'Alterar' : 'Criar'}</span
                  ><ChevronDown size={16} aria-hidden="true" />
                </button>
              {/if}
            </div>
            {#if enabled('password')}
              {#if !user.passwordEnabled}<p>
                  A tua conta ainda não tem palavra-passe. Ao criar uma, poderá ser necessário
                  confirmar a tua identidade.
                </p>{/if}
              <div id="password-editor" class="account-editor" inert={!passwordOpen}>
                {#if passwordOpen}
                  <fieldset
                    disabled={locked || !settings || !passwordOpen}
                    transition:slide={disclosure}
                  >
                    {#if user.passwordEnabled}
                      <div class="account-field">
                        <label for="account-current-password">Palavra-passe atual</label>
                        <input
                          id="account-current-password"
                          name="currentPassword"
                          type={visiblePasswords ? 'text' : 'password'}
                          autocomplete="current-password"
                          bind:value={currentPassword}
                        />
                      </div>
                    {/if}
                    <div class="account-field">
                      <label for="account-new-password">Nova palavra-passe</label><input
                        id="account-new-password"
                        name="newPassword"
                        type={visiblePasswords ? 'text' : 'password'}
                        autocomplete="new-password"
                        bind:value={newPassword}
                        aria-describedby="account-password-policy"
                      />
                      <div id="account-password-policy" class="account-policy">
                        <p>Requisitos da tua conta</p>
                        <ul>
                          {#if settings}{#each passwordRequirements(settings) as requirement}<li>
                                {requirement}
                              </li>{/each}{/if}
                        </ul>
                      </div>
                    </div>
                    <div class="account-field">
                      <label for="account-confirm-password">Confirmar nova palavra-passe</label
                      ><input
                        id="account-confirm-password"
                        name="confirmation"
                        type={visiblePasswords ? 'text' : 'password'}
                        autocomplete="new-password"
                        bind:value={confirmation}
                      />
                    </div>
                    <button
                      class="account-text-action"
                      type="button"
                      aria-pressed={visiblePasswords}
                      onclick={() => (visiblePasswords = !visiblePasswords)}
                      >{#if visiblePasswords}<EyeOff size={16} />{:else}<Eye
                          size={16}
                        />{/if}{visiblePasswords
                        ? 'Ocultar palavras-passe'
                        : 'Mostrar palavras-passe'}</button
                    >
                    <label class="account-check"
                      ><input type="checkbox" bind:checked={signOutOthers} />Terminar as outras
                      sessões ao guardar</label
                    >
                    <div class="account-actions">
                      <Button type="submit" loading={busy === 'password'}
                        >{user.passwordEnabled
                          ? 'Alterar palavra-passe'
                          : 'Criar palavra-passe'}</Button
                      ><Button variant="ghost" onclick={togglePassword}>Cancelar</Button>
                    </div>
                  </fieldset>
                {/if}
              </div>
            {:else if settings}<p>
                Esta conta usa {user.externalAccounts.map((a) => a.provider).join(', ') ||
                  'outro método de acesso'}. A palavra-passe não está disponível. Continua a usar o
                teu fornecedor de acesso.
              </p>{/if}
            {@render feedback('password')}
          </form>

          <div class="account-security">
            <h3>Segurança</h3>
            <p>
              {user.twoFactorEnabled
                ? 'Autenticação de dois fatores ativa.'
                : 'A autenticação de dois fatores ainda não está ativa.'}
            </p>
            {#if user.externalAccounts.length}<p>
                Contas associadas · {user.externalAccounts.map((a) => a.provider).join(', ')}
              </p>{/if}
            {#if extraOptions.length}
              <div class="account-options">
                {#each extraOptions as option (option.key)}
                  <button
                    class="account-link"
                    type="button"
                    disabled={locked}
                    onclick={() => openSecurity(option.path)}
                    >{option.label}<ArrowUpRight size={15} aria-hidden="true" /></button
                  >
                {/each}
              </div>
            {/if}
          </div>
        </section>

        <section
          id="sessoes"
          tabindex="-1"
          class="account-panel account-sessions"
          aria-labelledby="account-sessions-title"
        >
          <form bind:this={securityForm} class="account-form" onsubmit={(e) => e.preventDefault()}>
            <div class="account-section-head">
              <h3 id="account-sessions-title">Sessões ativas</h3>
              <button
                type="button"
                class="account-link"
                aria-label="Atualizar sessões"
                aria-busy={sessionsLoading}
                aria-disabled={sessionsLoading}
                disabled={locked}
                onclick={loadSessions}
              >
                <RotateCw size={16} aria-hidden="true" /><span>Atualizar</span>
              </button>
            </div>
            {#if sessionsLoading && !sessions.length}<div class="session-progress" role="status">
                <span class="sr-only">A carregar sessões…</span><Skeleton width="44%" /><Skeleton
                  width="65%"
                />
              </div>{/if}
            {#if sessionsError}<p class="account-session-error" role="status">
                {sessionsError}
              </p>{/if}
            <ul class="account-list">
              {#each sessions as session (session.id)}
                {@const device =
                  (session.latestActivity?.browserName || 'Navegador') +
                  ' · ' +
                  (session.latestActivity?.deviceType ||
                    (session.latestActivity?.isMobile ? 'Telemóvel' : 'Computador'))}
                <li>
                  <div class="account-device">
                    {#if session.latestActivity?.isMobile || /mobile|phone|telemóvel/i.test(session.latestActivity?.deviceType ?? '')}<Smartphone
                        size={19}
                        aria-hidden="true"
                      />{:else}<Monitor size={19} aria-hidden="true" />{/if}
                    <div>
                      <strong>{device}</strong>
                      <p>
                        {session.id === ctx.session?.id ? 'Esta sessão · ' : ''}Última atividade · {new Intl.DateTimeFormat(
                          'pt-PT',
                          { dateStyle: 'short', timeStyle: 'short' },
                        ).format(session.lastActiveAt)}
                      </p>
                    </div>
                  </div>
                  {#if session.id !== ctx.session?.id}
                    <Button
                      variant="outline"
                      neutralFeedback={false}
                      size="sm"
                      disabled={locked || sessionsLoading}
                      onclick={() =>
                        run(
                          securityForm,
                          'session',
                          () => session.revoke(),
                          'Sessão terminada.',
                          () => {
                            sessions = sessions.filter((s) => s.id !== session.id);
                          },
                        )}>Terminar sessão<span class="sr-only"> em {device}</span></Button
                    >
                  {/if}
                </li>
              {:else}
                {#if !sessionsLoading && !sessionsError}<li>
                    <p>Não foram encontradas sessões ativas.</p>
                  </li>{/if}
              {/each}
            </ul>
            {@render feedback('session')}
          </form>
        </section>
      </div>
    </div>
  {/if}
</section>

<AccountVerification bind:this={verify} />
<AccountDeletion
  disabled={locked}
  onbusychange={(deleting) => {
    if (deleting) busy = 'delete-account';
    else if (busy === 'delete-account') busy = '';
  }}
/>

<div class="account-security-portal" bind:this={portalHost}></div>
