import { z } from 'zod';
import { createHttpClient } from '@/http';
import { scenarioSchema, type Scenario } from './contracts';
// AI modified: mock controls are imported only by the development panel.
const http = createHttpClient({ baseURL: '/_mock/contacts' });
const acknowledgement = z.object({ ok: z.boolean() });
export function setScenario(scenario: Scenario) {
  return http.post('/scenario', scenario, {
    schema: acknowledgement,
    headers: { 'Content-Type': 'application/json' },
  });
}
export function resetContacts() {
  return http.post('/reset', undefined, { schema: acknowledgement });
}
export function readScenario() {
  return http.get('/scenario', { schema: scenarioSchema });
}
