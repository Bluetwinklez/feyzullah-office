import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchAction } from '../src/launch.js';

test('launchAction: --quit / --exit kapatma isteğidir, gerisi pencereyi öne getirir', () => {
  assert.equal(launchAction(['ofis.exe', '--quit']), 'quit');
  assert.equal(launchAction(['ofis.exe', '.', '--EXIT']), 'quit');
  assert.equal(launchAction(['ofis.exe']), 'show');
  assert.equal(launchAction(['ofis.exe', '--quitter', 'quit']), 'show');
  assert.equal(launchAction(), 'show');
});
