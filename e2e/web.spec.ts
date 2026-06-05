import { expect, test } from '@playwright/test';

test('home: cinco noticias del último día, con medios, palabras e imagen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section.franja')).toHaveCount(5);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acuerdo por Ormuz (2026-05-25)');
  const primera = page.locator('#n1');
  await expect(primera.getByText('Resumen de Acuerdo por Ormuz.')).toBeVisible();
  await expect(primera.getByRole('link', { name: 'La Tercera' })).toHaveAttribute('href', 'https://ejemplo.cl/2026-05-25/0/0');
  await expect(primera.getByRole('link', { name: 'Ormuz', exact: true })).toBeVisible();
  // La ilustración se cargó de verdad.
  await expect.poll(() => primera.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test('archivo: continuar, anterior y volver al home', async ({ page }) => {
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
  await expect(page.locator('section.franja')).toHaveCount(5);
});

test('una palabra clave filtra el archivo', async ({ page }) => {
  await page.goto('/');
  await page.locator('#n2').getByRole('link', { name: 'Colombia', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Noticias sobre Colombia');
  await expect(page.locator('article')).toHaveCount(2);
  await page.getByRole('link', { name: 'Ver todas' }).click();
  await expect(page.locator('article')).toHaveCount(4);
});

test('detalle: muestra todas las notas y se puede abrir directo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Acuerdo por Ormuz (2026-05-25)' }).click();
  await expect(page.getByRole('heading', { name: '2 notas en 2 medios' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Acuerdo por Ormuz según La Nación' })).toBeVisible();
});

test('errores: noticia inexistente, API caída y reintento', async ({ page }) => {
  await page.goto('/noticias/999999');
  await expect(page.getByRole('heading', { name: 'No encontramos esa noticia' })).toBeVisible();
  await page.route('**/api/news', (ruta) => ruta.fulfill({ status: 500, body: '{}' }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No pudimos cargar las noticias' })).toBeVisible();
  await page.unroute('**/api/news');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.locator('section.franja')).toHaveCount(5);
});

test('ninguna página se desborda a lo ancho', async ({ page }) => {
  for (const ruta of ['/', '/noticias', '/noticias/1']) {
    await page.goto(ruta, { waitUntil: 'networkidle' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), ruta).toBeLessThanOrEqual(0);
  }
});
