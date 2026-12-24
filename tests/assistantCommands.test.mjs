import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGoodbye, isScreenshotCommand, matchLaptopCommand, matchWebCommand, matchWebSearch, needsDesktop, tidyRequest,
} from '../client/features/assistant/assistantCommands.ts';

const items = ['Downloads', 'Notepad', 'Notepad++', 'Visual Studio Code', 'Lock', 'Sleep'].map((title) => ({ id: title, title }));
const open = (text) => matchLaptopCommand(text, items)?.title ?? null;

test('spoken politeness is dropped before a request is read', () => {
  assert.equal(tidyRequest('Hey Soul, could you please open Notepad?'), 'open Notepad');
  assert.equal(tidyRequest('open downloads please.'), 'open downloads');
  assert.equal(tidyRequest('soulful music'), 'soulful music');
});

test('opening matches exactly one thing, or nothing', () => {
  assert.equal(open('open my downloads'), 'Downloads');
  assert.equal(open('open notepad'), 'Notepad');
  assert.equal(open('open visual studio'), 'Visual Studio Code');
  assert.equal(open('open notepad and type hello'), null);
  assert.equal(open('lock'), 'Lock');
  assert.equal(open('sleep is important for health'), null);
  assert.equal(matchLaptopCommand('shutdown', [{ id: 'p:s', title: 'Shut down laptop' }])?.id, 'p:s');
});

test('websites and screenshots', () => {
  assert.equal(matchWebCommand('go to docs.python.org/3'), 'https://docs.python.org/3');
  assert.equal(matchWebCommand('open notepad'), null);
  assert.equal(matchWebCommand('open report.pdf'), null);
  assert.equal(matchWebCommand('open app.py'), null);
  assert.ok(isScreenshotCommand('take a screenshot'));
});

test('a web search opens on its results', () => {
  const google = 'https://www.google.com/search?q=';
  assert.equal(matchWebSearch('search in Google what is today top news'), `${google}what%20is%20today%20top%20news`);
  assert.equal(matchWebSearch('Go to the Google and search about the apple.'), `${google}the%20apple`);
  assert.equal(matchWebSearch('search for cats & dogs on google'), `${google}cats%20%26%20dogs`);
  assert.equal(matchWebSearch('open YouTube and search for lofi music'), 'https://www.youtube.com/results?search_query=lofi%20music');
  assert.equal(matchWebSearch('open YouTube and look up cats'), 'https://www.youtube.com/results?search_query=cats');
  for (const t of ['search in Google', 'search for cats', 'open google.com', 'what is google']) assert.equal(matchWebSearch(t), null, t);
});

test('work on the desktop is told apart from questions', () => {
  for (const t of ['open notepad and type hello', 'Please scroll down', 'close this window', 'search for cats', 'write a letter in Word', 'what is on my screen']) {
    assert.ok(needsDesktop(t), t);
  }
  for (const t of ['write a python file sorter', 'explain CORS errors', 'what is a window function', 'how do I open a file in C', 'change this function to async']) {
    assert.ok(!needsDesktop(t), t);
  }
});

test('goodbye ends the conversation, but not a longer request', () => {
  assert.ok(isGoodbye('Stop.'));
  assert.ok(isGoodbye("That's all"));
  assert.ok(!isGoodbye('stop the music'));
});
