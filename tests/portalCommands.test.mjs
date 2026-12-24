import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedReason, confirmation, parseCommand, taskTokens, tidySpeech } from '../client/services/portalCommands.ts';

const ctx = {
  apps: [
    { id: 'sonikoma', title: 'Sonikoma' },
    { id: 'postcraft-ai', title: 'Postcraft AI' },
    { id: 'globalpulse-ai', title: 'GlobalPulse AI' },
    { id: 'home-management', title: 'Home Management System' },
    { id: 'college-management-system', title: 'College Management System' },
  ],
  pages: [{ id: 'docs', title: 'Docs' }, { id: 'terminal', title: 'Terminal' }],
  workflows: { morning: 'start sonikoma; go to docs', broken: 'start gone' },
};
const parse = (text) => parseCommand(text, ctx);
const steps = (text) => parse(text).steps.map((s) => `${s.verb}:${s.target.id}`);

test('commands resolve names, aliases and several targets', () => {
  assert.deepEqual(steps('start sonikoma'), ['start:sonikoma']);
  assert.deepEqual(steps('  LAUNCH   Postcraft '), ['start:postcraft-ai']);
  assert.deepEqual(steps('start sonikoma and postcraft'), ['start:sonikoma', 'start:postcraft-ai']);
  assert.deepEqual(steps('start sonikoma, and then open postcraft'), ['start:sonikoma', 'open:postcraft-ai']);
  assert.deepEqual(steps('stop home; go to docs'), ['stop:home-management', 'go:docs']);
});

test('ambiguous or unknown names never guess', () => {
  assert.match(parse('stop management').message, /could be Home Management System, College/);
  assert.match(parse('start nothing').message, /Nothing is called/);
});

test('ordinary searches stay searches', () => {
  for (const text of ['', 'sonikoma', 'starter kit', 'stop', 'open api guide', 'go to', 'run tests', 'search and replace']) {
    assert.equal(parse(text), null, text);
  }
});

test('workflows are checked when saved and again when run', () => {
  assert.equal(parse('save workflow Evening: stop sonikoma').name, 'evening');
  assert.equal(parse('save workflow evening: dance').kind, 'error');
  assert.equal(parse('save workflow evening').kind, 'error');
  assert.equal(parse('save workflow ../x: start sonikoma').kind, 'error');
  assert.deepEqual(steps('run morning'), ['start:sonikoma', 'go:docs']);
  assert.match(parse('run broken').message, /no longer works/);
  assert.equal(parse('run workflow constructor').kind, 'error');
});

test('stopping, deleting and replacing need a second Enter; starting does not', () => {
  assert.equal(confirmation(parse('start sonikoma')), null);
  assert.equal(confirmation(parse('save workflow new: start sonikoma')), null);
  assert.match(confirmation(parse('start postcraft; stop sonikoma')), /stops Sonikoma/);
  assert.match(confirmation(parse('delete workflow morning')), /Delete/);
  assert.match(confirmation(parse('save workflow morning: start sonikoma')), /already exists/);
});

test('speech is tidied, and misheard names are corrected only when one is clearly closest', () => {
  const tidy = (text) => tidySpeech(text, ctx);
  assert.equal(tidy('Hey, please start sonic coma.'), 'start Sonikoma');
  assert.equal(tidy('Start Sonikoma and post craft'), 'start Sonikoma, Postcraft AI');
  assert.equal(tidy('Stop Sonikoma please'), 'stop Sonikoma');
  assert.equal(tidy('go to dogs'), 'go to Docs');
  assert.equal(tidy('Run morning.'), 'Run morning');
  assert.equal(tidy('budget'), 'budget');
  assert.equal(tidy('stop management'), 'stop management');
  assert.equal(tidy('start the washing machine'), 'start the washing machine');
  assert.equal(tidy(''), '');
});

test('page control, again and stop everything', () => {
  const action = (text) => parse(text).action;
  assert.equal(action('Scroll down'), 'down');
  assert.equal(action('page up'), 'up');
  assert.equal(action('go to the top'), 'top');
  assert.equal(action('scroll to bottom'), 'bottom');
  assert.equal(action('go back'), 'back');
  assert.equal(parse(tidySpeech('Scroll down please.', ctx)).action, 'down');

  assert.equal(parse('again'), null, 'nothing to repeat yet');
  // Labels are what gets repeated, so every label must also be a valid command
  for (const text of ['scroll down', 'scroll up', 'go to top', 'go to bottom', 'go back']) {
    const first = parse(text);
    assert.deepEqual(parseCommand('again', { ...ctx, last: first.label }), first);
  }
  const repeated = parseCommand('do that again', { ...ctx, last: parse('stop sonikoma, start postcraft').label });
  assert.deepEqual(repeated.steps.map((s) => `${s.verb}:${s.target.id}`), ['stop:sonikoma', 'start:postcraft-ai']);
  assert.match(confirmation(repeated), /stops Sonikoma/);

  for (const text of ['stop everything', 'Stop all', 'stop all the apps']) {
    assert.equal(parse(text).kind, 'stop-all', text);
    assert.match(confirmation(parse(text)), /every app/);
  }
  for (const text of ['scroll', 'back', 'all']) assert.equal(parse(text), null, text);
});

