/**
 * Page tests: opens the built portal in a hidden window and clicks through it.
 * Run with `npm run test:pages`, or add `-- sidebar` for only the tests with that word. Uses its own ports and throwaway data, never yours.
 */
const { app, BrowserWindow } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// The browser keeps its folder open until it has quit, so each run clears up after earlier ones
for (const name of fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('soul-pages-'))) {
  const old = path.join(os.tmpdir(), name);
  if (Date.now() - fs.statSync(old).mtimeMs > 600000) fs.rmSync(old, { recursive: true, force: true });
}
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'soul-pages-'));
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PAGES = [
  'overview', 'portal', 'projects', 'packages', 'docs', 'scripts', 'system', 'code-updates', 'changelog', 'profile',
  'docs/project-architecture', 'packages/logger', 'github', 'github/feed', 'github/explorer', 'github/find', 'github/watchlist', 'github/people', 'media', 'media/chats', 'media/downloads', 'media/folders', 'apis', 'apis/open-meteo',
  'assistant',
  ...['overview', 'tasks', 'notes', 'schedule', 'focus', 'habits', 'goals', 'health', 'budget', 'finance', 'calculators',
    'worldtime', 'vault', 'checklists'].map((tab) => `everyday/${tab}`),
];

app.setPath('userData', path.join(TEMP, 'browser'));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});

const children = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const freePort = () => new Promise((done) => {
  const server = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => done(port));
  });
});

async function until(check, what, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(50);
  }
}

function start(command, args, env) {
  const child = spawn(command, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  child.log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => { child.log = (child.log + d).slice(-4000); });
  child.on('error', (error) => { child.log += error.message; });
  children.push(child);
  return child;
}

