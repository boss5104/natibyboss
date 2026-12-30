/* ดึงประกาศ วันสอบ และตารางบรรยายจากเว็บเนติบัณฑิตยสภา แล้วเขียนเป็นไฟล์เดียวให้หน้าเว็บอ่าน
 *   node tools/nati_sync.mjs <โฟลเดอร์ปลายทาง>      → nati.json ภาพหนังสือประกาศ (nt-*.webp) และภาพของตารางที่ยังไม่ได้ถอดเป็นข้อความ
 * GitHub Actions รันให้ตามเวลา (.github/workflows/pages.yml) ถ้าเว็บต้นทางไม่ตอบจะจบด้วยรหัส 1 และเว็บใช้ข้อมูลชุดเดิมต่อ
 *
 * หลักที่ใช้
 * - วันสอบเอาจากประกาศเรื่องวันสอบฉบับล่าสุดของภาคนั้นเท่านั้น หัวตารางบรรยายและปฏิทินมักยังพิมพ์วันเดิมหลังมีการเลื่อน
 * - ฉบับล่าสุดอ่านวันไม่ออก หรือเลื่อนโดยยังไม่บอกวันใหม่ → บอกตามนั้น ไม่เอาวันจากฉบับเก่ามาแทน
 * - ไฟล์สแกน: ตัวอ่านภาพอ่านเลขไทยผิดบ่อย จึงรับเฉพาะวันที่ที่พิมพ์วันในสัปดาห์ไว้และตรงกับปฏิทิน
 * - data/nati-known.json = ไฟล์สแกนที่ถอดข้อความไว้แล้ว ผูกกับ SHA-256 ของไฟล์ เว็บเนติฯ เปลี่ยนไฟล์เมื่อไรจะเลิกใช้เอง */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOME = 'https://thethaibar.or.th/', EDU = HOME + 'education/', ANN = HOME + 'news/category/announcements/edu-announcements/', NEWS = HOME + 'news/';
const MAX_DOCS = 14, MAX_LETTERS = 20, MAX_PAGES = 8, MAX_BYTES = 15 * 1024 * 1024;

/** ตัวอ่านประกาศชุดเดียวกับที่หน้าเว็บใช้ (index.html) จึงแก้ที่เดียว */
export function reader(src = readFileSync(join(ROOT, 'index.html'), 'utf8')) {
  const cut = (a, b) => { const i = src.indexOf('\n' + a), j = src.indexOf('\n' + b, i); if (i < 0 || j < 0) throw new Error('ไม่พบ ' + a + ' ใน index.html'); return src.slice(i, j + 1); };
  const line = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('ไม่พบ ' + a + ' ใน index.html'); return src.slice(i, src.indexOf('\n', i + 1) + 1); };
  const code = [line('const thaiDigits ='), line('const DAY ='), line('const dayKey ='), line('const clip ='), cut('const PUA_TH', '/* ---------- แผนที่หัวข้อ'), line('const OCR_FIX ='), line('const ocrThai ='), cut('const TH_MONTHS =', '/** วันในสัปดาห์ของกำหนดการ')].join('\n');
  return vm.runInNewContext(code + '\n({ noticeText, noticeFacts, notePlan, NX, thaiDigits });', { window: { Intl }, Intl });
}

