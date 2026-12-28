/* สร้างหน้าความรู้สาธารณะที่ Google เก็บได้ (ไม่ต้องเข้าสู่ระบบ) พร้อม sitemap
 *   node tools/build_pages.mjs <โฟลเดอร์ปลายทาง> <ที่อยู่เว็บลงท้ายด้วย />
 * เนื้อหามาจากตารางใน index.html (TIMES, COMPARE, ผังข้อสอบ, รายวิชา) แก้ที่นั่นที่เดียว หน้าเหล่านี้เปลี่ยนตามตอน deploy
 * ไม่มีข้อมูลหรือไฟล์ของผู้ใช้อยู่ในหน้าเหล่านี้ */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const [out, SITE] = process.argv.slice(2);
if (!out || !/^https?:\/\/.+\/$/.test(SITE || '')) { console.error('ใช้: node tools/build_pages.mjs <ปลายทาง> https://…/'); process.exit(1); }
const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');

/** ดึงค่าคงที่จาก index.html */
const pick = name => {
  const m = src.match(new RegExp(`^const ${name} = ([\\[{][\\s\\S]*?\\n[\\]}]);`, 'm'));
  if (!m) throw new Error('ไม่พบ ' + name + ' ใน index.html');
  return vm.runInNewContext('(' + m[1] + ')');
};
const LEGS = pick('LEGS'), TIMES = pick('TIMES'), COMPARE = pick('COMPARE'), PLAN0 = pick('DEFAULT_BLUEPRINT');
const SUBJ = pick('DEFAULT_SUBJECTS').map(([id, leg, name, , kw, sec]) => ({ id, leg, name, kw, sec })).concat(pick('EXTRA_SUBJECTS').map(s => ({ id: s.id, leg: s.leg, name: s.name, kw: s.keywords, sec: s.sections })));
// ผังอาญาตามเอกสาร "วิธีการจัดสอบ" (ชุดเดียวกับปุ่มปรับผังในแอป: applyCrimMap)
const PLAN = { ...PLAN0, criminal: [...Array(6).fill(['กฎหมายอาญา (ภาคทั่วไปและภาคความผิด)']), ['กฎหมายภาษีอากร'], ['กฎหมายแรงงาน'], ['กฎหมายรัฐธรรมนูญ'], ['กฎหมายปกครอง']] };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** คำที่เบราว์เซอร์มักตัดผิดบรรทัด */
const nb = s => esc(s).replace(/อายุความ|ยอมความ|เนติบัณฑิต|บันดาลโทสะ/g, '<span class="nb">$&</span>');
const leg = id => LEGS.find(l => l.id === id);
const SLUG = {
  'โมฆะ / โมฆียะ': 'void-voidable', 'ขายฝาก / จำนอง / จำนำ': 'redemption-mortgage-pledge', 'จ้างแรงงาน / จ้างทำของ': 'employment-hire-of-work',
  'เช่าทรัพย์ / เช่าซื้อ': 'lease-hire-purchase', 'ลักทรัพย์ / ยักยอก / ฉ้อโกง': 'theft-embezzlement-fraud', 'ป้องกัน / จำเป็น / บันดาลโทสะ': 'defence-necessity-provocation',
  'ตัวการ / ผู้ใช้ / ผู้สนับสนุน': 'principal-instigator-supporter', 'ฟ้องซ้อน / ฟ้องซ้ำ / ดำเนินกระบวนพิจารณาซ้ำ': 'double-repeated-action',
  'ขาดนัดยื่นคำให้การ / ขาดนัดพิจารณา': 'default-answer-appearance', 'มาตรฐานการพิสูจน์ แพ่ง / อาญา': 'standard-of-proof'
};
/** ระยะเวลาที่เกี่ยวกับเรื่องนั้น: [มาตราที่ตรงกับช่องสุดท้ายของ TIMES] */
const RELATED = {
  'void-voidable': ['ป.พ.พ. 181', 'ป.พ.พ. 419'], 'redemption-mortgage-pledge': ['ป.พ.พ. 494', 'ป.พ.พ. 728'], 'employment-hire-of-work': ['ป.พ.พ. 601', 'พ.ร.บ.คุ้มครองแรงงาน 118'],
  'lease-hire-purchase': ['ป.พ.พ. 563', 'ป.พ.พ. 193/33'], 'theft-embezzlement-fraud': ['ป.อ. 96', 'ป.อ. 95'], 'principal-instigator-supporter': ['ป.อ. 86, 84', 'ป.อ. 80, 81'],
  'default-answer-appearance': ['ป.วิ.พ. 177', 'ป.วิ.พ. 198', 'ป.วิ.พ. 199 จัตวา'], 'standard-of-proof': ['ป.วิ.พ. 88']
};