async function finish(code) {
  for (const { pid, exitCode } of children) {
    if (!pid || exitCode !== null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
    else process.kill(pid);
  }
  await sleep(300);
  try { fs.rmSync(TEMP, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the browser may still hold a file */ }
  app.exit(code);
}

async function main() {
  const [clientPort, serverPort] = [await freePort(), await freePort()];
  const env = { ...process.env, SOUL_CLIENT_PORT: String(clientPort), SOUL_SERVER_PORT: String(serverPort), SOUL_DATA_DIR: path.join(TEMP, 'data') };
  const dist = path.join(TEMP, 'dist');
  const base = `http://127.0.0.1:${clientPort}`;

  const backend = start('python', ['server/main.py', '--port', String(serverPort)], env);
  const build = start('node', [VITE, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], env);
  const built = await new Promise((done) => build.on('close', done));
  assert.equal(built, 0, `Build failed:\n${build.log}`);
  const preview = start('node', [VITE, 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(clientPort), '--strictPort'], env);
  await until(() => fetch(`${base}/api/workspace`).then((r) => r.ok, () => false), 'the portal', 90000)
    .catch((error) => { throw new Error(`${error.message}\n${backend.log}\n${preview.log}`); });

  const win = new BrowserWindow({
    show: false, width: 1440, height: 900, frame: false, useContentSize: true,
    webPreferences: { offscreen: true, backgroundThrottling: false, partition: 'page-tests' },
  });
  const page = win.webContents;
  let errors = [];
  page.on('console-message', (event) => {
    if (event.level === 'error') errors.push(event.message);
  });
  page.setWindowOpenHandler(() => ({ action: 'deny' }));

  const run = (fn, ...args) => page.executeJavaScript(`(${fn})(...${JSON.stringify(args)})`, true);
  const see = (text) => until(() => run((t) => document.body.innerText.includes(t), text), `the text "${text}"`);
  const open = async (route) => {
    await run((r) => { location.hash = r; }, route);
    await sleep(50);
    await until(() => run(() => {
      const main = document.querySelector('main');
      return main?.innerText.trim().length > 40 && !/Loading\.\.\./.test(main.innerText);
    }), `the page ${route}`, 90000); // the first hardware scan on the System page is slow
  };
  const resize = async (width, height) => {
    win.setContentSize(width, height);
    await until(() => run((w) => innerWidth === w, width), `a ${width} px window`)
      .catch(async (error) => { throw new Error(`${error.message}, it is ${await run(() => innerWidth)} px`); });
  };
  /**
   * A real mouse click, so a button hidden under something else fails the test.
   * The page can still shift before the click arrives; one that lands elsewhere is stopped and tried again.
   */
  const click = (selector, text = '') => until(async () => {
    const at = await run((s, t) => {
      const el = [...document.querySelectorAll(s)].find((e) => (e.innerText || '').includes(t) && e.getClientRects().length);
      if (!el) return null;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      window.clickResult = new Promise((done) => {
        const types = ['mousedown', 'mouseup', 'click'];
        const check = (event) => {
          const hit = el.contains(event.target);
          if (!hit) { event.preventDefault(); event.stopImmediatePropagation(); }
          if (event.type === 'click') finish(hit);
        };
        const finish = (hit) => {
          types.forEach((type) => window.removeEventListener(type, check, true));
          done(hit);
        };
        types.forEach((type) => window.addEventListener(type, check, true));
        setTimeout(finish, 1000, false);
      });
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }, selector, text);
    if (!at) return false;
    for (const type of ['mouseDown', 'mouseUp']) page.sendInputEvent({ type, ...at, button: 'left', clickCount: 1 });
    return run(() => window.clickResult);
  }, `a click on ${selector} ${text}`);
  const savedTasks = () => fetch(`${base}/api/workspace-tools/state/tasks`).then((r) => r.json()).then((r) => r.data || []);

  const tests = {
    async 'every page opens without errors, sideways scrolling or tiny buttons, on desktop and phone'() {
      const problems = [];
      for (const [width, height] of [[1440, 900], [375, 812]]) {
        await resize(width, height);
        for (const route of PAGES) {
          errors = [];
          await open(route);
          await sleep(250);
          const found = await run(() => {
            const main = document.querySelector('main');
            const buttons = [...main.querySelectorAll('button:not([role="switch"])')].map((b) => [b, { width: b.offsetWidth, height: b.offsetHeight }]);
            const unnamed = [...main.querySelectorAll('input,select,textarea')].filter((e) => e.getClientRects().length && e.type !== 'hidden'
              && !(e.labels?.length || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || e.placeholder));
            return {
              missing: /Page not found/.test(main.innerText),
              sideways: document.documentElement.scrollWidth > innerWidth + 1,
              tiny: buttons.filter(([, r]) => r.width && (r.height < 24 || r.width < 24))
                .map(([b, r]) => `${(b.getAttribute('aria-label') || b.title || b.innerText).slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`),
              unnamed: unnamed.length,
            };
          });
          const list = [
            found.missing && 'page not found', found.sideways && 'scrolls sideways',
            found.unnamed && `${found.unnamed} fields without a name`,
            found.tiny.length && `${found.tiny.length} tiny buttons: ${[...new Set(found.tiny)].slice(0, 4).join(', ')}`,
            ...errors.slice(0, 2),
          ].filter(Boolean);
          if (list.length) problems.push(`${width}px ${route}: ${list.join(' | ')}`);
        }
      }
      await resize(1440, 900);
      assert.deepEqual(problems, []);
    },

    async 'the sidebar opens pages'() {
      await open('overview');
      for (const [label, route] of [['Scripts', 'scripts'], ['Packages', 'packages']]) {
        await click('button[aria-label^="Open sidebar navigation"]');
        await click('nav[aria-label="Workspace"] button', label);
        await until(() => run((r) => location.hash === `#${r}`, route), `${label} to open`);
      }
    },

    async 'search finds a page with the keyboard'() {
      await open('overview');
      page.sendInputEvent({ type: 'keyDown', keyCode: 'K', modifiers: ['control'] });
      page.sendInputEvent({ type: 'keyUp', keyCode: 'K', modifiers: ['control'] });
      await until(() => run(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Search the workspace or')), 'the search box');
      await page.insertText('scripts');
      await until(() => run(() => /script/i.test(document.querySelector('#palette-results')?.innerText)), 'a result');
      page.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
      page.sendInputEvent({ type: 'char', keyCode: '\r' });
      page.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      await until(() => run(() => /scripts/.test(location.hash)), 'the Scripts page');
    },

    async 'ticking a repeating task adds the next one and saves it'() {
      const today = new Date();
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const task = {
        id: 'page-test', title: 'Page test task', done: false, status: 'todo', priority: 'high', category: 'Work', dueDate: iso(today),
        repeat: 'daily', notes: '', subtasks: [], tags: [], createdAt: today.toISOString(),
      };
      await open('overview');
      const put = await run((data) => fetch('/api/workspace-tools/state/tasks', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }),
      }).then((r) => r.status), [task]);
      assert.equal(put, 200);
      await run(() => localStorage.clear());
      page.reload();
      await sleep(300);
      await open('everyday/tasks');
      await click('button[aria-label="Complete Page test task"]');
      const tasks = await until(async () => {
        const saved = await savedTasks();
        return saved.length === 2 && saved;
      }, 'the next task to be saved');
      const next = tasks.find((t) => !t.done);
      assert.equal(next.dueDate, iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)));
      await see('Saved');
    },

    async 'a slow answer with the old list does not undo a tick'() {
      await open('overview');
      const task = { id: 'race', title: 'Race task', done: false, status: 'todo', priority: 'high', category: 'Work', dueDate: '', repeat: 'none', notes: '', subtasks: [], tags: [], createdAt: new Date().toISOString() };
      await run((data) => fetch('/api/workspace-tools/state/tasks', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }),
      }), [task]);
      await open('everyday/tasks');
      await until(() => run(() => document.querySelector('button[aria-label="Complete Race task"]')?.ariaLabel), 'the task');
      await open('overview');
      // Answers are read now but handed over only when released
      await run(() => {
        const real = window.fetch;
        window.held = 0;
        const released = new Promise((done) => { window.release = done; });
        window.fetch = async (url, options) => {
          const response = await real(url, options);
          if (String(url).endsWith('/state/tasks') && options?.method !== 'PUT') {
            window.held += 1;
            await released;
          }
          return response;
        };
        window.restoreFetch = () => { window.fetch = real; };
      });
      await open('everyday/tasks');
      await until(() => run(() => window.held > 0), 'the old list to be on its way');
      await click('button[aria-label="Complete Race task"]');
      await until(() => run(() => JSON.parse(localStorage.getItem('soul-human-tasks-v1'))[0].done), 'the tick');
      await run(() => { window.release(); window.restoreFetch(); });
      await sleep(1000);
      assert.equal(await run(() => JSON.parse(localStorage.getItem('soul-human-tasks-v1'))[0].done), true, 'the page lost the tick');
      assert.equal((await savedTasks())[0].done, true, 'the backend lost the tick');
    },

    async 'an unknown guide says so, and Scripts can show every command'() {
      await open('docs/does-not-exist');
      await see('Page not found');
      await open('scripts');
      await click('main button', 'Show all');
      await until(() => run(() => !/Show all \d+ commands/.test(document.querySelector('main').innerText)), 'all commands');
      assert.equal(await run(() => /npm run npm run/.test(document.querySelector('main').innerText)), false);
    },

    async 'a long guide is folded on a phone and a section opens when tapped'() {
      await resize(375, 812);
      await open('overview');
      await open('docs/project-architecture');
      const screens = await until(() => run(() => document.querySelectorAll('main details').length
        && document.querySelector('main').scrollHeight / innerHeight), 'folded sections');
      assert.ok(screens < 6, `the guide is ${screens.toFixed(1)} screens long`);
      await click('main details summary');
      await until(() => run(() => document.querySelector('main details').open), 'the section to open');
      await resize(1440, 900);
    },

    async 'the drive page and tabbed settings work cleanly with no console errors'() {
      await run(() => {
        const realFetch = window.fetch.bind(window);
        const now = '2026-12-20T10:00:00Z';
        const status = {
          phase: 'ready',
          message: null,
          api_key_saved: true,
          account: { name: 'Demo User', username: '@demo', phone_masked: '+91 •••• 1234' },
          drive: { title: 'Personal Vault' },
          encryption: { has_vault: false, unlocked: false, encrypt_new: false },
          settings: { part_size_mb: 500 },
          stats: { files: 2, folders: 1, bytes: 3072 },
          sync: { state: 'saved', last_saved_at: now, message: null },
          import: { state: 'idle', done: 0, total: null, skipped: 0, message: null },
        };
        const items = [
          { id: 'f1', parent_id: 'root', name: 'Docs', kind: 'folder', size: 0, mime: null, created_at: now, modified_at: now, encrypted: false, part_count: 0, preview: null },
          { id: 'a1', parent_id: 'root', name: 'photo.png', kind: 'file', size: 1024, mime: 'image/png', created_at: now, modified_at: now, encrypted: true, part_count: 1, preview: 'image' },
          { id: 'a2', parent_id: 'root', name: 'notes.txt', kind: 'file', size: 2048, mime: 'text/plain', created_at: now, modified_at: now, encrypted: false, part_count: 1, preview: 'text' },
        ];
        const json = (body) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        window.__restoreDriveFetch = () => { window.fetch = realFetch; };
        window.fetch = (input, init) => {
          const url = typeof input === 'string' ? input : input.url;
          if (url.includes('/api/drive/status')) return json(status);
          if (url.includes('/api/drive/nodes')) {
            return json({
              folder: { id: 'root', parent_id: null, name: 'My files', kind: 'folder', size: 0, mime: null, created_at: now, modified_at: now, encrypted: false, part_count: 0, preview: null },
              breadcrumbs: [{ id: 'root', name: 'My files' }],
              items,
            });
          }
          if (url.includes('/api/drive/chats')) return json({ items: [{ id: 'c1', title: 'Saved Messages', kind: 'saved' }] });
          if (url.includes('/api/drive/mount/status')) {
            return json({
              mounted: false,
              letter: null,
              preferred_letter: 'T',
              mode: null,
              port: null,
              cache_mode: 'off',
              label: 'Personal Vault',
              winfsp_installed: true,
              rclone_installed: false,
              rclone_path: null,
              free_letters: ['T', 'U', 'V'],
              message: null,
            });
          }
          if (url.includes('/api/drive/settings') && init?.method === 'PUT') {
            status.settings.part_size_mb = JSON.parse(init.body).part_size_mb;
            return json(status);
          }
          return realFetch(input, init);
        };
      });
      await open('drive');
      await see('Personal Vault');
      await see('photo.png');
      await see('notes.txt');
      // Filter pills work
      await click('button', 'Images');
      await see('photo.png');
      assert.equal(await run(() => document.body.innerText.includes('notes.txt')), false, 'text file should be filtered out');
      await click('button', 'All');
      await see('notes.txt');
      // Item details dialog opens and closes
      await click('button[aria-label="Details for notes.txt"]');
      await see('Item details');
      await see('text/plain');
      await click('[role="dialog"] button[aria-label="Close"]');
      // Grid toggle works
      await click('button[aria-label="Show as grid"]');
      await click('button[aria-label="Show as list"]');
      // Settings modal tabs work
      await click('button', 'Settings');
      await see('Drive overview');
      await click('[role="dialog"] nav button', 'Windows Drive');
      await see('Windows File Explorer drive');
      await see('Installed');
      await click('[role="dialog"] nav button', 'Backup & Sync');
      await see('Index backup & sync');
      await click('[role="dialog"] nav button', 'Security');
      await see('Turn on encryption');
      await click('[role="dialog"] nav button', 'Import');
      await see('Import from a Telegram chat');
      await click('[role="dialog"] nav button', 'Storage');
      await see('Large file splitting');
      await click('[role="dialog"] button', '250 MB');
      await click('[role="dialog"] button', 'Save part size');
      await see('Part size saved.');
      await click('[role="dialog"] nav button', 'Account');
      await see('Demo User');
      await click('[role="dialog"] button[aria-label="Close"]');
      await run(() => window.__restoreDriveFetch?.());
      assert.equal(errors.length, 0, `Console errors: ${errors.join('; ')}`);
    },

    async 'the assistant page stays fixed in viewport, Soul space selects models, and settings tabs work'() {
      await resize(1440, 900);
      await open('assistant');
      await see('AI Assistant');
      await see('History');

      // Fixed viewport: no outer vertical scroll on main at 1440x900
      const scrollCheck = await run(() => {
        const main = document.querySelector('main');
        return { scrollHeight: main.scrollHeight, clientHeight: main.clientHeight };
      });
      assert.ok(
        scrollCheck.scrollHeight <= scrollCheck.clientHeight + 2,
        `main scrolled vertically on #assistant (${scrollCheck.scrollHeight} > ${scrollCheck.clientHeight})`,
      );

      // Switch to Soul's space and verify provider/model controls render
      await click('main [role="tab"]', "Soul's space");
      await see("Soul's own space");
      await until(() => run(() => Boolean(document.querySelector('select[aria-label="Soul local brain model"]'))), 'Soul brain model select');
      await until(() => run(() => Boolean(document.querySelector('select[aria-label="Soul job AI provider"]'))), 'Soul job provider select');

      // Switch Soul memory tab to Curious
      await click('[role="tablist"][aria-label="Soul memory"] button', 'Curious');
      await see('It reads about these topics on Wikipedia');

      // Open Settings and check key tabs including restored Your data tab
      await click('main header button', 'Settings');
      await see('Assistant settings');
      for (const label of ['Status', 'AI provider', 'Soul', 'Voice', 'Your data']) {
        await click('dialog nav[aria-label="Settings pages"] button', label);
        await sleep(60);
      }
      await see('Export or clear saved history');
      await click('dialog header button', 'Close');

      assert.equal(errors.length, 0, `Console errors: ${errors.join('; ')}`);
    },
  };

  await win.loadURL(`${base}/#overview`);
  let failed = 0;
  const only = process.argv.slice(2).filter((arg) => !arg.startsWith('-')).join(' ');
  const chosen = Object.entries(tests).filter(([name]) => name.includes(only));
  const rounds = Number(process.env.PAGE_TEST_ROUNDS || 1);
  for (const [name, test] of Array.from({ length: rounds }, () => chosen).flat()) {
    errors = [];
    const began = Date.now();
    try {
      await test();
      console.log(`✔ ${name} (${((Date.now() - began) / 1000).toFixed(1)}s)`);
    } catch (error) {
      failed += 1;
      const state = await run(() => `${location.hash}, ${innerWidth} px: ${document.querySelector('main')?.innerText.replace(/\s+/g, ' ').slice(0, 200)}`).catch(String);
      console.log(`✖ ${name}\n${error.message}\n  at ${state}\n  ${errors.slice(0, 3).join('\n  ')}`);
    }
  }
  console.log(`${chosen.length * rounds - failed} passed, ${failed} failed`);
  return failed ? 1 : 0;
}

const limit = setTimeout(() => {
  console.log('✖ The page tests took longer than 5 minutes');
  void finish(1);
}, 300000);
app.whenReady().then(main).then(finish, (error) => {
  console.log(`✖ ${error.stack}`);
  return finish(1);
}).finally(() => clearTimeout(limit));