const ent = s => s.replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export const plain = s => ent(String(s).replace(/<span class="[^"]*badge[^]*?<\/span>/g, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const official = u => { try { const x = new URL(u, HOME); return x.protocol === 'https:' && /(^|\.)thethaibar\.or\.th$/.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } };

/** รายการข่าวในหน้าเว็บ: ชื่อ ลิงก์ วันที่ */
export function posts(html) {
  return [...html.matchAll(/<li class="wp-block-post [^]*?<\/li>/g)].map(([b]) => {
    const a = b.match(/<h\d[^>]*wp-block-post-title[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([^]*?)<\/a>/), d = b.match(/<time datetime="(\d{4}-\d\d-\d\d)/);
    return a && { title: plain(a[2]), link: official(ent(a[1])), date: d ? d[1] : '' };
  }).filter(x => x && x.title && x.link);
}
/** ลิงก์ในกล่อง "ตารางสอนและปฏิทินการศึกษา" ชื่ออยู่หน้าลิงก์ */
export function timetables(html) {
  return [...html.matchAll(/<li>((?:(?!<\/li>)[^])*?)<a[^>]*href="([^"]+)"[^>]*>[^]*?<\/a>\s*<\/li>/g)].map(m => ({ title: plain(m[1]), link: official(ent(m[2])) })).filter(x => x.link && /ตาราง|บรรยาย|ปฏิทิน/.test(x.title));
}
/** PDF ที่จัดชิดขอบแบบไทยเก็บตัวอักษรแยกกัน ("จากเดิ ม วั น อาทิ ต ย์") ทำให้หาคำว่า "เดิม" ไม่เจอ และวันก่อนเลื่อนกลายเป็นวันสอบ
 *  บรรทัดที่มีอาการนี้ให้ต่อตัวอักษรไทยกลับทั้งบรรทัด (ก่อนส่งให้ตัวซ่อมข้อความอื่น) */
export const unspace = t => String(t || '').split('\n').map(l => /[ก-ฮ][่-๋]? +[ัิ-ฺ็-๎]/.test(l) || (l.match(/(?<![ก-๙])[ก-ฮ](?![ก-๙])/g) || []).length > 1 ? l.replace(/([ก-๎]) +(?=[ก-๎])/g, '$1') : l).join('\n');
/** สมัยและภาคที่ข้อความพูดถึง */
export function termPart(R, s) {
  const t = R.thaiDigits(s), a = t.match(/สมัย\s*(?:ที่)?\s*(\d{2,3})/), b = t.match(/(?:^|[^ก-๙])ภาค(?:เรียน)?(?:ที่)?\s*(1|2|หนึ่ง|สอง)(?!\d)/);
  return { term: a ? Number(a[1]) : 0, part: b ? (/1|หนึ่ง/.test(b[1]) ? 1 : 2) : 0 };
}
/** ชื่อรายการที่รับจากไฟล์สแกน (ข้อความที่อ่านเพี้ยนมักได้ชื่ออื่นที่ไม่มีความหมาย) */
const KEYS = /^(?:วันสอบ|สอบ|รับสมัคร|สมัคร|ลงทะเบียน|ขึ้นทะเบียน|ชำระ|เริ่มบรรยาย|บรรยาย|เปิดภาคเรียน|ประกาศผล|ประกาศรายชื่อ|ตรวจ|ยื่นคำร้อง|ปฐมนิเทศ|พิธี)/;
const LEG = { 'สอบแพ่ง': 'civil', 'สอบอาญา': 'criminal', 'สอบวิ.แพ่ง': 'civpro', 'สอบวิ.อาญา': 'crimpro' };
const isExam = t => /วันสอบ|(?:เลื่อน|กำหนด)(?:วัน|การ)*สอบ/.test(t) && /ข้อเขียน|ความรู้ชั้น|วันสอบ/.test(t) && !/ปากเปล่า|รับสมัคร|ผลสอบ|ประกาศผล/.test(t);

/** รายการที่เป็นประกาศ (ไม่ใช่ข่าวกิจกรรม) ใหม่ไปเก่า · id คงเดิมตราบที่ลิงก์เดิม */
export const letters = (ann, news) => { const seen = new Set(); return ann.concat(news.filter(x => /^\s*(?:\(?ด่วน\)?\s*)?ประกาศ/.test(x.title))).filter(x => !seen.has(x.link) && seen.add(x.link)).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, MAX_LETTERS).map(x => ({ id: createHash('sha256').update(x.link).digest('hex').slice(0, 10), title: x.title, link: x.link, date: x.date || '' })); };

/** ประกาศที่อ่านแล้ว → ข้อมูลที่หน้าเว็บแสดง (แยกจากการดึง เพื่อให้ตรวจใน tools/check.mjs ได้)
 *  docs: [{ title, link, date, text, scan }] ใหม่ไปเก่า · notices: ประกาศพร้อมภาพ imgs: [[ไฟล์, กว้าง, สูง]] และจำนวนหน้าทั้งหมด n · tables: [{ title, link, img, known }] */
export function build(R, { docs = [], tables = [], news = [], notices = [], now = new Date() }) {
  const y0 = now.getFullYear(), exams = [], plan = [], off = []; let offSrc = null;
  const okDate = s => { const y = Number(s.slice(0, 4)); return y >= y0 - 1 && y <= y0 + 2; };
  docs.forEach((d, i) => { d.i = i; });
  const sorted = docs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.i - b.i);
  const src = d => ({ title: d.title, link: d.link, date: d.date || '' });
  for (const d of sorted) {
    const text = R.noticeText(unspace(d.text)), t1 = termPart(R, d.title), t2 = termPart(R, text.slice(0, 900)), term = t1.term || t2.term, part = t1.part || t2.part;
    let items = text || d.facts ? R.notePlan((d.facts || R.noticeFacts(text).map(x => x.join(': '))).join('\n'), d.date).plan.filter(p => okDate(p.start) && okDate(p.end)) : [];
    // ไฟล์สแกน: วันที่ทุกแห่งของรายการต้องมีวันในสัปดาห์พิมพ์ไว้และตรงกัน
    if (d.scan && items.length) { const good = new Set(R.NX.dates(R.NX.prep(text)).filter(x => !x.bad && !x.guess && x.ds.every(z => z.w)).flatMap(x => x.segs.flat())); items = items.filter(p => p.segs.flat().every(s => good.has(s)) && KEYS.test(p.k)); }
    if (isExam(d.title)) {
      if (!term || !part || exams.some(e => e.term === term && e.part === part)) continue;
      const it = items.filter(p => LEG[p.k] || /^(?:วันสอบ|สอบข้อเขียน)$/.test(p.k)).map(p => ({ leg: LEG[p.k] || '', date: p.start, time: p.time || '', old: (p.v.match(/\(เดิม ([^)]+)\)/) || [])[1] || '' }));
      // หนึ่งภาคมี 2 กลุ่มวิชา ได้วันเกินนั้นหรือเป็นกลุ่มของอีกภาค แปลว่าอ่านปนวันอื่นมา ให้เปิดประกาศดูเองดีกว่าบอกวันผิด
      const ok = it.length && new Set(it.map(x => x.date)).size <= 2 && it.every(x => !x.leg || /pro$/.test(x.leg) === (part === 2)) && new Set(it.filter(x => x.leg).map(x => x.leg)).size === it.filter(x => x.leg).length;
      const wait = /เลื่อน/.test(d.title) && !it.some(x => x.old) && /ออกไปก่อน|ไม่มีกำหนด|ประกาศ(?:กำหนด)?วันสอบใหม่|จะ(?:แจ้ง|ประกาศ)[^\n]{0,40}อีกครั้ง/.test(text);
      exams.push({ term, part, state: wait ? 'postponed' : ok ? 'set' : 'unread', items: wait || !ok ? [] : it.sort((a, b) => a.date.localeCompare(b.date)), src: src(d) });
      continue;
    }
    if (/งดการ?บรรยาย/.test(d.title)) {
      if (offSrc) continue; offSrc = src(d);
      const p = R.NX.prep(text); R.NX.dates(p).forEach(x => { if (d.scan && (x.bad || !x.ds.every(z => z.w))) return; const why = (p.slice(x.end).match(/^\s*\(([^)]{3,160})\)/) || [])[1] || ''; x.segs.forEach(s => { if (okDate(s[0])) off.push({ from: s[0], to: s[1] || s[0], why }); }); });
      continue;
    }
    // วันสอบที่อยู่ในประกาศเรื่องอื่นอาจเป็นวันก่อนเลื่อน จึงไม่เก็บ
    items.filter(p => !LEG[p.k] && !/^(?:วันสอบ|สอบข้อเขียน)$/.test(p.k)).forEach(p => {
      if (plan.some(q => q.term === term && q.part === part && q.k === p.k)) return; // ฉบับใหม่กว่ามาก่อนแล้ว
      plan.push({ k: p.k, v: p.v, segs: p.segs, start: p.start, end: p.end, kind: p.kind, time: p.time || '', term, part, scan: d.scan ? 1 : 0, src: src(d) });
    });
  }
  const tabs = tables.filter(t => /ตาราง(?:การ)?บรรยาย|ปฏิทิน/.test(t.title)).map(t => {
    const { term, part } = termPart(R, t.title), k = t.known || {}, ex = exams.find(e => e.term === term && e.part === part);
    return { title: t.title, link: t.link, img: t.img || '', term, part, eve: /ภาคค่ำ/.test(t.title) ? 1 : 0, cal: /ปฏิทิน/.test(t.title) ? 1 : 0, from: k.from || '', to: k.to || '', days: k.days || null,
      // หัวตารางยังพิมพ์วันสอบก่อนเลื่อน
      old: ex && k.examAt && ex.state !== 'unread' && !k.examAt.every(x => ex.items.some(i => i.date === x)) ? 1 : 0 };
  });
  return { v: 1, at: now.getTime(), exams, plan: plan.sort((a, b) => a.start.localeCompare(b.start)), off: off.sort((a, b) => a.from.localeCompare(b.from)), offSrc, tables: tabs, news: news.slice(0, 30), notices };
}