const CSS = `:root{color-scheme:light;--bg:#edf1fb;--card:#fff;--soft:#f2f5fd;--line:#dde5f5;--text:#0b1940;--muted:#475680;--pri:#1443c4;--gold:#855600;--goldbg:#fff3d6;--civil:#1b56f0;--criminal:#cf1f49;--civpro:#007a5b;--crimpro:#7431dd}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#050b24;--card:#0d1738;--soft:#13204a;--line:#1c2a58;--text:#e9eeff;--muted:#a9b6da;--pri:#8fb2ff;--gold:#ffd071;--goldbg:#2b2412;--civil:#8bb0ff;--criminal:#ff94aa;--civpro:#58d8b0;--crimpro:#c3a2ff}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--text);font:400 16px/1.75 'IBM Plex Sans Thai Looped','IBM Plex Sans Thai',Sarabun,system-ui,sans-serif}
h1,h2,h3,.brand b,.btn{font-family:Anuphan,'IBM Plex Sans Thai Looped',system-ui,sans-serif}
a{color:var(--pri)}.in{max-width:920px;margin:0 auto;padding:0 20px}
header{background:linear-gradient(180deg,#10277f,#081347);color:#fff}
.in.bar{display:flex;align-items:center;gap:12px;padding-top:14px;padding-bottom:14px}.brand{display:flex;align-items:center;gap:11px;color:#fff;text-decoration:none;margin-right:auto}.brand img{border-radius:11px}.brand b{font-size:18px;line-height:1.3}
.in.top{padding-top:22px;padding-bottom:38px}.nb{white-space:nowrap}h1{margin:0 0 10px;font-size:clamp(27px,5vw,40px);line-height:1.35;text-wrap:balance}.lead{margin:0;max-width:44em;color:#d5def8;font-size:17px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 20px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);font-weight:600;font-size:16px;text-decoration:none;cursor:pointer}.btn.go{background:#ffd071;border-color:#ffd071;color:#081347}
main.in{padding-top:28px;padding-bottom:40px}h2{margin:36px 0 12px;font-size:24px;line-height:1.4}h3{margin:0 0 6px;font-size:18px;line-height:1.45}main.in>h2:first-child{margin-top:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px}.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}.card p{margin:0;color:var(--muted)}
a.card{display:block;text-decoration:none;color:inherit}a.card:hover{border-color:var(--pri)}a.card h3{color:var(--pri)}
.note{margin:0 0 22px;padding:12px 16px;border-radius:12px;background:var(--goldbg);color:var(--text);font-size:15px}
.scroll{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:16px}table{width:100%;border-collapse:collapse}th,td{padding:13px 16px;text-align:left;vertical-align:top;border-top:1px solid var(--line)}thead th{border-top:0;background:var(--soft);font-weight:600;font-size:15px}tbody th{font-weight:600}
.cmp th:first-child{white-space:nowrap;color:var(--muted)}.cmp td{min-width:170px}.tm td:last-child{white-space:nowrap;color:var(--muted);font-size:15px}.tm td:nth-child(2){font-weight:500}
nav.jump{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}nav.jump a{padding:7px 15px;border-radius:99px;background:var(--card);border:1px solid var(--line);text-decoration:none;font-weight:500}
.find{display:block;width:100%;height:48px;margin:0 0 18px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);font:inherit}
ol.q{margin:0;padding:0;list-style:none}ol.q li{display:flex;gap:12px;padding:8px 0;border-top:1px solid var(--line)}ol.q li:first-child{border-top:0}ol.q b{flex:0 0 58px;white-space:nowrap}
.cta{margin-top:40px;padding:24px;border-radius:18px;background:#0a1f66;color:#fff}.cta h2{margin:0 0 6px}.cta p{margin:0 0 16px;color:#d5def8}.row{display:flex;flex-wrap:wrap;gap:10px}
dl{margin:0}dt{font-weight:600;margin-top:18px}dd{margin:4px 0 0;color:var(--muted)}
footer{border-top:1px solid var(--line);padding:22px 0 34px;color:var(--muted);font-size:14px}footer nav{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:10px}.crumb{font-size:14px;color:#b9c6ee}.crumb a{color:inherit}
[hidden]{display:none!important}
@media(max-width:600px){.tm thead{display:none}.tm tr{display:block;padding:13px 16px;border-top:1px solid var(--line)}.tm tbody tr:first-child{border-top:0}.tm td{display:block;padding:0;border:0}.tm td:first-child{color:var(--muted);font-size:15px}.cmp thead{display:none}.cmp tr{display:block;border-top:1px solid var(--line);padding:14px 16px}.cmp tbody tr:first-child{border-top:0}.cmp th,.cmp td{display:block;padding:0;border:0}.cmp th:first-child{white-space:normal;color:var(--text);font-size:17px}.cmp td{margin-top:8px}.cmp td::before{content:attr(data-l);display:block;color:var(--muted);font-size:14px}.in.top{padding-bottom:28px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;

const NAV = [['about/', 'เว็บนี้ทำอะไรได้'], ['times/', 'ระยะเวลาและอายุความ'], ['compare/', 'เรื่องที่มักสับสน'], ['exam/', 'ผังข้อสอบ 4 ขา']];
const LAW = `<p class="note">รวบรวมไว้ช่วยทบทวน กฎหมายแก้ไขได้เสมอ ก่อนสอบหรือนำไปใช้ให้เทียบกับตัวบทฉบับปัจจุบันอีกครั้ง</p>`;
const pages = [];

/** p = ที่อยู่ลงท้ายด้วย / · t = ชื่อในผลค้นหา · d = คำอธิบายในผลค้นหา */
function page({ p, t, h1, d, lead, body, up, js = '' }) {
  const url = SITE + p, root = '../'.repeat(p.split('/').length - 1), crumbs = [['', 'สรุปเนติบัณฑิต'], ...(up ? [up] : []), [p, h1]];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': url, url, name: t, description: d, inLanguage: 'th', isPartOf: { '@type': 'WebSite', url: SITE, name: 'สรุปเนติบัณฑิต' } },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[1], item: SITE + c[0] })) }] };
  const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t)}</title><meta name="description" content="${esc(d)}"><link rel="canonical" href="${url}">
<meta name="theme-color" content="#10277f"><meta property="og:type" content="article"><meta property="og:locale" content="th_TH"><meta property="og:site_name" content="สรุปเนติบัณฑิต"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}share/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icons/tab-48.png?v=3" sizes="48x48" type="image/png"><link rel="apple-touch-icon" href="${root}icons/apple-touch-icon.png?v=3">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@600;700&family=IBM+Plex+Sans+Thai+Looped:wght@400;500;600&display=swap" rel="stylesheet">
<style>${CSS}</style><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head>
<body><header><div class="in bar"><a class="brand" href="${root}"><img src="${root}icons/logo.webp?v=3" alt="" width="42" height="42"><b>สรุปเนติบัณฑิต</b></a><a class="btn go" href="${root}">เปิดแอป</a></div>
<div class="in top">${up ? `<div class="crumb"><a href="${root}${up[0]}">${esc(up[1])}</a></div>` : ''}<h1>${nb(h1)}</h1><p class="lead">${nb(lead)}</p></div></header>
<main class="in">${body(root)}
<section class="cta"><h2>อ่านต่อในแอป ใช้ฟรี</h2><p>เก็บไฟล์คำบรรยาย ทำสรุป ทบทวนการ์ด ฝึกเขียนตอบ และวางแผนอ่านครบ 4 ขา ในที่เดียว</p><div class="row"><a class="btn go" href="${root}">เริ่มใช้งาน</a><a class="btn" id="share" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}" target="_blank" rel="noopener">ส่งหน้านี้ให้เพื่อน</a></div></section></main>
<footer><div class="in"><nav aria-label="หน้าอื่น">${NAV.map(n => `<a href="${root}${n[0]}">${n[1]}</a>`).join('')}</nav>จัดทำโดยผู้เตรียมสอบ ไม่ใช่เว็บไซต์ทางการ และไม่เกี่ยวข้องกับเนติบัณฑิตยสภาหรือสำนักอบรมศึกษากฎหมายฯ</div></footer>
<script>(function(){var s=document.getElementById('share');if(navigator.share)s.addEventListener('click',function(e){e.preventDefault();navigator.share({title:document.title,url:${JSON.stringify(url)}}).catch(function(){});});})();${js}</script></body></html>
`;
  mkdirSync(join(out, p), { recursive: true }); writeFileSync(join(out, p, 'index.html'), html); pages.push(url);
}
const timeTable = rows => `<div class="scroll"><table class="tm"><thead><tr><th>เรื่อง</th><th>ระยะเวลา / ตัวเลข</th><th>มาตรา</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>`;
const cmpTitle = c => c[1].startsWith('มาตรฐาน') ? 'มาตรฐานการพิสูจน์คดีแพ่งกับคดีอาญา' : c[1].split(' / ').join(c[1].split(' / ').length > 2 ? ' ' : ' กับ ');