test('live status blocks steps that cannot work', () => {
  const step = (text) => parse(text).steps[0];
  const role = (state, managed) => ({ frontend: { port: 1, state, managed } });
  assert.match(blockedReason(step('stop sonikoma'), role('running', false)), /outside the portal/);
  assert.match(blockedReason(step('stop sonikoma'), role('stopped', false)), /not running/);
  assert.equal(blockedReason(step('stop sonikoma'), role('starting', true)), null);
  assert.match(blockedReason(step('open sonikoma'), role('starting', true)), /still starting/);
  assert.match(blockedReason(step('open sonikoma'), role('stopped', false)), /not running yet/);
  assert.equal(blockedReason(step('open sonikoma'), role('running', true)), null);
  assert.match(blockedReason(step('start sonikoma'), undefined), /no start command/);
});

test('tasks and notes can be added, with a day and time in plain words', () => {
  const tokens = {
    'call Ravi tomorrow': 'call Ravi @tomorrow',
    'call Ravi tomorrow at 5pm': 'call Ravi @17:00 @tomorrow',
    'call Ravi at 9:30 today': 'call Ravi @today @9:30',
    'standup at 12 am': 'standup @0:00',
    'meet at 5': 'meet at 5', // morning or evening is unclear, so it stays in the title
    'meet at 45pm': 'meet at 45pm',
    'plan tomorrow morning': 'plan tomorrow morning',
  };
  for (const [text, expected] of Object.entries(tokens)) assert.equal(taskTokens(text), expected, text);

  assert.deepEqual(parse('Add a task Call Ravi tomorrow'), {
    kind: 'add', what: 'task', text: 'Call Ravi @tomorrow', label: 'Add task: Call Ravi tomorrow',
  });
  assert.equal(parse('remind me to stop sonikoma').text, 'stop sonikoma');
  assert.equal(parse('add note: start sonikoma, then docs').text, 'start sonikoma, then docs');
  assert.equal(parse('add task').kind, 'error');
  for (const text of ['add', 'tasks', 'new taskbar']) assert.equal(parse(text), null, text);
  assert.equal(tidySpeech('Please add task call Ravi tomorrow.', ctx), 'add task call Ravi tomorrow');
});

const laptop = [
  { id: 'app:1', kind: 'app', title: 'Google Chrome', risky: false },
  { id: 'app:2', kind: 'app', title: 'Registry Editor', risky: true },
  { id: 'app:3', kind: 'app', title: 'Antigravity', risky: false },
  { id: 'app:4', kind: 'app', title: 'Antigravity IDE', risky: false },
  { id: 'folder:downloads', kind: 'folder', title: 'Downloads', risky: false },
  { id: 'app:5', kind: 'app', title: 'Sonikoma Helper', risky: false },
  { id: 'project:sonikoma:vscode', kind: 'project', title: 'Open Sonikoma in VS Code', risky: false },
  { id: 'power:lock', kind: 'power', title: 'Lock laptop', risky: false },
  { id: 'power:restart', kind: 'power', title: 'Restart laptop', risky: true },
  { id: 'power:cancel', kind: 'power', title: 'Cancel shutdown', risky: false },
];
const withLaptop = { ...ctx, laptop };
const laptopCmd = (text, c = withLaptop) => parseCommand(text, c);

test('open <name> reaches laptop items', () => {
  assert.equal(laptopCmd('open chrome').item.id, 'app:1');
  assert.equal(laptopCmd('open downloads').item.id, 'folder:downloads');
  assert.equal(laptopCmd('open downloads').label, 'Open Downloads');
});

test('a portal app name wins over a laptop item', () => {
  assert.deepEqual(laptopCmd('open sonikoma').steps.map((s) => s.target.id), ['sonikoma']);
  assert.equal(laptopCmd('start sonikoma').kind, 'steps');
});

test('ambiguous laptop names ask for more, unknown names stay a search', () => {
  assert.match(laptopCmd('open antigravity ide').item.title, /IDE/);
  assert.match(laptopCmd('open anti').message, /Type more of the name/);
  assert.equal(laptopCmd('open nothing here'), null);
});

test('open <project> in <editor>', () => {
  assert.equal(laptopCmd('open sonikoma in vs code').item.id, 'project:sonikoma:vscode');
  assert.match(laptopCmd('open sonikoma in cursor').message, /Cursor was not found/);
  assert.match(laptopCmd('open management in vscode').message, /could be/);
  assert.equal(laptopCmd('open sonikoma in the garden'), null);
});

test('power phrases and the confirmation for risky items', () => {
  assert.equal(laptopCmd('lock laptop').item.id, 'power:lock');
  assert.equal(laptopCmd('Restart my computer').item.id, 'power:restart');
  assert.equal(laptopCmd('cancel shutdown').item.id, 'power:cancel');
  assert.equal(laptopCmd('shut down laptop'), null); // not in this catalog
  assert.equal(confirmation(laptopCmd('lock laptop')), null);
  assert.match(confirmation(laptopCmd('restart laptop')), /Press Enter again/);
  assert.match(confirmation(laptopCmd('open registry editor')), /Press Enter again/);
});

test('without a laptop list everything else still works', () => {
  assert.equal(parseCommand('open chrome', ctx), null);
  assert.equal(parseCommand('lock laptop', ctx), null);
  assert.deepEqual(steps('start sonikoma'), ['start:sonikoma']);
});

test('laptop commands cannot be saved in workflows', () => {
  assert.equal(laptopCmd('save workflow x: open downloads').kind, 'error');
});

test('a web address can be opened, but only http and https', () => {
  assert.equal(parse('open youtube.com').url, 'https://youtube.com');
  assert.equal(parse('open http://example.com/a?b=1').url, 'http://example.com/a?b=1');
  for (const text of ['open javascript:alert(1)', 'open file:///C:/x.exe', 'open you tube']) assert.notEqual(parse(text)?.kind, 'web', text);
});
