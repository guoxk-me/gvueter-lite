import { createRouter, createWebHistory, type RouterHistory } from 'vue-router';
import { routes } from './routes';

// AI modified: history is injectable for isolated navigation tests; production URLs use normal paths.
export function createAppRouter(
  history: RouterHistory = createWebHistory(import.meta.env.BASE_URL),
) {
  return createRouter({ history, routes });
}