/* ---------- ระยะเวลา ---------- */
page({
  p: 'times/', h1: 'ระยะเวลาและอายุความที่ต้องจำ', t: `อายุความและระยะเวลาที่ต้องจำ สอบเนติ ${TIMES.length} รายการ | สรุปเนติบัณฑิต`,
  d: `ตารางอายุความและระยะเวลาที่ต้องจำสำหรับสอบเนติบัณฑิต ${TIMES.length} รายการ แยกแพ่ง อาญา วิ.แพ่ง วิ.อาญา พร้อมเลขมาตรา ค้นหาได้ในหน้าเดียว`,
  lead: `${TIMES.length} รายการ แยกตามขา พร้อมเลขมาตรา`,
  body: () => LAW + `<input class="find" id="q" type="search" placeholder="ค้นหา เช่น ขายฝาก, ละเมิด, 448" aria-label="ค้นหาในตาราง"><nav class="jump" aria-label="ไปที่ขา">${LEGS.map(l => `<a href="#${l.id}">${l.short}</a>`).join('')}</nav><p id="none" hidden>ไม่พบรายการที่ตรงกับคำค้น</p>`
    + LEGS.map(l => `<section id="${l.id}"><h2 style="color:var(--${l.id})">${l.name}</h2>${timeTable(TIMES.filter(x => x[0] === l.id))}</section>`).join(''),
  js: `(function(){var q=document.getElementById('q');q.addEventListener('input',function(){var v=q.value.trim().toLowerCase(),any=false;document.querySelectorAll('main section[id]').forEach(function(s){var n=0;s.querySelectorAll('tbody tr').forEach(function(r){var ok=r.textContent.toLowerCase().indexOf(v)>-1;r.hidden=!ok;if(ok)n++;});s.hidden=!n;if(n)any=true;});document.getElementById('none').hidden=any;});})();`
});

