import {test} from 'node:test';
import assert from 'node:assert/strict';
import {joinUrl, qrMatrix} from '../lib/join-link.ts';

const origin = 'https://arvausareena-kasper.savoryray4096.chatgpt.site';
test('QR-linkki avaa pelaajan liittymisnäkymän ja sisältää vain pelikoodin', () => {
  const url = new URL(joinUrl(origin + '/?screen=OLD&token=secret', 'ABCDE123'));
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, '/');
  assert.deepEqual([...url.searchParams], [['join', 'ABCDE123']]);
});
test('jokaisen huoneen QR-koodilla on oma vakaa matriisi', () => {
  const first = qrMatrix(joinUrl(origin, 'ABCDE123'));
  const second = qrMatrix(joinUrl(origin, 'BCDEF234'));
  assert.ok(first.length >= 21 && (first.length - 21) % 4 === 0);
  assert.ok(first.every(row => row.length === first.length && row.every(v => typeof v === 'boolean')));
  assert.deepEqual(first, qrMatrix(joinUrl(origin, 'ABCDE123')));
  assert.notDeepEqual(first, second);
});