/* ---------- ดึงจากเว็บจริง ---------- */
// OMP_THREAD_LIMIT: tesseract หลายตัวพร้อมกันแย่งซีพียูกันจนช้าลงหลายเท่า
const exec = promisify(execFile), run = async (cmd, args) => (await exec(cmd, args, { maxBuffer: 64 * 1024 * 1024, timeout: 120000, encoding: 'buffer', env: { ...process.env, OMP_THREAD_LIMIT: '1' } })).stdout;
/** ทำพร้อมกันครั้งละไม่กี่รายการ ไม่รบกวนเว็บต้นทาง ผลเรียงตามลำดับเดิม */
const each = async (list, fn, n = 4) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; };
const got = new Map(), get = url => { if (!got.has(url)) got.set(url, fetchUrl(url)); return got.get(url); }; // ไฟล์เดียวกันใช้ทั้งอ่านวันที่และทำภาพ โหลดครั้งเดียว
const fetchUrl = async url => { if (!official(url)) throw new Error('ไม่ใช่เว็บเนติบัณฑิตยสภา: ' + url); return run('curl', ['-sSfL', '--proto', '=https', '--proto-redir', '=https', '--max-time', '40', '--retry', '2', '--max-filesize', String(MAX_BYTES), '-A', 'Mozilla/5.0 (compatible; NatiStudy/1.0)', '--', url]); };

