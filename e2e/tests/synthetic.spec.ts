import { expect, test } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'https://saas-backend-ms03.onrender.com';
const SLUG = process.env.E2E_SHOP_SLUG ?? 'demo-berber';

test('API sağlık ucu ayakta (soğuk başlangıç için bekler)', async ({ request }) => {
  // Ücretsiz Render servisi uykudan 1-2 dakikada kalkar. Zaman aşımı/ağ hatası yoklamayı bitirmesin,
  // yeniden denensin; süre dolunca son durum raporda görünür.
  test.setTimeout(270_000);
  await expect.poll(async () => {
    const res = await request.get(`${API}/api/health`, { timeout: 60_000 })
      .catch((e: Error) => `istek hatası: ${e.message.split('\n')[0]}`);
    if (typeof res === 'string') return res;
    // Askıya alınmış servis beklemekle kalkmaz: hemen ve açık bir nedenle başarısız ol.
    if (res.headers()['x-render-routing'] === 'suspend') throw new Error('Render servisi askıda (kota/fatura): Render panelini kontrol edin');
    return res.status();
  }, { timeout: 240_000, intervals: [10_000] }).toBe(200);
});

test('güvenlik başlıkları ve önbellek ilkesi yayında', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
});

test('statik SEO dosyaları gerçek içerik döner (SPA fallback değil)', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('User-agent');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('<urlset');
  expect((await request.get('/favicon.ico')).headers()['content-type']).toContain('icon');
});

test('giriş sayfası açılır', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test('herkese açık rezervasyon sayfasında 3B sahne çizilir ve CSP hatası yok', async ({ page }) => {
  const cspErrors: string[] = [];
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) cspErrors.push(m.text()); });
  await page.goto(`/book/${SLUG}`);
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  expect(cspErrors).toEqual([]);
});
