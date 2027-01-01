// ตรวจก่อนขึ้นเว็บ: node tools/check.mjs (GitHub Actions รันให้ทุกครั้งก่อน deploy ถ้าไม่ผ่าน เว็บเดิมยังใช้ได้ต่อ)
// ไม่ต้องติดตั้งแพ็กเกจใด ๆ
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { build, letters, posts, reader, timetables } from './nati_sync.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const bad = [];
const test = (name, fn) => { try { const why = fn(); if (why) bad.push(`${name}: ${why}`); else console.log('ผ่าน  ' + name); } catch (e) { bad.push(`${name}: ${(e.stack || String(e)).split('\n').slice(0, 5).join('\n    ')}`); } };
const html = read('index.html'), gs = read('apps-script/Code.gs');
const pick = (src, re, what) => { const m = src.match(re); if (!m) throw new Error('หา ' + what + ' ไม่พบ'); return m[1]; };

// 1. เขียนผิดไวยากรณ์แม้จุดเดียว หน้าเว็บทั้งหน้าจะไม่ทำงาน
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
test('มีสคริปต์ใน index.html', () => scripts.some(m => m[1].length > 100000) ? '' : 'ไม่พบสคริปต์หลัก');
scripts.forEach((m, i) => test(`ไวยากรณ์ index.html สคริปต์ที่ ${i + 1}`, () => { new vm.Script(m[1], { filename: 'index.html', lineOffset: html.slice(0, m.index).split('\n').length - 1 }); }));
for (const f of ['sw.js', 'config.js', 'apps-script/Code.gs']) test('ไวยากรณ์ ' + f, () => { new vm.Script(read(f), { filename: f }); });
test('manifest.webmanifest', () => { JSON.parse(read('manifest.webmanifest')); });

// สไตล์ที่พิมพ์ตกหล่น เบราว์เซอร์ข้ามไปเงียบ ๆ ไม่ฟ้อง: ทุกบรรทัดในวงเล็บปีกกาต้องเป็น "ชื่อ:ค่า" และวงเล็บต้องครบคู่
test('ไวยากรณ์ CSS', () => {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""').replace(/url\([^)]*\)/g, 'url()');
  const open = css.split('{').length, close = css.split('}').length; if (open !== close) return `วงเล็บปีกกาไม่ครบคู่ (เปิด ${open - 1} ปิด ${close - 1})`;
  return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap(m => m[2].split(';').map(x => x.trim()).filter(x => x && !/^[-\w]+\s*:\s*\S/.test(x)).map(x => `${m[1].trim().slice(-50)} { ${x.slice(0, 60)} }`)).slice(0, 5).join(' · ');
});
test('คีย์ลัดกับแป้นไทย', () => {
  const keyOf = vm.runInNewContext(pick(html, /^(const KEY_SIGN = [\s\S]*?^function keyOf\(e\) \{[\s\S]*?^\})$/m, 'keyOf') + '\nkeyOf;');
  const want = [['ย', 'KeyP', 0, 'p'], ['P', 'KeyP', 1, 'p'], ['z', 'KeyW', 0, 'z'], ['/', 'Digit2', 0, '2'], ['-', 'Digit3', 0, '3'], ['ๅ', 'Digit1', 0, '1'], ['ฝ', 'Slash', 0, '/'], ['ฦ', 'Slash', 1, '?'], ['/', 'Slash', 0, '/'], ['บ', 'BracketLeft', 0, '['], ['Enter', 'Enter', 0, 'enter'], [' ', 'Space', 0, ' ']];
  return want.map(([key, code, s, w]) => { const g = keyOf({ key, code, shiftKey: !!s }); return g === w ? '' : `${key} (${code}) ได้ ${g} ต้องได้ ${w}`; }).filter(Boolean).join(' · ');
});

// 2. เลขเวอร์ชันต้องตรงกัน
test('STATIC_VERSION ตรงกับรายการแรกของ RELEASES', () => { const a = pick(html, /^const STATIC_VERSION = '([^']+)'/m, 'STATIC_VERSION'), b = pick(html, /^const RELEASES = \[\s*\['([^']+)'/m, 'RELEASES'); return a === b ? '' : `${a} กับ ${b}`; });
test('GS_WANT ตรงกับ APP_VERSION ของ Code.gs', () => { const a = pick(html, /^const GS_WANT = '([^']+)'/m, 'GS_WANT'), b = pick(gs, /^const APP_VERSION = '([^']+)'/m, 'APP_VERSION'); return a === b ? '' : `${a} กับ ${b}`; });

