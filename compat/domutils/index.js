// cheerio-select 2 and css-select 5 expect the node guards removed in domutils 4.
export * from 'domutils-v4';
export { isTag, isCDATA, isText, isComment, isDirective, isDocument, hasChildren } from 'domhandler';
