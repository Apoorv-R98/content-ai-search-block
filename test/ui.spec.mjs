import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => page.goto('/test/fixtures/block.html'));

test('answer formatting retains text without executable markup', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { renderAnswer } = await import(`${root}/ui/answer.js`);
    const holder = document.createElement('div');
    holder.append(renderAnswer('**Bold**\n- A list\n<img src=x onerror=alert(1)>\n[safe](/safe) [bad](data:text/html,test)'));
    return {
      bold: holder.querySelector('strong')?.textContent, lists: holder.querySelectorAll('li').length, images: holder.querySelectorAll('img,script').length, text: holder.textContent, links: [...holder.querySelectorAll('a')].map((a) => ({ href: a.href, rel: a.rel })),
    };
  });
  expect(value.bold).toBe('Bold');
  expect(value.lists).toBe(1);
  expect(value.images).toBe(0);
  expect(value.text).toContain('<img');
  expect(value.links).toEqual([{ href: 'http://127.0.0.1:4173/safe', rel: 'noopener noreferrer' }]);
});

test('malicious source and image URLs are inert; missing fields render safely', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { renderResult, renderSources } = await import(`${root}/ui/results.js`);
    const holder = document.createElement('div');
    // eslint-disable-next-line no-script-url -- hostile fixture
    holder.append(renderResult({ title: '<script>unsafe</script>', url: 'javascript:alert(1)', image: 'data:text/html,hi' }, 'card'));
    holder.append(renderSources([{ title: 'Private', url: 'https://user:password@example.test/' }, { title: 'Safe', url: '/source' }]));
    return { images: holder.querySelectorAll('img,script').length, links: [...holder.querySelectorAll('a')].map((a) => ({ href: a.href, rel: a.rel })), text: holder.textContent };
  });
  expect(value.images).toBe(0);
  expect(value.text).toContain('<script>unsafe</script>');
  expect(value.links).toEqual([{ href: 'http://127.0.0.1:4173/source', rel: 'noopener noreferrer' }]);
});

test('bare answer URLs leave sentence punctuation outside the link', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const path = '/blocks/content-ai-search/ui/answer.js';
    const { renderAnswer } = await import(path);
    const holder = document.createElement('div');
    holder.append(renderAnswer('Read https://example.test/guide. Also (https://example.test/other), then https://example.test/end!'));
    return { text: holder.textContent, links: [...holder.querySelectorAll('a')].map((node) => node.href) };
  });
  expect(value.links).toEqual(['https://example.test/guide', 'https://example.test/other', 'https://example.test/end']);
  expect(value.text).toBe('Read https://example.test/guide. Also (https://example.test/other), then https://example.test/end!');
});
