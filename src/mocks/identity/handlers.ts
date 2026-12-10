import { usersRolesHandlers } from './users-roles-handlers';
export {
  restoreDemoDirectory,
  demoDirectoryUser,
  syncMockUserProfile,
  finishDemoPasswordChange,
} from './state';

// AI modified: handlers in every domain operate on the same demo directory.
export const identityHandlers = usersRolesHandlers;