/** ลิงก์ของประกาศ → ไฟล์ { buf, pdf } · หน้าเว็บใช้ไฟล์ที่แนบ ถ้าไม่มีได้ { text } ข้อความในหน้า */
async function attached(link) {
  let buf = await get(link), head = buf.subarray(0, 5).toString('latin1');
  if (!/^%PDF/.test(head) && /^\s*<(?:!|h)/i.test(head)) {
    const body = (buf.toString('utf8').match(/<div class="entry-content[^]*?(?=<div class="wp-block-group ttb-snav|<\/main>)/) || [''])[0], f = body.match(/href="([^"]+\.(?:pdf|jpe?g|png))"/i), url = f && official(ent(f[1]));
    if (!url) return { text: body.split(/<\/(?:p|li|h\d|div)>|<br[^>]*>/).map(plain).filter(Boolean).join('\n') };
    buf = await get(url); head = buf.subarray(0, 5).toString('latin1');
  }
  return { buf, pdf: /^%PDF/.test(head) };
}
/** ภาพหนังสือประกาศทุกหน้า ด้านยาวไม่เกิน SIDE พิกเซล ชื่อไฟล์ผูกกับเนื้อไฟล์ เปลี่ยนไฟล์แล้วได้ชื่อใหม่ ไม่ค้างภาพเก่าในแคช */
const SIDE = 1754;
async function pictures(link, out, tmp) {
  const { buf, pdf } = await attached(link); if (!buf) return { imgs: [], n: 0 };
  const name = 'nt-' + createHash('sha256').update(buf).digest('hex').slice(0, 12), dir = mkdtempSync(join(tmp, 'p-')), file = join(dir, pdf ? 'f.pdf' : 'f.img'); writeFileSync(file, buf);
  let src = [file], n = 1;
  if (pdf) {
    n = Number(((await run('pdfinfo', [file])).toString('utf8').match(/^Pages:\s*(\d+)/m) || [])[1]) || 1;
    src = await Promise.all(Array.from({ length: Math.min(n, MAX_PAGES) }, async (x, i) => { const p = join(dir, 'p' + (i + 1)); await run('pdftoppm', ['-scale-to', String(SIDE), '-png', '-f', String(i + 1), '-l', String(i + 1), '-singlefile', file, p]); return p + '.png'; }));
  }
  const imgs = await Promise.all(src.map(async (f, i) => {
    const img = `${name}-${i + 1}.webp`, enc = async more => { const e = (await exec('cwebp', ['-q', '60', '-metadata', 'none', ...more, f, '-o', join(out, img)], { timeout: 120000 })).stderr.match(/Dimension:\s*(\d+) x (\d+)/); if (!e) throw new Error('แปลงภาพไม่ได้'); return [Number(e[1]), Number(e[2])]; };
    let [w, h] = await enc([]); if (Math.max(w, h) > SIDE * 1.2) [w, h] = await enc(['-resize', ...(w > h ? [String(SIDE), '0'] : ['0', String(SIDE)])]);
    return [img, w, h];
  }));
  return { imgs, n };
}

