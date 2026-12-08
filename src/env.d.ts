declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, unknown>;
  export default component;
}

interface ImportMetaEnv {
  readonly VITE_WEBMCP_ENABLED?: string;
}

declare const __APP_BUILD_ID__: string;

declare const __APP_ABOUT_INFO__: {
  name: string;
  version: string;
  license: string;
  homepage: string;
  repositoryUrl: string;
  nodeEngine: string;
  buildTime: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
