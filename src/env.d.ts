declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, unknown>;
  export default component;
}

interface ImportMetaEnv {
  readonly VITE_API_MODE?: string;
  readonly VITE_API_TARGET?: string;
  readonly VITE_CHECK_UPDATES?: string;
}

declare const __AI_ENABLED__: boolean;
declare const __APP_BUILD_ID__: string;
