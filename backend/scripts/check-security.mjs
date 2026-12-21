import assert from 'node:assert/strict';
import { NewsService } from '../dist/news/news.service.js';
import { HoroscopeService } from '../dist/horoscope/horoscope.service.js';
import { TranslationsService } from '../dist/translations/translations.service.js';
import { RequestBudget } from '../dist/common/request-budget.js';

// Изолированный процесс: внешние запросы заменены, часы управляемы, квоты API не расходуются.
const realFetch = globalThis.fetch;
const RealDate = globalThis.Date;
let now = RealDate.now();
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
let calls = 0;
let handler;
globalThis.fetch = async (...args) => { calls++; return handler(...args); };
const json = value => new Response(JSON.stringify(value));
const input = text => ({ text, sourceLanguage: 'en', targetLanguage: 'ru' });
const translation = text => json({ responseStatus: 200, responseData: { translatedText: text } });

try {
  const budget = new RequestBudget(2);
  budget.take(); budget.take();
  assert.throws(() => budget.take(), error => error.retryAfterSeconds === 60);
  now += 60_000;
  budget.take();
  console.log('PASS скользящий бюджет и восстановление после минуты');

  const news = new NewsService();
  handler = url => json({ success: true, category: url.searchParams.get('category'), data: [] });
  calls = 0;
  await Promise.all([news.list('science'), news.list('science')]);
  await news.list('science');
  assert.equal(calls, 1);
  now += 15_001;
  await news.list('science');
  assert.equal(calls, 2);
  now += 15_001;
  handler = () => new Response('', { status: 503 });
  assert.equal((await news.list('science')).data.categoryResults[0].status, 'stale');
  console.log('PASS новости: дедупликация, короткий кеш, обновление и резерв');

  const horoscope = new HoroscopeService();
  const validReading = url => json({ ok: true, data: {
    sign: url.searchParams.get('sign'), date: url.searchParams.get('date'),
    language: 'ru', horoscope: 'Текст дня',
  } });
  handler = validReading;
  calls = 0;
  await Promise.all([horoscope.get('aries', '2026-12-22'), horoscope.get('aries', '2026-12-22')]);
  assert.equal((await horoscope.get('aries', '2026-12-22')).meta.cache, 'hit');
  assert.equal(calls, 1);
  now += 60_001;
  assert.equal((await horoscope.get('aries', '2026-12-22')).meta.cache, 'miss');
  assert.equal(calls, 2);
  handler = () => new Response('x'.repeat(64 * 1024 + 1));
  await assert.rejects(horoscope.get('leo', '2026-12-22'), e => e.getStatus() === 503);
  handler = validReading;
  assert.equal((await horoscope.get('leo', '2026-12-22')).meta.cache, 'miss');
  console.log('PASS гороскоп: кеш, дедупликация, TTL, превышение размера не кешируется');

  const translations = new TranslationsService();
  calls = 0;
  handler = () => translation('Перевод');
  await Promise.all([translations.translate(input('hello')), translations.translate(input('hello'))]);
  assert.equal((await translations.translate(input('hello'))).meta.cache, 'hit');
  assert.equal(calls, 1);
  handler = () => new Response('x'.repeat(256 * 1024 + 1));
  await assert.rejects(translations.translate(input('large')), e => e.getStatus() === 502);
  handler = () => translation('я'.repeat(25_001));
  await assert.rejects(translations.translate(input('large')), e => e.getStatus() === 502);
  handler = () => translation('Верный ответ');
  assert.equal((await translations.translate(input('large'))).meta.cache, 'miss');
  handler = () => translation('a'.repeat(30_000));
  await assert.rejects(translations.translate(input('a'.repeat(501))), e => e.getStatus() === 502);
  console.log('PASS перевод: дедупликация, кеш и оба ограничения размера');

  const paused = new TranslationsService();
  handler = () => new Response('', { status: 429, headers: { 'Retry-After': '60' } });
  await assert.rejects(paused.translate(input('one')), e => e.getResponse().retryAfterSeconds === 60);
  calls = 0;
  await assert.rejects(paused.translate(input('two')));
  assert.equal(calls, 0);
  now += 60_001;
  handler = () => translation('После паузы');
  await paused.translate(input('two'));
  console.log('PASS Retry-After блокирует исходящие запросы и разрешает после паузы');

  const concurrent = new TranslationsService();
  const releases = [];
  handler = () => new Promise(resolve => releases.push(() => resolve(translation('Ответ'))));
  const first = concurrent.translate(input('first'));
  const second = concurrent.translate(input('second'));
  await assert.rejects(concurrent.translate(input('third')), e => e.getStatus() === 503);
  releases.forEach(release => release());
  await Promise.all([first, second]);
  console.log('PASS лимит двух параллельных переводов');
} finally {
  globalThis.fetch = realFetch;
  globalThis.Date = RealDate;
}
