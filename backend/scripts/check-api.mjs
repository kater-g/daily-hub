import assert from 'node:assert/strict';
import { createApp } from '../dist/app.js';

// Настоящие внешние запросы: результаты зависят от доступности и квот источников.
const app = await createApp();
let failures = 0;
let headline = 'Scientists develop a new battery';
let categoryIds = [];

async function check(name, run) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.message}`); }
}

try {
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  console.log(`Временный сервер: ${base}`);
  async function request(path, options = {}) {
    const response = await fetch(`${base}${path}`, { ...options, signal: AbortSignal.timeout(35_000) });
    const body = await response.json();
    assert.equal(body.meta.requestId, response.headers.get('x-request-id'));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(Number.isFinite(Date.parse(body.meta.respondedAt)));
    return { response, body };
  }
  const post = value => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

  console.log('\nКатегории');
  await check('GET /news/categories: каталог из 9 интересов', async () => {
    const { response, body } = await request('/news/categories');
    assert.equal(response.status, 200);
    assert.equal(body.data.categories.length, 9);
    categoryIds = body.data.categories.map(category => category.id);
    assert.equal(new Set(categoryIds).size, 9);
    assert.ok(body.data.categories.every(category => typeof category.label === 'string'));
    assert.equal(body.meta.catalogVersion, '1');
  });

  console.log('\nНовости');
  await check('GET /news: живые ответы всех категорий и отсутствие дубликатов', async () => {
    assert.equal(categoryIds.length, 9);
    const { response, body } = await request(`/news?categories=${categoryIds.join(',')}`);
    console.log(JSON.stringify({ http: response.status, categories: body.data?.categoryResults.map(result => ({
      category: result.category, status: result.status, count: result.articleIds.length, issue: result.issue?.code ?? null,
    })) }));
    assert.equal(response.status, 200, JSON.stringify(body.error));
    assert.equal(body.data.categoryResults.length, 9);
    assert.ok(body.data.categoryResults.every(result => result.status === 'fresh'), 'Не все категории получили свежий ответ');
    const articles = body.data.articles;
    assert.ok(articles.length > 0);
    assert.equal(new Set(articles.map(article => article.id)).size, articles.length);
    for (const article of articles) {
      assert.match(article.id, /^news_[a-f0-9]{64}$/);
      assert.ok(article.title && article.categories.length);
      assert.ok(article.categories.every(category => categoryIds.includes(category)));
      assert.equal(article.language, 'en');
      assert.equal(new URL(article.originalUrl).hostname, article.source.name);
      assert.equal(article.publishedAt, null);
      assert.ok(article.summary === null || typeof article.summary === 'string');
    }
    for (const category of body.data.categoryResults) {
      assert.ok(Number.isFinite(Date.parse(category.fetchedAt)));
      assert.equal(category.issue, null);
      assert.ok(category.articleIds.every(id => articles.some(article => article.id === id && article.categories.includes(category.category))));
    }
    headline = articles[0].title;
  });
  await check('Неизвестная и повторная категория: 400 без внешнего запроса', async () => {
    for (const path of ['/news?categories=unknown', '/news?categories=', '/news?categories=technology&categories=science', '/news/categories?extra=1']) {
      const { response, body } = await request(path);
      assert.equal(response.status, 400);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    }
  });

  console.log('\nПеревод');
  await check('POST /translations: перевод реального заголовка en -> ru', async () => {
    const { response, body } = await request('/translations', post({ text: headline, sourceLanguage: 'en', targetLanguage: 'ru' }));
    console.log(JSON.stringify({ http: response.status, provider: body.meta.provider, code: body.error?.code ?? null }));
    assert.equal(response.status, 200, JSON.stringify(body.error));
    assert.equal(body.data.originalText, headline.trim());
    assert.match(body.data.translatedText, /[А-Яа-яЁё]/u);
    assert.equal(body.data.machineTranslated, true);
    assert.equal(body.meta.cache, 'miss');
  });
  await check('Перевод > 500 байт: сервер делит текст для MyMemory', async () => {
    const input = 'Technology helps scientists discover new materials and build better batteries. '.repeat(8).trim();
    assert.ok(Buffer.byteLength(input) > 500);
    const { response, body } = await request('/translations', post({ text: input, sourceLanguage: 'en', targetLanguage: 'ru' }));
    assert.equal(response.status, 200, JSON.stringify(body.error));
    assert.equal(body.data.originalText, input);
    assert.match(body.data.translatedText, /[А-Яа-яЁё]/u);
  });
  await check('Неверные поля/размер/JSON/Content-Type: 400, 413, 415', async () => {
    const cases = [
      [post({ text: ' ', sourceLanguage: 'en', targetLanguage: 'ru' }), 400],
      [post({ text: 'hello', sourceLanguage: 'fr', targetLanguage: 'ru' }), 400],
      [post({ text: 'hello', sourceLanguage: 'en', targetLanguage: 'ru', email: 'unused@example.com' }), 400],
      [post({ text: 'я'.repeat(2501), sourceLanguage: 'en', targetLanguage: 'ru' }), 413],
      [post({ text: 'a'.repeat(17000), sourceLanguage: 'en', targetLanguage: 'ru' }), 413],
      [{ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }, 400],
      [{ method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hello' }, 415],
    ];
    for (const [options, expected] of cases) {
      const { response } = await request('/translations', options);
      assert.equal(response.status, expected);
    }
  });

  console.log('\nГороскоп');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Yekaterinburg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await check('GET /horoscope: выбранная текущая дата и русский текст', async () => {
    const { response, body } = await request(`/horoscope?sign=aries&date=${today}`);
    console.log(JSON.stringify({ http: response.status, date: body.data?.date, reason: body.meta.reason ?? body.error?.details }));
    assert.equal(response.status, 200, JSON.stringify(body.error));
    assert.equal(body.data.date, today);
    assert.equal(body.data.sign, 'aries');
    assert.equal(body.data.language, 'ru');
    assert.match(body.data.text, /[А-Яа-яЁё]/u);
    assert.equal(body.data.origin, 'external');
    assert.equal(body.data.entertainmentOnly, true);
    assert.ok(body.data.source.attribution);
  });
  await check('Старая дата: чужой текст не выдаётся за запрошенный день', async () => {
    const { response, body } = await request('/horoscope?sign=aries&date=2000-01-01');
    if (response.status === 200) {
      assert.equal(body.data.date, '2000-01-01');
      assert.ok(body.data.text);
    } else {
      assert.equal(response.status, 503);
      assert.equal(body.error.code, 'HOROSCOPE_UNAVAILABLE');
      console.log(JSON.stringify({ oldDateStatus: response.status, details: body.error.details }));
    }
  });
  await check('Неверный знак/несуществующая дата/лишний параметр: 400', async () => {
    for (const path of [`/horoscope?sign=unknown&date=${today}`, '/horoscope?sign=aries&date=2026-02-30', `/horoscope?sign=aries&date=${today}&lang=en`]) {
      const { response, body } = await request(path);
      assert.equal(response.status, 400);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    }
  });
  await check('Неизвестный маршрут: общая ошибка 404', async () => {
    const { response, body } = await request('/unknown');
    assert.equal(response.status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });
} finally {
  await app.close();
  console.log('\nВременный сервер остановлен.');
}
process.exitCode = failures ? 1 : 0;
