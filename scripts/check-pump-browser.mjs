import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
await readFile(join(dist, 'index.html'));
const tempRoot = await realpath(tmpdir());
const profile = await mkdtemp(join(tempRoot, 'engineering-hub-chrome-'));
const chrome = process.env.ENGINEERING_HUB_CHROME ?? ({
  win32: join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] ?? 'chromium');
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (path !== '/' && !/^\/assets\/[\w.-]+$/.test(path)) { res.writeHead(404).end(); return; }
  const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html';
  try {
    const asset = await readFile(join(dist, path === '/' ? 'index.html' : path.slice(1)));
    res.writeHead(200, { 'Content-Type': type }).end(asset);
  }
  catch { res.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const root = 'http://127.0.0.1:' + server.address().port + '/#';
const route = '/pumpentechnik/pump-engineering/anlagenberechnung';
const editorRoute = '/pumpentechnik/pump-engineering/anlagenauslegung/editor';
const browser = spawn(chrome, [
  '--headless', '--no-first-run', '--disable-gpu', '--disable-background-networking',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
const browserStart = once(browser, 'spawn');
let socket;
let nextId = 0;
const pending = new Map();
const errors = [];
async function poll(read) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const value = await read().catch(() => undefined);
    if (value) return value;
    await pause(100);
  }
  throw new Error('Timed out waiting for the local preview');
}
function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((done, fail) => {
    const timeout = setTimeout(() => { pending.delete(id); fail(new Error(method + ' timed out')); }, 8000);
    pending.set(id, (message) => {
      clearTimeout(timeout);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function run(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
const commit = () => run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');

try {
  await browserStart;
  const debuggingPort = (await poll(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8'))).split('\n')[0];
  const pages = await poll(async () => (await fetch('http://127.0.0.1:' + debuggingPort + '/json/list')).json());
  socket = new WebSocket(pages.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.addEventListener('open', done, { once: true }); socket.addEventListener('error', fail, { once: true }); });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(({ value }) => value).join(' '));
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: root + '/pumpentechnik' });
  await poll(() => run("document.querySelector('main h1')?.textContent === 'Fluidmechanik'"));
  assert.equal(await run("Boolean(document.querySelector('main a[href=\"#/pumpentechnik/pump-engineering/anlagenauslegung\"]'))"), true);
  assert.equal(await run("document.querySelector('main').textContent.includes('Karten zum Verschieben gedrückt halten')"), false);
  await run("document.querySelector('main a[href=\"#" + route + "\"]').click()");
  await poll(() => run("Boolean(document.querySelector('#pump-betriebspunkt'))"));
  await run(`(() => {
    const scope = (selector) => selector ? document.querySelector(selector) : document;
    const control = (name, at) => {
      const labels = [...scope(at).querySelectorAll('label')].filter((label) => label.textContent.trim().startsWith(name));
      const match = labels.find((label) => label.control);
      if (!match) throw new Error('Missing control ' + name + ' at ' + at);
      return match.control;
    };
    const button = (name, at) => {
      const match = [...scope(at).querySelectorAll('button')].find((item) => item.textContent.trim() === name || item.getAttribute('aria-label') === name);
      if (!match) throw new Error('Missing button ' + name + ' at ' + at);
      return match;
    };
    const edit = (name, value, at) => {
      const element = control(name, at);
      const select = element instanceof HTMLSelectElement;
      element.focus();
      Object.getOwnPropertyDescriptor(select ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(element, value);
      element.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }));
      element.blur();
    };
    window.qa = { scope, control, button, edit };
  })()`);
  const execute = (name, ...args) => run('qa.' + name + '(' + args.map((value) => JSON.stringify(value)).join(',') + ')?.value');
  const edit = async (...args) => { await execute('edit', ...args); await commit(); };
  const click = async (name, at) => { await run('qa.button(' + JSON.stringify(name) + ',' + JSON.stringify(at ?? '') + ').click()'); await commit(); };
  const open = async (selector) => { await run('document.querySelector(' + JSON.stringify(selector) + ').open = true'); await commit(); };
  const state = (selector) => run('document.querySelector(' + JSON.stringify(selector + ' .calculation-status') + ').dataset.state');
  const options = (selector) => open(selector + ' .calculation-inputs details.pump-disclosure');
  const fieldVisible = (name, selector) => run('!qa.control(' + JSON.stringify(name) + ',' + JSON.stringify(selector) + ').closest("details:not([open])")');
  const height = () => run("parseFloat(document.querySelector('.pump-target-result dd').textContent)");
  const installation = () => run("document.querySelector('.pump-context-sketch').getAttribute('aria-label')");
  const chooseInstallation = (name) => click(name, '.pump-installation-tabs');
  const schematicMode = () => run("document.querySelector('.installation-svg').dataset.installationMode");
  const schematicRoutes = () => run("[...document.querySelectorAll('.installation-svg [data-pipe-route]')].map(path => path.getAttribute('d'))");

  const loop = 'Geschlossener Kreislauf';
  const openTanks = 'Förderung in offenen Behältern';
  const closedTanks = 'Förderung in geschlossenen Behältern';
  assert.equal(await installation(), loop);
  assert.equal(await schematicMode(), 'closed-loop');
  const loopHead = await height();
  await run("document.querySelector('[role=tab][aria-selected=true]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))");
  await commit();
  assert.equal(await installation(), openTanks);
  assert.equal(await schematicMode(), 'open-tanks');
  assert.equal(await run("document.activeElement.getAttribute('aria-selected')"), 'true');
  const levelRoutes = await schematicRoutes();
  await edit('Geodätische Höhe zₐ', '4', 'main');
  assert.notDeepEqual(await schematicRoutes(), levelRoutes);
  assert.ok((await schematicRoutes()).every((path) => /^[MHV0-9. e+\-]+$/.test(path)));
  assert.equal(await height(), loopHead + 4);
  assert.equal(await run("document.querySelector('[role=tabpanel]').textContent.includes('Statischer Druck pₐ')"), false);
  await chooseInstallation(closedTanks);
  assert.equal(await installation(), closedTanks);
  assert.equal(await schematicMode(), 'closed-tanks');
  await edit('Statischer Druck pₑ', '0', 'main');
  await edit('Statischer Druck pₐ', '0.5', 'main');
  assert.ok(Math.abs(await height() - (loopHead + 4 + 50_000 / (998.2 * 9.81))) < 0.015);
  await chooseInstallation(loop);
  assert.equal(await height(), loopHead);
  console.log('Drei Anlagenarten, Tastaturbedienung und Umschalten der Rechenmodelle geprüft.');

  assert.equal(await run("document.querySelector('.pump-goal-sketch').getAttribute('aria-label')"), 'Erforderliche Förderhöhe Hₐ');
  await edit('Gesuchte Grösse', 'loss', 'main');
  assert.equal(await run("document.querySelector('.pump-goal-sketch').getAttribute('aria-label')"), 'Druckverlust Δpᵥ');
  await edit('Gesuchte Grösse', 'head', 'main');
  assert.equal(await run("document.querySelector('#pump-betriebspunkt').open"), false);
  assert.equal(await run("document.querySelectorAll('[data-visual=performance] svg circle[data-series=soll]').length"), 1);
  const performance = '[data-visual=performance]';
  const lossCurve = `${performance} svg path[data-series=dynamicHead]`;
  const lossSwitch = `${performance} label[data-series=dynamicHead] input`;
  const toggleCurveOptions = () => run(`document.querySelector('${lossSwitch}').closest('details').querySelector('summary').click()`);
  assert.equal(await run(`Boolean(document.querySelector('${lossCurve}'))`), false);
  await toggleCurveOptions();
  await run(`document.querySelector('${lossSwitch}').click()`);
  await commit();
  assert.equal(await run(`Boolean(document.querySelector('${lossCurve}'))`), true);
  await run(`document.querySelector('${lossSwitch}').click()`);
  await toggleCurveOptions();
  assert.equal(await run("document.querySelectorAll('.calculation-trace [data-cancelled=true]').length > 0"), true);
  await open('#pump-betriebspunkt');
  assert.equal(await run("document.querySelectorAll('#pump-betriebspunkt tbody tr').length"), 3);
  await click('+ Kennlinienpunkt hinzufügen', '#pump-betriebspunkt');
  assert.equal(await run("document.querySelectorAll('#pump-betriebspunkt tbody tr').length"), 4);
  await click('Kennlinienpunkt 4 entfernen', '#pump-betriebspunkt');
  await run(`(() => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', 'Q\\tH\\tη\\tNPSH\\tP\\n0\\t6\\t45\\t2\\t\\n60\\t5,5\\t80\\t3\\t\\n120\\t2\\t55\\t6\\t');
    document.querySelector('#pump-betriebspunkt input').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
  })()`);
  await commit();
  assert.equal(await state('#pump-betriebspunkt'), 'valid');
  for (const series of ['soll', 'ist', 'bep']) {
    assert.equal(await run("document.querySelectorAll('[data-visual=performance] svg circle[data-series=" + series + "]').length"), 1);
  }
  await run("document.querySelector('[data-visual=performance] label[data-series=pump] input').click()");
  await commit();
  assert.equal(await run("document.querySelectorAll('[data-visual=performance] svg path[data-series=pump]').length"), 0);
  await run("document.querySelector('[data-visual=performance] label[data-series=pump] input').click()");
  await commit();
  assert.equal(await run("document.querySelectorAll('[data-visual=performance] svg path[data-series=pump]').length"), 1);
  assert.equal(await run("Boolean(document.querySelector('[data-visual=efficiency] svg'))"), true);
  assert.equal(await run("Boolean(document.querySelector('[data-visual=shaft] svg'))"), false);
  const curveLine = () => run("document.querySelector('[data-visual=performance] path[data-series=head]').getAttribute('d')");
  const targetPoint = () => run("document.querySelector('[data-visual=performance] circle[data-series=soll]').getAttribute('cx')");
  const previousCurve = await curveLine();
  const previousPoint = await targetPoint();
  await edit('Volumenstrom Q', '70', 'main');
  assert.equal(await curveLine(), previousCurve);
  assert.notEqual(await targetPoint(), previousPoint);
  console.log('Kennlinienimport, drei Betriebspunktmarkierungen und Sichtbarkeit geprüft.');

  await open('#pump-energie');
  assert.equal(await fieldVisible('Dichte ρ', '#pump-energie'), false);
  await options('#pump-energie');
  await edit('Datenquelle', 'ist', '#pump-energie');
  assert.equal(await state('#pump-energie'), 'valid');
  assert.equal(await run("Boolean(document.querySelector('#pump-energie [data-visual=powerBalance]'))"), true);
  await edit('Datenquelle', 'manual', '#pump-energie');
  await edit('Gesuchte Leistungsgrösse', 'efficiency', '#pump-energie');
  await edit('Eingabe der hydraulischen Leistung', 'direct', '#pump-energie');
  await edit('Hydraulische Leistung P_hyd', '2,5', '#pump-energie');
  await edit('Pumpenwellenleistung P_W', '3.125', '#pump-energie');
  assert.equal(await state('#pump-energie'), 'valid');
  assert.match(await run("document.querySelector('#pump-energie .calculation-values').textContent"), /80\.00 %/);
  await edit('Pumpenwellenleistung P_W', '2', '#pump-energie');
  assert.equal(await state('#pump-energie'), 'invalid');
  await edit('Gesuchte Leistungsgrösse', 'hydraulic', '#pump-energie');
  await edit('Volumenstrom Q', '36', '#pump-energie');
  await edit('Förderhöhe H', '10', '#pump-energie');
  await edit('Dichte ρ', '1000', '#pump-energie');
  assert.equal(await state('#pump-energie'), 'valid');
  await click('↺ Zurücksetzen', '#pump-energie');
  assert.equal(await state('#pump-energie'), 'valid');
  assert.equal(await state('#pump-betriebspunkt'), 'valid');
  console.log('Datenübernahme, Dezimalkomma, Leistungsbilanz und lokales Zurücksetzen geprüft.');

  const pipeOrder = '[data-visual=pipeOrder]';
  assert.equal(await run("document.querySelectorAll('.pipe-sketch [data-side]').length"), 2);
  assert.equal(await run("Boolean(document.querySelector('.pipe-sketch [data-pump-position]'))"), true);
  await click('Abschnitt 1 vor der Pumpe platzieren', pipeOrder);
  assert.equal(await run("document.querySelectorAll('.pipe-sketch [data-side=suction] .pipe-sketch-segment').length"), 1);
  await run(`(() => {
    const transfer = new DataTransfer();
    document.querySelector('.pipe-sketch [data-side=suction] li').dispatchEvent(new DragEvent('dragstart', { dataTransfer: transfer, bubbles: true }));
    window.qa.pipeTransfer = transfer;
  })()`);
  await commit();
  await run(`(() => {
    const destination = document.querySelector('.pipe-sketch [data-side=discharge]');
    destination.dispatchEvent(new DragEvent('dragover', { dataTransfer: qa.pipeTransfer, bubbles: true, cancelable: true }));
    destination.dispatchEvent(new DragEvent('drop', { dataTransfer: qa.pipeTransfer, bubbles: true, cancelable: true }));
  })()`);
  await commit();
  assert.equal(await run("document.querySelectorAll('.pipe-sketch [data-side=discharge] .pipe-sketch-segment').length"), 1);
  await click('Abschnitt 1 vor der Pumpe platzieren', pipeOrder);
  await click('Abschnitt 1 bearbeiten', pipeOrder);
  await edit('Bauteil aus dem Katalog', 'elbow-90', 'main');
  await click('Einbau hinzufügen', 'main');
  assert.equal(await run("document.querySelectorAll('[data-visual=pipeOrder] .pipe-sketch-segment li svg').length"), 1);
  assert.equal(await run("document.querySelectorAll('[data-schematic-side=suction] [data-schematic-fitting]').length"), 1);
  await click('Rohrabschnitt hinzufügen', 'main');
  assert.equal(await run("document.querySelectorAll('[data-visual=pipeOrder] .pipe-sketch-segment').length"), 2);
  assert.equal(await run("document.querySelectorAll('[data-schematic-pipe]').length"), 2);
  assert.equal(await state('main .tool-section[aria-labelledby$="-results"]'), 'pending');
  await edit('Rohrleitungslänge L', '20', 'main');
  await edit('Rohrinnendurchmesser D', '100', 'main');
  const roughnessFeedback = () => run(`(() => {
    const field = qa.control('Absolute Rohrrauheit k', 'main');
    const message = document.getElementById(field.getAttribute('aria-describedby'));
    const row = field.closest('.pump-field-row');
    return { invalid: field.getAttribute('aria-invalid'),
      wide: Boolean(message?.parentElement.matches('.pump-row-feedback') && row.contains(message) &&
        message.getBoundingClientRect().width > field.getBoundingClientRect().width) };
  })()`);
  assert.deepEqual(await roughnessFeedback(), { invalid: 'true', wide: true });
  await edit('Absolute Rohrrauheit k', '-1', 'main');
  assert.deepEqual(await roughnessFeedback(), { invalid: 'true', wide: true });
  await edit('Absolute Rohrrauheit k', '0', 'main');
  assert.deepEqual(await roughnessFeedback(), { invalid: null, wide: false });
  await run("[...document.querySelectorAll('main summary')].find((element) => element.textContent === 'Ergänzungen zum Rohrabschnitt').parentElement.open = true");
  const formerRoutes = await schematicRoutes();
  await edit('Geodätische Anfangshöhe', '2', 'main');
  await edit('Geodätische Endhöhe', '5', 'main');
  assert.notDeepEqual(await schematicRoutes(), formerRoutes);
  await click('Abschnitt 1 bearbeiten', pipeOrder);
  await run("[...document.querySelectorAll('main details')].find((item) => item.querySelector(':scope > summary')?.textContent.startsWith('Rohrbogen 90°')).open = true");
  const destination = await run("qa.control('Einbau in Rohrabschnitt verschieben', 'main').options[1].value");
  await edit('Einbau in Rohrabschnitt verschieben', destination, 'main');
  assert.equal(await run("document.querySelectorAll('[data-schematic-side=discharge] [data-schematic-fitting]').length"), 1);
  await click('Abschnitt 2 bearbeiten', pipeOrder);
  await click('Abschnitt entfernen', 'main');
  assert.equal(await run("document.querySelectorAll('[data-visual=pipeOrder] .pipe-sketch-segment').length"), 1);
  assert.equal(await run("document.querySelectorAll('[data-schematic-pipe]').length"), 1);
  assert.equal(await run("document.querySelectorAll('[data-schematic-fitting]').length"), 0);
  console.log('Pumpenposition, Rohrwege, Einbauwechsel und gruppierte Pflichtfeldmeldung geprüft.');
  await chooseInstallation(openTanks);
  await edit('Geodätische Höhe zₐ', '0', 'main');
  await run("[...document.querySelectorAll('main summary')].find((element) => element.textContent === 'Ergänzungen zur Pumpenaufstellung').parentElement.open = true");
  await edit('Höhe der Saugflanschmitte zₛ', '1', 'main');
  await open('#pump-npsh');
  assert.equal(await fieldVisible('Geodätische Eintrittshöhe zₑ', '#pump-npsh'), false);
  assert.equal(await fieldVisible('Höhe Saugflanschmitte zₛ', '#pump-npsh'), false);
  assert.equal(await fieldVisible('Dichte ρ', '#pump-npsh'), false);
  assert.equal(await state('#pump-npsh'), 'valid');
  assert.equal(await run("Boolean(document.querySelector('[data-visual=npshCurve] g[data-series=head] path'))"), true);
  assert.equal(await run("Boolean(document.querySelector('[data-visual=npshCurve] g[data-series=pump] path'))"), true);
  await options('#pump-npsh');
  await edit('Volumenstrom Q', '71', '#pump-npsh');
  await edit('Datenquelle', 'ist', '#pump-npsh');
  assert.notEqual(await execute('control', 'Volumenstrom Q', '#pump-npsh'), '71.00');
  await edit('Datenquelle', 'soll', '#pump-npsh');
  await edit('NPSH-Berechnungsbezug', 'flange', '#pump-npsh');
  await edit('Statischer Saugflanschdruck pₛ', '1', '#pump-npsh');
  await edit('Geschwindigkeit am Saugflansch vₛ', '2', '#pump-npsh');
  assert.equal(await state('#pump-npsh'), 'valid');
  assert.equal(await run("Boolean(document.querySelector('[data-visual=npshCurve] g[data-series=head] path'))"), false);
  await edit('NPSH-Berechnungsbezug', 'inlet', '#pump-npsh');
  console.log('Beide NPSH-Bezüge und Saugkennlinie geprüft.');

  await open('#pump-laufradhydraulik');
  assert.equal(await run("document.querySelectorAll('#pump-laufradhydraulik svg[aria-label*=schematisches]').length"), 2);
  assert.equal(await fieldVisible('Meridiangeschwindigkeit cₘ₁', '#pump-laufradhydraulik'), false);
  await edit('Laufraddrehzahl', '1500', '#pump-laufradhydraulik');
  await edit('Laufraddurchmesser D₁', '0.1', '#pump-laufradhydraulik');
  await edit('Laufraddurchmesser D₂', '0.2', '#pump-laufradhydraulik');
  await options('#pump-laufradhydraulik');
  await edit('Meridiangeschwindigkeit cₘ₁', '3', '#pump-laufradhydraulik');
  await edit('Meridiangeschwindigkeit cₘ₂', '3', '#pump-laufradhydraulik');
  await edit('Tangentialgeschwindigkeit cᵤ₂', '6', '#pump-laufradhydraulik');
  assert.equal(await state('#pump-laufradhydraulik'), 'valid');
  assert.equal(await run("document.querySelectorAll('#pump-laufradhydraulik svg.velocity-triangle').length"), 2);
  assert.equal(await run("document.querySelectorAll('#pump-laufradhydraulik [data-cancelled=true]').length"), 2);

  await run("document.querySelectorAll('main details').forEach((item) => { item.open = true; })");
  await commit();
  const observations = [];
  for (const theme of ['dark', 'light']) {
    const current = await run('document.documentElement.dataset.theme');
    if (current !== theme) await click(theme === 'light' ? 'Light Sand aktivieren' : 'Dark Anthracite aktivieren');
    assert.equal(await run('document.documentElement.dataset.theme'), theme);
    for (const width of [320, 390, 768, 820, 1024, 1280, 1600]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 960, deviceScaleFactor: 1, mobile: false });
      await commit();
      const layout = await run(`(() => {
        const calculator = document.querySelector('#pump-energie .calculation-grid');
        const d = qa.control('Dichte ρ', '.pump-installation-fluid');
        const v = qa.control('Dynamische Viskosität', '.pump-installation-fluid');
        const density = d.getBoundingClientRect();
        const viscosity = v.getBoundingClientRect();
        const label = v.labels[0];
        const unit = v.closest('.quantity-controls').querySelector('select');
        const unitStyle = getComputedStyle(unit);
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = unitStyle.font;
        return {
          viewport: window.innerWidth,
          pageWidth: document.documentElement.scrollWidth,
          spills: [...document.querySelectorAll('.calculation-equation, .formula-math, .trace-math, .data-table')]
            .filter(element => element.getBoundingClientRect().width > 0 && element.scrollWidth > element.clientWidth + 2)
            .map(element => [element.className, element.clientWidth, element.scrollWidth, element.textContent.slice(0, 100)]),
          columns: getComputedStyle(calculator).gridTemplateColumns.split(' ').length,
          formulas: document.querySelectorAll('#pump-energie math').length,
          viscosityLines: label.clientHeight / parseFloat(getComputedStyle(label).lineHeight),
          viscosityUnitFits: canvas.measureText(unit.selectedOptions[0].text).width + 16 +
            parseFloat(unitStyle.paddingLeft) + parseFloat(unitStyle.paddingRight) <= unit.clientWidth,
          fluidFieldsAligned: Math.abs(density.width - viscosity.width) < 2 && Math.abs(density.height - viscosity.height) < 1 &&
            (Math.abs(density.top - viscosity.top) < 1 || density.bottom <= viscosity.top),
        };
      })()`);
      observations.push({ theme, width, ...layout });
    }
  }
  for (const { theme, width, pageWidth, viewport, spills, columns, viscosityLines, viscosityUnitFits, fluidFieldsAligned } of observations) {
    assert.ok(pageWidth <= viewport && spills.length === 0, JSON.stringify({ theme, width, pageWidth, spills }));
    if (width <= 390 || width >= 820) assert.equal(columns, width <= 390 ? 1 : 2, theme + ' · ' + width);
    assert.ok(fluidFieldsAligned && viscosityLines <= 2.05 && viscosityUnitFits,
      JSON.stringify({ theme, width, fluidFieldsAligned, viscosityLines, viscosityUnitFits }));
  }
  console.log('Formeln, Tabellen und Spaltenlayout in beiden Themes bei sieben Bildschirmbreiten geprüft.');

  await send('Page.navigate', { url: root + editorRoute });
  await poll(() => run("Boolean(document.querySelector('#design-editor-project'))"));
  for (const theme of ['dark', 'light']) {
    if (await run('document.documentElement.dataset.theme') !== theme) {
      await run("document.querySelector('.site-header button[aria-label$=aktivieren]').click()");
    }
    for (const width of [320, 390, 640, 883, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 960, deviceScaleFactor: 1, mobile: false });
      await commit();
      const layout = await run(`(() => {
        const card = document.querySelector('#design-editor-project').closest('section');
        const project = card.querySelector('input').getBoundingClientRect();
        const quantity = card.querySelector('.quantity-controls');
        const value = quantity.querySelector('input').getBoundingClientRect();
        const unit = quantity.querySelector('select').getBoundingClientRect();
        const summary = card.querySelector('summary').getBoundingClientRect();
        return { pageFits: document.documentElement.scrollWidth <= innerWidth,
          width: value.width, unitWidth: unit.width, summaryHeight: summary.height,
          valueAndUnitAlign: Math.abs(value.top - unit.top) < 1 && Math.abs(value.height - unit.height) < 1 && value.right <= unit.left,
          sameRow: Math.abs(project.top - value.top) < 1,
          stacked: project.bottom <= value.top && Math.abs(project.left - value.left) < 1 };
      })()`);
      assert.ok(layout.pageFits && layout.width >= 90 && layout.unitWidth >= 67 && layout.summaryHeight >= 44 && layout.valueAndUnitAlign,
        JSON.stringify({ theme, width, layout }));
      assert.equal(width >= 640 ? layout.sameRow : layout.stacked, true, JSON.stringify({ theme, width, layout }));
    }
  }
  console.log('Volumenstromfeld und Ausklappzeile im Anlageneditor bei fünf Bildschirmbreiten geprüft.');
  assert.deepEqual(errors, []);
} finally {
  if (socket?.readyState === WebSocket.OPEN) await send('Browser.close').catch(() => {});
  socket?.close();
  if (browser.pid && browser.exitCode === null) {
    await Promise.race([once(browser, 'exit'), pause(750)]);
    if (browser.exitCode === null) {
      const stopped = once(browser, 'exit');
      browser.kill();
      await stopped;
    }
  }
  server.close();
  const cleanupPath = await realpath(profile);
  if (dirname(cleanupPath) === tempRoot) await rm(cleanupPath, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
