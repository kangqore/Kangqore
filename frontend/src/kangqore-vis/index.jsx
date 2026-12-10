// Public-website pieces of Kangqore VIS. The admin dashboard lives in the OS
// at /kangqore-view/admin/systems/vis (os/features/systems/vis); the old
// /admin/kangqore-vis/* URLs redirect there (shared/legacyRedirects.json).

export { default as KangqoreVisSEO } from './components/KangqoreVisSEO';
export { default as SchemaInjector } from './components/SchemaInjector';
export { default as BreadcrumbTrail } from './components/BreadcrumbTrail';
export { default as InternalLinkBlock } from './components/InternalLinkBlock';
export { default as FaqBlock } from './components/FaqBlock';
export { default as CtaButton } from './components/CtaButton';
export { default as WebVitalsReporter } from './components/WebVitalsReporter';
export { default as EntityBadge } from './components/EntityBadge';
export { useKangqoreVisPage } from './hooks/useKangqoreVisPage';
export { useWebVitals } from './hooks/useWebVitals';
export { useEntity } from './hooks/useEntity';
