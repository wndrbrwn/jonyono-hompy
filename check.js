/* node check.js : 설치할 것 없이 index.html을 훑어서, 에러 없이 조용히 망가지는 것을 찾는다 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'), bad = [];
const from = html.lastIndexOf('<script>') + 8, js = html.slice(from, html.indexOf('</script>', from)), page = html.slice(0, from);
const lineOf = i => html.slice(0, from + i).split('\n').length;

/* 1. 문법 */
try { new vm.Script('(async()=>{' + js + '\n})') } catch (e) { bad.push('문법: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n').slice(0, 300)) }

/* 2. 같은 이름의 함수. 뒤의 것이 말없이 이긴다 */
const fn = {};
for (const m of js.matchAll(/^(?:async )?function ([\w$]+)/gm)) (fn[m[1]] ||= []).push(lineOf(m.index));
for (const k in fn) if (fn[k].length > 1) bad.push(`함수 이름이 겹친다: ${k} (${fn[k].join(', ')}행)`);

/* 3. 아무도 안 부르는 함수 */
const esc = s => s.replace(/\$/g, '\\$&');
for (const k in fn) if ((js.match(new RegExp('(?<![\\w$])' + esc(k) + '(?![\\w$])', 'g')) || []).length < 2) bad.push(`안 쓰는 함수: ${k} (${fn[k][0]}행)`);

/* 4. 한국어와 영어 문구의 짝 */
let TEXT = null;
const t0 = js.search(/^const TEXT=/m), t1 = js.search(/^const ITEMS=/m);
try { TEXT = vm.runInNewContext(js.slice(t0, t1).replace('const TEXT=', 'var TEXT=') + ';TEXT') } catch (e) { bad.push('TEXT를 읽지 못했다: ' + e.message) }
const shape = v => Array.isArray(v) ? 'array' + v.length : v && typeof v === 'object' ? 'object' : typeof v;
function pair(a, b, at) {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(k in a)) bad.push(`한국어 문구가 없다: ${at}${k}`); else if (!(k in b)) bad.push(`영어 문구가 없다: ${at}${k}`);
    else if (shape(a[k]) !== shape(b[k])) bad.push(`한국어와 영어의 모양이 다르다: ${at}${k} (${shape(a[k])}, ${shape(b[k])})`);
    else if (shape(a[k]) === 'object') pair(a[k], b[k], at + k + '.');
  }
}

/* 5. 단추: 문구가 있는지, 첫 화면의 한국어가 TEXT와 같은지, 자리와 할 일이 있는지 */
if (TEXT) {
  pair(TEXT.ko, TEXT.en, '');
  for (const m of page.matchAll(/<(\w+)([^>]*\bdata-([at])="(\w+)"[^>]*)>([^<]*)/g)) {
    const [, , attr, kind, key, body] = m, want = TEXT.ko[key];
    if (want === undefined) { bad.push(`단추의 문구가 없다: ${key}`); continue }
    const got = kind === 'a' ? /aria-label="([^"]*)"/.exec(attr)?.[1] : body;
    if (typeof want === 'string' && got && got !== want) bad.push(`첫 화면의 글이 TEXT.ko와 다르다: ${key} "${got}" / "${want}"`);
  }
}
const ids = [...page.matchAll(/\bid="([\w-]+)"/g)].map(m => m[1]);
ids.filter((v, i) => ids.indexOf(v) !== i).forEach(v => bad.push(`HTML id가 겹친다: ${v}`));
for (const m of js.matchAll(/\bact\('(\w+)',/g)) {
  if (!ids.includes(m[1])) bad.push(`act에 있는 단추가 HTML에 없다: ${m[1]}`);
  if (!new RegExp('[{,\\s]' + m[1] + ':\\[').test(js)) bad.push(`단추의 자리가 SPOT에 없다: ${m[1]}`);
}

/* 6. 저장소에 올리면 안 되는 것 */
if (/<<<<<<<|>>>>>>>/.test(html)) bad.push('합치다 만 자국이 있다');

if (bad.length) { console.error(bad.map(v => '✗ ' + v).join('\n')); process.exit(1) }
console.log(`이상 없음 (함수 ${Object.keys(fn).length}개, 문구 ${TEXT ? Object.keys(TEXT.ko).length : 0}개, ${Math.round(html.length / 1024)}K자)`);
