import { effectScope } from 'vue';
import { createToolContext, type WebMcpDependencies } from './context';
import { registerDomainTools } from './domain-tools';
import { registerShellTools } from './shell-tools';

export function installWebMcp(deps: WebMcpDependencies) {
  const scope = effectScope(true);
  try {
    scope.run(() => {
      const context = createToolContext(deps);
      registerShellTools(context);
      registerDomainTools(context);
    });
  } catch (error) {
    scope.stop();
    throw error;
  }
  return () => scope.stop();
}
