// The parsed content/ files, provided at build time by scripts/content/plugin.ts.
declare module 'virtual:content' {
  const content: import('./shared/content.ts').Content;
  export default content;
}
