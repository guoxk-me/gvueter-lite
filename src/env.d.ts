declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, unknown>;
  export default component;
}

interface ImportMetaEnv {
  readonly VITE_WEBMCP_ENABLED?: string;
}

declare const __APP_BUILD_ID__: string;