// 3. ความปลอดภัย
test('ทุกจุดที่เปิด PDF ปิด eval (CVE-2024-4367)', () => { const l = html.split('\n').filter(x => /pdfjsLib\.getDocument\(/.test(x)); return l.length && l.every(x => /isEvalSupported: false/.test(x)) ? '' : 'pdfjsLib.getDocument ต้องมี isEvalSupported: false'; });
test('ไม่มีรหัสลับในไฟล์', () => { const f = ['index.html', 'config.js', 'sw.js', 'apps-script/Code.gs', 'README.md'].filter(x => /sk-ant-[a-z0-9]{4,}-[\w-]{20,}/i.test(read(x))); return f.length ? 'พบ API key ใน ' + f.join(', ') : ''; });

// 4. แยกข้อสอบเก่า: โจทย์และธงต้องอยู่คนละช่อง
test('แยกโจทย์กับธงคำตอบ', () => {
  const src = [/^(const thaiDigits = .*)$/m, /^(const ExamText = \{[\s\S]*?^\};)$/m].map(re => pick(html, re, String(re))).join('\n');
  const ExamText = vm.runInNewContext(src + '\nExamText;');
  const page = (...t) => t.map((x, i) => ({ t: x, x0: 50, x1: 50 + Math.min(480, x.length * 6), y: 800 - i * 18, h: 12 }));
  const N = [1, 2, 3, 4, 5], name = 'กขคงจ', head = 'ข้อสอบ สมัยที่ 75 วิชากฎหมายอาญา';
  const q = i => [`ข้อ ${i}. นาย${name[i - 1]} ทำสัญญาเรื่องที่ ${i} กับนางสาวฟ้าแล้วไม่ชำระหนี้ เจ้าหนี้จึงฟ้อง`, `ให้วินิจฉัยว่า ฟ้องของ${name[i - 1]}ฟังขึ้นหรือไม่`], a = i => [`มาตรา ${i}${i}${i} วางหลักเรื่อง${name[i - 1]}ไว้ จึงต้องรับผิด`];
  const cases = {
    'ธงขึ้นหน้าใหม่': N.flatMap(i => [page(...(i === 1 ? [head] : []), ...q(i)), page('ธงคำตอบ', ...a(i))]),
    'หนึ่งข้อต่อหนึ่งหน้า': N.map(i => page(...(i === 1 ? [head] : []), ...q(i), 'ธงคำตอบ', ...a(i))),
    'หัวกระดาษเขียนว่าเฉลย': N.map(i => page('เฉลย', ...(i === 1 ? [head] : []), ...q(i), 'ธงคำตอบ', ...a(i)))
  };
  return Object.entries(cases).map(([k, pages]) => {
    const it = ExamText.parse(ExamText.paras(ExamText.strip(pages))).flatMap(p => p.items);
    return it.length === 5 && it.every((x, i) => x.no === i + 1 && /วินิจฉัย/.test(x.q) && !/วางหลัก/.test(x.q) && /วางหลัก/.test(x.a)) ? '' : `${k} ได้ ${it.map(x => `ข้อ ${x.no} โจทย์ ${x.q.length} ธง ${x.a.length}`).join(', ') || 'ไม่พบข้อ'}`;
  }).filter(Boolean).join(' · ');
});

// 5. ข้อมูลจากเว็บเนติฯ: วันสอบต้องมาจากประกาศฉบับล่าสุด ไม่ใช่วันก่อนเลื่อน
test('วันสอบจากประกาศของเนติฯ', () => {
  const R = reader(html), now = new Date('2026-12-30T05:00:00Z'), T = 'ความรู้ชั้นเนติบัณฑิต ภาค 2 สมัยที่ 79', out = [];
  const moved = { title: `ประกาศ เรื่อง กำหนดวันสอบข้อเขียน${T}`, link: 'https://thethaibar.or.th/b.pdf', date: '2026-11-27', text: // ช่องไฟแตกแบบเดียวกับ PDF จริง
    `เรื่อง กำหนดวันสอบข้อเขียน${T} ปีการศึกษา 2569\nจึงกำหนดวันสอบข้อเขียนใหม่ ดังนี้\n1. กลุ ่ ม วิ ช ากฎหมายวิธ ี พิ จารณาความแพ่ ง จากเดิ ม วั น อาทิ ต ย์ ท ี ่ 28 มี นาคม 2570\nเลื่อนสอบเป็นวันเสาร์ที่ 10 เมษายน 2570 เวลา 14.00 – 18.00 นาฬิกา\n2. กลุ่ม วิชากฎหมายวิธีพิจารณาความอาญา จากเดิ ม วั น อาทิ ต ย์ ท ี ่ 4 เมษายน 2570\nเลื่อนสอบเป็นวันอาทิตย์ท่ี 11 เมษายน 2570 เวลา 14.00 – 18.00 นาฬิกา\nประกาศ ณ วันที่ 27 พฤศจิกายน 2569` };
  const wait = { title: `ประกาศ เรื่อง เลื่อนการสอบข้อเขียน${T}`, link: 'https://thethaibar.or.th/a.pdf', date: '2026-11-26', text: `เรื่อง เลื่อนการสอบข้อเขียน${T}\nตามที่กำหนดจัดสอบ ในวันอาทิตย์ที่ 28 มีนาคม 2570 (กลุ่มวิชากฎหมายวิธีพิจารณาความแพ่ง) และวันอาทิตย์ที่ 4 เมษายน 2570 (กลุ่มวิชากฎหมายวิธีพิจารณาความอาญา) นั้น\nจึงขอเลื่อนวันสอบออกไปก่อน และจะประกาศวันสอบใหม่ให้ทราบอีกครั้ง` };
  const is = (name, docs, want) => { const e = build(R, { docs, now }).exams[0] || {}, got = [e.state, ...(e.items || []).map(x => [x.leg, x.date, x.time, x.old].join(' '))].join(' | '); if (got !== want) out.push(`${name}: ได้ ${got}`); };
  is('ฉบับใหม่ชนะ', [wait, moved], 'set | civpro 2027-04-10 14.00–18.00 28 มี.ค. 2570 | crimpro 2027-04-11 14.00–18.00 4 เม.ย. 2570');
  is('เลื่อนแต่ยังไม่มีวันใหม่', [wait], 'postponed');
  is('ฉบับล่าสุดอ่านไม่ได้', [{ ...moved, text: '' }, wait], 'unread');
  const scan = build(R, { now, docs: [{ title: 'งดการบรรยาย', link: 'https://thethaibar.or.th/c.pdf', scan: 1, text: 'เรื่อง งดการบรรยาย\n1. วันพุธที่ 10 ธันวาคม 2569 (อ่านเลขผิด)\n2. วันศุกร์ที่ 1 มกราคม 2570 (วันขึ้นปีใหม่)' }] });
  if (scan.off.map(x => x.from).join() !== '2027-01-01') out.push('ไฟล์สแกน: ต้องทิ้งวันที่ที่ไม่ตรงวันในสัปดาห์ ได้ ' + scan.off.map(x => x.from).join());
  return out.join(' · ');
});
test('อ่านโครงหน้าเว็บเนติฯ', () => {
  const p = posts('<li class="wp-block-post x"><time datetime="2026-11-27T09:00:00+07:00">x</time><h4 class="wp-block-post-title"><a href="https://thethaibar.or.th/a.pdf">ประกาศ &#8211; ก</a></h4></li><li class="wp-block-post y"><h4 class="wp-block-post-title"><a href="javascript:alert(1)">ข</a></h4></li>');
  const t = timetables('<li>ตารางการบรรยาย (ภาคค่ำ) <a class="p" href="https://thethaibar.or.th/e.pdf">ดาวน์โหลด</a></li><li>ตารางการบรรยาย <a href="https://example.com/x.pdf">ดู</a></li>');
  return p.length === 1 && p[0].title === 'ประกาศ – ก' && p[0].date === '2026-11-27' && t.length === 1 && t[0].title === 'ตารางการบรรยาย (ภาคค่ำ)' ? '' : JSON.stringify([p, t]);
});
test('เลือกประกาศที่จะลงในหน้าอัปเดตประกาศ', () => {
  const L = 'https://thethaibar.or.th/', a = [{ title: 'เปิดรับสมัครฟังคำบรรยาย', link: L + '1', date: '2026-10-22' }], n = [{ title: 'ประกาศ เรื่อง ทุน', link: L + '2', date: '2026-12-28' }, { title: 'เลขาธิการเปิดการอบรม', link: L + '3', date: '2026-12-29' }, a[0]], l = letters(a, n);
  return l.map(x => x.link.slice(-1)).join() === '2,1' && l.every(x => /^[0-9a-f]{10}$/.test(x.id)) && letters(a, [])[0].id === l[1].id ? '' : JSON.stringify(l);
});
test('data/nati.json', () => { const d = JSON.parse(read('data/nati.json')); JSON.parse(read('data/nati-known.json')); return d.v === 1 && d.exams.length && d.tables.length && d.news.every(x => /^https:\/\//.test(x.link)) ? '' : 'ข้อมูลไม่ครบ'; });

if (bad.length) { console.error('\nไม่ผ่าน ' + bad.length + ' ข้อ\n- ' + bad.join('\n- ')); process.exit(1); }
console.log('\nผ่านทั้งหมด');