async function main(out) {
  const R = reader(), known = JSON.parse(readFileSync(join(ROOT, 'data/nati-known.json'), 'utf8')), tmp = mkdtempSync(join(tmpdir(), 'nati-'));
  mkdirSync(out, { recursive: true });
  try {
    const warn = (what, e) => console.warn('ข้าม ' + what + ': ' + String(e.message || e).split('\n')[0]), page = async (u, what) => { try { return (await get(u)).toString('utf8'); } catch (e) { warn(what, e); return ''; } };
    const [eduBuf, annHtml, newsHtml] = await Promise.all([get(EDU), page(ANN, 'หน้ารวมประกาศ'), page(NEWS, 'หน้าข่าว')]), edu = eduBuf.toString('utf8'), l0 = posts(annHtml);
    const ann = l0.concat(posts(edu).filter(x => !l0.some(y => y.link === x.link))), news = posts(newsHtml).filter(x => /สอบ|บรรยาย|สมัคร|ทุน|ประกาศ|หลักสูตร|ปิดทำการ|หยุดทำการ/.test(x.title)), links = timetables(edu); if (!ann.length || !links.length) throw new Error('โครงหน้าเว็บเนติฯ เปลี่ยน อ่านรายการประกาศหรือตารางไม่ได้');
    let n = 0;
    /** ไฟล์ → { text, scan, known, img() } · ocr = ให้อ่านข้อความจากภาพด้วย */
    const open = async (link, ocr) => {
      const { buf, pdf, text: words } = await attached(link); if (!buf) return { text: words, scan: 0 };
      const k = known[createHash('sha256').update(buf).digest('hex')], base = join(tmp, 'f' + n++), file = base + (pdf ? '.pdf' : '.img'); writeFileSync(file, buf);
      const img = async dpi => { if (!pdf) return file; await run('pdftoppm', ['-r', String(dpi), '-gray', '-png', '-f', '1', '-l', '1', '-singlefile', file, base]); return base + '.png'; };
      if (k) return { text: k.text || '', scan: 0, known: k, img };
      const text = pdf ? (await run('pdftotext', ['-l', '4', file, '-'])).toString('utf8') : '';
      if ((text.match(/[ก-ฮ]/g) || []).length > 80) return { text, scan: 0, img };
      return { text: ocr ? (await run('tesseract', [await img(300), '-', '-l', 'tha+eng', '--psm', '6'])).toString('utf8') : '', scan: 1, img };
    };
    const want = links.filter(x => /งดการ?บรรยาย/.test(x.title)).concat(ann.slice(0, MAX_DOCS)).filter(l => !/ประกาศผล|ผลสอบ/.test(l.title) && new URL(l.link).hostname === 'thethaibar.or.th');
    const [docs, tables, notices] = await Promise.all([
      // อ่านไม่ได้ก็ยังนับว่ามีฉบับนี้ วันสอบจากฉบับเก่าจึงไม่ถูกใช้แทน
      each(want, async l => { try { const f = await open(l.link, 1); return { ...l, text: f.text, scan: f.scan, facts: f.known && f.known.facts }; } catch (e) { warn(l.title, e); return { ...l, text: '' }; } }),
      each(links.filter(x => /ตารางการ?บรรยาย|ปฏิทิน/.test(x.title)), async (l, i) => {
        try {
          const f = await open(l.link); let img = '';
          if (!f.known && /บรรยาย/.test(l.title) && f.img) { const p = await f.img(130); if (p.endsWith('.png')) { img = `nati-t${i}.png`; writeFileSync(join(out, img), readFileSync(p)); } }
          return { ...l, known: f.known, img };
        } catch (e) { warn(l.title, e); return l; }
      }, 2),
      // ทำภาพไม่ได้ก็ยังมีชื่อประกาศและลิงก์ไปฉบับจริง
      each(letters(ann, news), async l => { try { return { ...l, ...await pictures(l.link, out, tmp) }; } catch (e) { warn('ภาพของ ' + l.title, e); return { ...l, imgs: [], n: 0 }; } })]);
    const seen = new Set(), all = ann.concat(news).filter(x => !seen.has(x.link) && seen.add(x.link)).sort((a, b) => b.date.localeCompare(a.date));
    const data = build(R, { docs, tables, news: all, notices });
    writeFileSync(join(out, 'nati.json'), JSON.stringify(data));
    console.log(`ประกาศ ${docs.length} ฉบับ · วันสอบ ${data.exams.map(e => `ภาค ${e.part}/${e.term} ${e.state} ${e.items.map(i => i.date).join(', ')}`).join(' · ') || 'ไม่พบ'} · กำหนดการ ${data.plan.length} · งดบรรยาย ${data.off.length} วัน · ตาราง ${tables.length} · ข่าว ${data.news.length} · ประกาศพร้อมภาพ ${notices.filter(x => x.imgs.length).length}/${notices.length}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) { console.error('ใช้: node tools/nati_sync.mjs <โฟลเดอร์ปลายทาง>'); process.exit(1); }
  main(process.argv[2]).catch(e => { console.error('ดึงข้อมูลเว็บเนติฯ ไม่สำเร็จ: ' + (e.message || e)); process.exit(1); });
}
