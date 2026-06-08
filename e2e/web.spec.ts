import { expect, test } from '@playwright/test';

test('home: five stories from the last day, with outlets, keywords and image', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section.band')).toHaveCount(5);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acuerdo por Ormuz (2026-05-25)');
  const first = page.locator('#n1');
  await expect(first.getByText('Resumen de Acuerdo por Ormuz.')).toBeVisible();
  await expect(first.getByRole('link', { name: 'La Tercera' })).toHaveAttribute('href', 'https://ejemplo.cl/2026-05-25/0/0');
  await expect(first.getByRole('link', { name: 'Ormuz', exact: true })).toBeVisible();
  // The illustration really loaded.
  await expect.poll(() => first.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test('archive: next, previous and back to the home page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Todas las noticias' }).click();
  await expect(page.locator('article')).toHaveCount(4);
  await expect(page.getByText('Página 1 de 3')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Anterior' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Continuar' }).click();
  await expect(page.getByText('Página 2 de 3')).toBeVisible();
  await page.getByRole('link', { name: 'Continuar' }).click();
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Continuar' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Anterior' }).click();
  await expect(page.getByText('Página 2 de 3')).toBeVisible();
  await page.getByRole('link', { name: 'Volver a las noticias de hoy' }).click();
  await expect(page.locator('section.band')).toHaveCount(5);
});

test('a keyword filters the archive', async ({ page }) => {
  await page.goto('/');
  await page.locator('#n2').getByRole('link', { name: 'Colombia', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Noticias sobre Colombia');
  await expect(page.locator('article')).toHaveCount(2);
  await page.getByRole('link', { name: 'Ver todas' }).click();
  await expect(page.locator('article')).toHaveCount(4);
});

test('detail: shows every article and can be opened directly', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Acuerdo por Ormuz (2026-05-25)' }).click();
  await expect(page.getByRole('heading', { name: '2 notas en 2 medios' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Acuerdo por Ormuz según La Nación' })).toBeVisible();
});

test('errors: missing story, API down and retry', async ({ page }) => {
  await page.goto('/noticias/999999');
  await expect(page.getByRole('heading', { name: 'No encontramos esa noticia' })).toBeVisible();
  await page.route('**/api/news', (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No pudimos cargar las noticias' })).toBeVisible();
  await page.unroute('**/api/news');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.locator('section.band')).toHaveCount(5);
});

test('no page overflows sideways', async ({ page }) => {
  for (const route of ['/', '/noticias', '/noticias/1']) {
    await page.goto(route, { waitUntil: 'networkidle' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), route).toBeLessThanOrEqual(0);
  }
});
