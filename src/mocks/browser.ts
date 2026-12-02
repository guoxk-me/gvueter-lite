// AI modified: the main entry awaits mocks in development; failures never fall back to real APIs.
export async function startMocks() {
  const { network } = await import('virtual:msw');
  const { handlers } = await import('./contacts/handlers');
  const { authHandlers } = await import('./auth/handlers');
  const { identityHandlers, restoreDemoDirectory } = await import('./identity/handlers');
  const { createMockSessionGateway } = await import('./auth/client');
  await restoreDemoDirectory();
  network.configure({
    handlers: [...authHandlers, ...identityHandlers, ...handlers],
    onUnhandledFrame: 'bypass',
  });
  await network.enable();
  // AI modified: resume interception after browser suspension without reloading or trusting stale identity.
  return createMockSessionGateway(async () => {
    await network.disable();
    await network.enable();
  });
}
