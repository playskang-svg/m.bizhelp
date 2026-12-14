// 모노지피티(monogpt.kr) GPT Image 2.6 으로 이미지 만들기. Aside REPL 전용(브라우저 로그인 사용).
//   eval(await fs.readFile('C:/Window_DEV/github/m.bizhelp/scripts/mono-gen.repl.js', 'utf8'));
//   const url = await MONO.gen('prompt...', '16:9');                 // 1장 생성 → S3 png 주소
//   await MONO.webp(url, 'C:/.../img/hero.webp', 1600);               // webp 로 줄여 저장
//   await MONO.runFolder('C:/Window_DEV/github/m.bizhelp/public/templates/care-silver'); // img-prompts.json 전부(이미지)
// 규칙: 계정당 동시 생성 1건. 한 장씩 순서대로. 같은 요청을 반복 클릭하지 않는다(크레딧).
// 비용 실측(2026-12-08): GPT Image 2.6 · Medium · 1024x1536 1장 = 98 크레딧, 약 60초.
globalThis.MONO = {
  page: null,
  async tab() {
    if (this.page && !(typeof this.page.isClosed === 'function' && this.page.isClosed())) return this.page;
    this.page = await openTab('https://monogpt.kr/apps/image');
    keepTab(this.page);
    return this.page;
  },
  size(ratio = '16:9') {
    const [w, h] = String(ratio).split(':').map(Number);
    if (!w || !h || Math.abs(w / h - 1) < 0.12) return '1024x1024';
    return w > h ? '1536x1024' : '1024x1536';
  },
  async gen(prompt, ratio = '16:9', quality = 'Medium') {
    const p = await this.tab();
    if (!/\/apps\/image/.test(p.url())) await p.goto('https://monogpt.kr/apps/image');
    await p.getByRole('tab', { name: '이미지 만들기' }).click().catch(() => {});
    // 다른 생성이 돌고 있으면 끝날 때까지 기다린다
    for (let i = 0; i < 40 && await p.getByRole('button', { name: /그리는 중/ }).count(); i++) await sleep(5000);
    await p.locator('[aria-label="이미지 생성 모델"]').selectOption('gpt-image-2.6');
    await p.getByRole('textbox', { name: '프롬프트' }).fill(prompt.slice(0, 1500));
    await p.getByRole('group', { name: /크기/ }).getByRole('button', { name: this.size(ratio), exact: true }).click();
    await p.getByRole('group', { name: /품질/ }).getByRole('button', { name: quality, exact: true }).click();
    await p.getByRole('group', { name: '생성할 이미지 장 수' }).getByRole('button', { name: '1', exact: true }).click();
    const head = prompt.slice(0, 60);
    await p.getByRole('button', { name: '이미지 생성', exact: true }).click();
    for (let i = 0; i < 48; i++) { // 최대 4분
      await sleep(5000);
      const r = await p.evaluate((head) => {
        const a = [...document.querySelectorAll('[role="tabpanel"] article')].find((x) => (x.querySelector('header,[role=banner]')?.innerText || x.innerText).startsWith(head));
        if (!a) return null;
        if (a.querySelector('[role=status]')) return 'wait';
        const im = a.querySelector('img');
        return im ? im.src : 'fail:' + a.innerText.slice(0, 200);
      }, head);
      if (r && r !== 'wait') { if (r.startsWith('fail:')) throw new Error('모노지피티 생성 실패 ' + r); return r; }
      const err = await p.evaluate(() => [...document.querySelectorAll('[role=alert],.toast,[data-sonner-toast]')].map((x) => x.innerText).join(' ').slice(0, 200));
      if (/크레딧|부족|처리 중|실패/.test(err)) throw new Error('모노지피티: ' + err);
    }
    throw new Error('모노지피티 생성 시간 초과');
  },
  // png 주소 → webp 파일(가로 최대 maxW). 변환은 아무 https 페이지의 canvas 로
  async webp(url, out, maxW = 1600, q = 0.82) {
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    const p = await this.tab();
    const b64 = await p.evaluate(async ({ b, maxW, q }) => {
      const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin]));
      const s = Math.min(1, maxW / bmp.width);
      const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const bl = await c.convertToBlob({ type: 'image/webp', quality: q });
      const ab = new Uint8Array(await bl.arrayBuffer());
      let s2 = ''; for (let i = 0; i < ab.length; i += 0x8000) s2 += String.fromCharCode(...ab.subarray(i, i + 0x8000));
      return btoa(s2);
    }, { b: buf.toString('base64'), maxW, q });
    await fs.mkdir(path.dirname(out), { recursive: true });
    await fs.writeFile(out, Buffer.from(b64, 'base64'));
    return out;
  },
  // 폴더의 img-prompts.json 이미지 항목을 전부 만들고, 폴더 안 html 의 src 를 바꾼다. 이미 한 항목(out)은 건너뜀
  async runFolder(dir, { webBase, onlyIds, maxW = 1600 } = {}) {
    const jp = path.join(dir, 'img-prompts.json');
    const list = JSON.parse(await fs.readFile(jp, 'utf8'));
    const items = Array.isArray(list) ? list : list.items || list.slots || [];
    const slug = path.basename(dir);
    const base = webBase || (dir.replace(/\\/g, '/').includes('/public/h/') ? `/h/${slug}/img/` : `/templates/${slug}/img/`);
    const done = [];
    for (const it of items) {
      if (it.type === 'video' || it.out || !it.prompt || it.src === 'inline-svg') continue;
      if (onlyIds && !onlyIds.includes(it.id)) continue;
      const url = await this.gen(it.prompt, it.ratio);
      await this.webp(url, path.join(dir, 'img', `${it.id}.webp`), maxW);
      it.out = `${base}${it.id}.webp`; it.mono = url;
      await fs.writeFile(jp, JSON.stringify(list, null, 2));
      done.push(it.id);
      console.log('생성', slug, it.id);
    }
    await this.applyFolder(dir);
    return done;
  },
  // img-prompts.json 의 out 값으로 html 의 원래 src(스톡 주소)를 바꾼다
  async applyFolder(dir) {
    const jp = path.join(dir, 'img-prompts.json');
    const list = JSON.parse(await fs.readFile(jp, 'utf8'));
    const items = (Array.isArray(list) ? list : list.items || list.slots || []).filter((x) => x.out && x.src && x.src.startsWith('http'));
    const walk = async (d) => (await Promise.all((await fs.readdir(d, { withFileTypes: true })).map((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))).flat();
    let n = 0;
    for (const f of (await walk(dir)).filter((f) => /\.(html|css|js)$/.test(f))) {
      let h = await fs.readFile(f, 'utf8'); const o = h;
      for (const it of items) { h = h.split(it.src).join(it.out).split(it.src.replace(/&/g, '&amp;')).join(it.out); if (it.alt) { /* alt 는 템플릿마다 구조가 달라 그대로 둔다 */ } }
      if (h !== o) { await fs.writeFile(f, h); n++; }
    }
    return n;
  },
};
console.log('MONO 준비됨: MONO.gen / MONO.webp / MONO.runFolder / MONO.applyFolder');
