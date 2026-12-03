// 完全照抄 2026-09-28 那份验证过的成功口径，只换 cid=3075，验证 canalizo 管道与题面
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

const SID = process.env.OJ_SID;
const CID = '3075';
const BASE = 'http://39.106.228.241';
const CK = `PHPSESSID=${SID}; lastlang=1`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const NAVH = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  Upgrade_insecure_requests: '1',
  'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'same-origin',
};

function request(method, url, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({
      host: u.host, path: u.pathname + u.search, method,
      headers: Object.assign({ Cookie: CK, Connection: 'keep-alive' }, headers),
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
const req = (m, url, headers, body) => request(m, url, headers, body);

function makeToken(cookieStr, ts = Date.now()) {
  const key = Buffer.from('ace_oj0123456789:;<=>?@ABCDEFGHI', 'utf8');
  const iv = Buffer.from('ace_oj0123456789', 'utf8');
  const c = crypto.createCipheriv('aes-256-cbc', key, iv);
  return Buffer.concat([c.update(cookieStr + ts, 'utf8'), c.final()]).toString('base64');
}

(async () => {
  const pid = process.argv[2] || '3';
  const file = process.argv[3] || `sol_D.cpp`;
  // 1. 解锁作业（凭据走环境变量，不入库：OJ_USER / OJ_CONTEST_PASSWORD）
  const cp = await req('POST', `${BASE}/contest.php?cid=${CID}`, NAVH, `user_id=${process.env.OJ_USER || 'YOUR_USER_ID'}&password=${process.env.OJ_CONTEST_PASSWORD || 'YOUR_PASSWORD'}`);
  console.log(`unlock contour HTTP ${cp.status}`);
  // 2. 浏览器口径暖机
  const r0 = await req('GET', `${BASE}/contest.php?cid=${CID}`, NAVH);
  const SPAGE = `${BASE}/submitpage.php?cid=${CID}&pid=${pid}`;
  const r1 = await req('GET', SPAGE, Object.assign({ Referer: `${BASE}/contest.php?cid=${CID}` }, NAVH));
  console.log(`contest HTTP ${r0.status} ${r0.body.length}B / submitpage HTTP ${r1.status} ${r1.body.length}B`);
  console.log('submitpage 是否要求登录:', /璇风櫥褰|请登录/.test(r1.body) ? '是（会话失效）' : '否');
  const preM = r1.body.match(/<pre[^>]*id="source"[^>]*>([\s\S]*?)<\/pre>/i);
  if (preM) {
    const t = preM[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    console.log(`--- pre source 模板（${t.length} 字）---\n${t}\n---`);
  } else {
    console.log('(submitpage 未给出 pre source 模板)');
  }

  // 3. 提交
  const src = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const body = `cid=${CID}&pid=${pid}&language=1&vcode=9999&source=${encodeURIComponent(src)}`
    + `&input_text=${encodeURIComponent('x')}&out=${encodeURIComponent('y')}`
    + `&csrf=xxxx&ace_key=${encodeURIComponent(makeToken(CK))}`;
  const r2 = await req('POST', `${BASE}/submit.php`, Object.assign({
    Referer: SPAGE, 'Content-Type': 'application/x-www-form-urlencoded',
    'Content-Length': Buffer.byteLength(body), Origin: BASE,
  }, NAVH), body);
  console.log(`\nPOST submit.php → HTTP ${r2.status}  loc=${r2.headers.location || '(无)'}  len=${r2.body.length}`);
  console.log('前 200 字:', r2.body.replace(/\s+/g, ' ').slice(0, 200));

  // 4. 轮询
  await new Promise((r) => setTimeout(r, 3000));
  for (let i = 0; i < 20; i++) {
    const st = await req('GET', `${BASE}/status.php?user_id=${process.env.OJ_USER || 'YOUR_USER_ID'}&cid=${CID}`, Object.assign({ Referer: `${BASE}/` }, NAVH));
    const rows = [...st.body.matchAll(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?<\/tr>/g)].map((m) => m[0]);
    const last = rows.reverse()[0] || '';
    const resM = last.match(/result='(\d+)'/);
    const idM = last.match(/<td>(\d+)<\/td>/);
    console.log(`  [${i}] 提交号=${idM ? idM[1] : '?'} result=${resM ? resM[1] : '?'}`);
    if (resM && ['4', '5', '6', '7', '8', '9', '10', '11'].includes(resM[1])) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
})();