/* ---------- เรื่องที่มักสับสน ---------- */
const cmpUp = ['compare/', 'เรื่องที่มักสับสน'];
const cmpList = (root, l) => `<div class="grid">${l.map(c => `<a class="card" href="${root}compare/${SLUG[c[1]]}/"><h3>${esc(cmpTitle(c))}</h3><p>เทียบ ${esc(c[3].map(r => r[0]).join(' · '))}</p></a>`).join('')}</div>`;
page({
  p: 'compare/', h1: 'เรื่องที่มักสับสนในกฎหมาย', t: 'เทียบเรื่องที่มักสับสน โมฆะ โมฆียะ ลักทรัพย์ ยักยอก ฉ้อโกง | สรุปเนติบัณฑิต',
  d: `ตารางเปรียบเทียบหลักกฎหมายที่มักสับสน ${COMPARE.length} เรื่อง เช่น โมฆะกับโมฆียะ ขายฝากกับจำนอง ลักทรัพย์กับยักยอก ฟ้องซ้อนกับฟ้องซ้ำ พร้อมเลขมาตรา`,
  lead: `ตารางเปรียบเทียบ ${COMPARE.length} เรื่อง พร้อมเลขมาตรา`,
  body: root => LEGS.map(l => { const c = COMPARE.filter(x => x[0] === l.id); return c.length ? `<h2 style="color:var(--${l.id})">${l.name}</h2>${cmpList(root, c)}` : ''; }).join('')
});
COMPARE.forEach(c => {
  const slug = SLUG[c[1]]; if (!slug) throw new Error('เพิ่มที่อยู่ใน SLUG ให้เรื่อง ' + c[1]);
  const name = cmpTitle(c), rel = TIMES.filter(x => (RELATED[slug] || []).includes(x[3])), same = COMPARE.filter(x => x !== c && x[0] === c[0]);
  if (rel.length !== (RELATED[slug] || []).length) throw new Error('RELATED ของ ' + slug + ' ไม่ตรงกับ TIMES');
  page({
    p: `compare/${slug}/`, up: cmpUp, h1: `${name} ต่างกันอย่างไร`, t: `${name} ต่างกันอย่างไร ตารางเปรียบเทียบ | สรุปเนติบัณฑิต`,
    d: `เทียบ${name} ในเรื่อง${c[3].map(r => r[0]).join(' ')} พร้อมเลขมาตรา สำหรับทบทวน${leg(c[0]).name}ก่อนสอบเนติบัณฑิต`,
    lead: `เทียบเรื่อง${c[3].map(r => r[0]).join(' · ')}`,
    body: root => LAW + `<div class="scroll" tabindex="0" role="region" aria-label="ตารางเปรียบเทียบ"><table class="cmp"><thead><tr>${c[2].map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${c[3].map(r => `<tr>${r.map((x, i) => i ? `<td data-l="${esc(c[2][i])}">${esc(x)}</td>` : `<th scope="row">${esc(x)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`
      + (rel.length ? `<h2>ระยะเวลาที่เกี่ยวข้อง</h2>${timeTable(rel)}<p><a href="${root}times/#${rel[0][0]}">ดูระยะเวลาและอายุความทั้งหมด</a></p>` : '')
      + (same.length ? `<h2>เรื่องอื่นใน${leg(c[0]).name}</h2>${cmpList(root, same)}` : `<p><a href="${root}compare/">ดูเรื่องที่มักสับสนทั้งหมด</a></p>`)
  });
});

/* ---------- ผังข้อสอบ ---------- */
const grouped = l => { const g = []; PLAN[l].forEach(([t], i) => { const x = g[g.length - 1]; if (x && x.t === t) x.to = i + 1; else g.push({ t, from: i + 1, to: i + 1 }); }); return g; };
page({
  p: 'exam/', h1: 'ผังข้อสอบเนติบัณฑิต 4 ขา', t: 'ข้อสอบเนติบัณฑิต 4 ขา แต่ละข้อออกวิชาอะไร | สรุปเนติบัณฑิต',
  d: 'ผังข้อสอบความรู้ชั้นเนติบัณฑิต ขาแพ่ง อาญา วิ.แพ่ง วิ.อาญา ขาละ 10 ข้อ ข้อไหนออกวิชาอะไร แต่ละวิชาครอบคลุมเรื่องและมาตราใด และปีการศึกษาตรงกับสมัยที่เท่าไร',
  lead: 'ขาละ 10 ข้อ ข้อไหนออกวิชาอะไร และแต่ละวิชามีเรื่องอะไรที่ต้องอ่าน',
  body: () => `<p class="note">ผังนี้จัดตามแนวที่ผ่านมา สำนักอบรมฯ อาจปรับในแต่ละสมัย ให้ยึดประกาศของสำนักอบรมศึกษากฎหมายแห่งเนติบัณฑิตยสภาเป็นหลัก</p><nav class="jump" aria-label="ไปที่ขา">${LEGS.map(l => `<a href="#${l.id}">${l.short}</a>`).join('')}<a href="#term">สมัยที่เท่าไร</a></nav>`
    + LEGS.map(l => `<section id="${l.id}"><h2 style="color:var(--${l.id})">ขา${l.short} <small>(ภาค ${/pro$/.test(l.id) ? 2 : 1})</small></h2><div class="card"><ol class="q">${grouped(l.id).map(g => `<li><b>ข้อ ${g.from === g.to ? g.from : g.from + '–' + g.to}</b><span>${esc(g.t)}</span></li>`).join('')}</ol></div>
      <h3 style="margin-top:20px">เรื่องที่อยู่ในแต่ละวิชา</h3><div class="grid">${SUBJ.filter(s => s.leg === l.id).map(s => `<div class="card"><h3>${esc(s.name)}</h3><p>${esc(s.kw.split(',').join(' · '))}${s.sec ? `<br>มาตรา ${esc(s.sec.replace(/-/g, '–').replace(/,/g, ', '))}` : ''}</p></div>`).join('')}</div></section>`).join('')
    + `<section id="term"><h2>ปีการศึกษาไหนคือสมัยที่เท่าไร</h2><p>นำปีการศึกษา (พ.ศ.) ลบด้วย 2490 เช่น ปีการศึกษา 2569 คือสมัยที่ 79</p><div class="scroll"><table><thead><tr><th>ปีการศึกษา</th><th>สมัยที่</th></tr></thead><tbody>${[2566, 2567, 2568, 2569, 2570, 2571].map(y => `<tr><td>${y}</td><td>${y - 2490}</td></tr>`).join('')}</tbody></table></div></section>`
});

/* ---------- แนะนำแอป ---------- */
page({
  p: 'about/', h1: 'เว็บแอปเตรียมสอบเนติบัณฑิต ใช้ฟรี', t: 'เว็บแอปเตรียมสอบเนติบัณฑิต สรุปคำบรรยายครบ 4 ขา ฟรี | สรุปเนติบัณฑิต',
  d: 'เก็บไฟล์คำบรรยายเนติ ทำสรุป จดบนไฟล์ ทบทวนการ์ด ฝึกเขียนตอบจับเวลา และวางแผนอ่าน ครบแพ่ง อาญา วิ.แพ่ง วิ.อาญา ใช้ได้ทั้ง iPhone iPad Android และคอมพิวเตอร์',
  lead: 'รวมไฟล์คำบรรยาย สรุป การ์ดทบทวน และการฝึกเขียนตอบครบ 4 ขาไว้ที่เดียว ใช้ได้ทั้งมือถือ แท็บเล็ต และคอมพิวเตอร์',
  body: root => `<h2>ใช้ทำอะไรได้</h2><div class="grid">${[
    ['เก็บคำบรรยายเป็นระบบ', 'อัปโหลด PDF, Word หรือ .txt แล้วแอปจัดวิชาและครั้งที่ให้ บอกว่ายังขาดครั้งไหน'],
    ['สรุปเนื้อหารายวิชา', 'รวมทุกไฟล์ของวิชาเป็นสรุปฉบับเดียว พร้อมอ้างอิงหน้าในไฟล์ต้นฉบับ'],
    ['อ่านและจดบนไฟล์', 'เขียนด้วย Apple Pencil หรือปากกาในหน้าเว็บ ไฮไลต์ และส่งออกไป GoodNotes'],
    ['ทบทวนการ์ด', 'ทวนซ้ำแบบเว้นระยะ แอปเลือกใบที่ถึงกำหนดให้ในแต่ละวัน'],
    ['ฝึกเขียนตอบ', 'จับเวลาแบบสอบจริง เทียบธง และดูคะแนนแยกตามเกณฑ์'],
    ['แผนเตรียมสอบ', 'บอกว่าวันนี้ควรอ่านวิชาไหนก่อน จากวันสอบและเรื่องที่ยังอ่อน']
  ].map(x => `<div class="card"><h3>${x[0]}</h3><p>${x[1]}</p></div>`).join('')}</div>
  <h2>เริ่มใช้งาน</h2><div class="card"><ol class="q"><li><b>1</b><span><a href="${root}">เปิดแอป</a> แล้วกด “สร้างบัญชีใหม่” ใช้แค่ไอดีกับรหัสผ่าน</span></li><li><b>2</b><span>เลือกภาคและปีการศึกษา แล้วอัปโหลดไฟล์คำบรรยายที่มี</span></li><li><b>3</b><span>กดติดตั้งแอป เพื่อเปิดจากหน้าจอโฮมได้เหมือนแอปทั่วไป</span></li></ol></div>
  <h2>อ่านได้เลย ไม่ต้องสมัคร</h2><div class="grid">${[['times/', 'ระยะเวลาและอายุความ', `${TIMES.length} รายการ พร้อมเลขมาตรา`], ['compare/', 'เรื่องที่มักสับสน', `ตารางเปรียบเทียบ ${COMPARE.length} เรื่อง`], ['exam/', 'ผังข้อสอบ 4 ขา', 'ข้อไหนออกวิชาอะไร']].map(x => `<a class="card" href="${root}${x[0]}"><h3>${x[1]}</h3><p>${x[2]}</p></a>`).join('')}</div>
  <h2>คำถามที่พบบ่อย</h2><dl>${[
    ['ต้องเสียเงินไหม', 'สมัครและใช้งานฟรี การสรุปแบบสกัดอัตโนมัติใช้ได้ทุกบัญชี ส่วนฟังก์ชันที่ใช้ AI ขึ้นอยู่กับว่าผู้ดูแลเปิดให้บัญชีนั้นหรือไม่'],
    ['ใช้บน iPhone หรือ iPad ได้ไหม', 'ได้ เปิดใน Safari แล้วเพิ่มลงหน้าจอโฮม ไม่ต้องโหลดจาก App Store'],
    ['ใครเห็นไฟล์ที่อัปโหลด', 'ผู้ใช้คนอื่นไม่เห็น แต่ไฟล์เก็บใน Google Drive ของผู้ดูแลเว็บ ผู้ดูแลจึงเปิดดูได้ ไม่ควรอัปโหลดเอกสารส่วนตัวหรือความลับ'],
    ['มีไฟล์คำบรรยายให้ดาวน์โหลดไหม', 'ไม่มี แอปเป็นที่เก็บและสรุปไฟล์ที่คุณมีอยู่แล้ว'],
    ['เป็นเว็บของเนติบัณฑิตยสภาหรือเปล่า', 'ไม่ใช่ จัดทำโดยผู้เตรียมสอบ ข่าวและกำหนดการให้ยึดประกาศของเนติบัณฑิตยสภา']
  ].map(x => `<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>`
});

pages.unshift(SITE);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(u => `<url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log('pages ->', pages.length);
