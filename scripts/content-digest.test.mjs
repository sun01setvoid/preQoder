import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashContent} from './content-digest.mjs';
test('资源版本在 CRLF 与 LF 检出之间稳定，二进制文件按原字节计算',()=>{
 assert.equal(hashContent(Buffer.from('export const n=1;\r\n'),'module.mjs'),hashContent(Buffer.from('export const n=1;\n'),'module.mjs'));
 assert.equal(hashContent(Buffer.from('a{color:red}\r\n'),'style.css'),hashContent(Buffer.from('a{color:red}\n'),'style.css'));
 assert.notEqual(hashContent(Buffer.from([1,13,10,2]),'ref.png'),hashContent(Buffer.from([1,10,2]),'ref.png'));
});
