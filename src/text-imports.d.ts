// `import page from './page.html' with { loader: 'text' }`: a file as a string, which the Angular build supports.
declare module '*.html' {
  const content: string;
  export default content;
}
