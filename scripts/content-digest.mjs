import {createHash} from 'node:crypto';
import {extname} from 'node:path';
const textExtensions=new Set(['.mjs','.js','.css','.html','.json','.md','.py']);
export function hashContent(bytes,filename) {
 const content=textExtensions.has(extname(filename).toLowerCase())?Buffer.from(bytes).toString('utf8').replace(/\r\n?/g,'\n'):bytes;
 return createHash('sha256').update(content).digest('hex').slice(0,12);
}
