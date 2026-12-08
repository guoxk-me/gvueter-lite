import { mockJobHandlers } from './jobs';
import { settingsHandlers } from './settings';
import { auditLogsStore } from './state';
import { authSessionsHandlers } from './auth-sessions-handlers';
import { usersRolesHandlers } from './users-roles-handlers';
import { dictsHandlers } from './dicts-handlers';
import { departmentsHandlers } from './departments-handlers';
import { notificationsFilesHandlers } from './notifications-files-handlers';
import { auditMonitorHandlers } from './audit-monitor-handlers';
export {
  restoreDemoDirectory,
  demoDirectoryUser,
  syncMockUserProfile,
  finishDemoPasswordChange,
} from './state';

// AI modified: handlers in every domain operate on the same demo directory.
export const identityHandlers = [
  ...settingsHandlers,
  ...mockJobHandlers((entry) => auditLogsStore.unshift(entry)),
  ...authSessionsHandlers,
  ...usersRolesHandlers,
  ...dictsHandlers,
  ...departmentsHandlers,
  ...notificationsFilesHandlers,
  ...auditMonitorHandlers,
];
