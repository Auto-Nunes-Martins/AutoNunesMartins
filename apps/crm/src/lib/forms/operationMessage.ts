/** Keep transport failures actionable without exposing a browser's English error. */
export function operationMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError || (error instanceof Error && error.name === 'AbortError'))
    return 'Não foi possível ligar ao CRM. Os dados continuam neste ecrã; verifique a ligação e tente novamente.';
  return error instanceof Error && error.message ? error.message : fallback;
}
