import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalRoute } from '../client/utils/routes.ts';

const lookups = {
  guide: (name) => ({ rules: 'project-architecture', 'project-architecture': 'project-architecture' })[name],
  everyday: (route) => ({ notes: 'notes', 'everyday/notes': 'notes', planner: 'schedule', everyday: undefined })[route],
};
const to = (route) => canonicalRoute(route, lookups);

test('every name of a page leads to its one address', () => {
  for (const [names, address] of [
    [['', '#', 'overview'], 'overview'], [['ai', '#assistant', 'assistant/'], 'assistant'], [['system', 'computer'], 'computer'],
    [['hub'], 'portal'], [['commands', 'runners', 'scripts'], 'scripts'], [['logger', 'package/logger', 'packages/logger'], 'packages/logger'],
    [['project/a-b', 'projects/a-b'], 'projects/a-b'], [['rules', 'docs/rules', 'doc/project-architecture'], 'docs/project-architecture'],
    [['docs/rules/part/two'], 'docs/project-architecture/part/two'], [['notes', 'everyday/notes'], 'everyday/notes'], [['planner'], 'everyday/schedule'],
  ]) for (const name of names) assert.equal(to(name), address, name);
});

test('unknown names stay as typed', () => {
  assert.equal(to('no-such-page'), 'no-such-page');
  assert.equal(to('github/owner/repo'), 'github/owner/repo');
});

test('an address never changes again', () => {
  for (const name of ['hub', 'rules', 'notes', 'package/logger', 'docs/rules/x', 'apis/some-api']) assert.equal(to(to(name)), to(name));
});
