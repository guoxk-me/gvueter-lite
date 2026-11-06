// AI modified: the main entry awaits mocks in development; failures never fall back to real APIs.
export async function startMocks() {
  const { network } = await import('virtual:msw');
  const { handlers } = await import('./contacts/handlers');
  const { authHandlers } = await import('./auth/handlers');
  const { createMockSessionGateway } = await import('./auth/client');
  network.configure({ handlers: [...authHandlers, ...handlers], onUnhandledFrame: 'bypass' });
  await network.enable();
  return createMockSessionGateway();
}
