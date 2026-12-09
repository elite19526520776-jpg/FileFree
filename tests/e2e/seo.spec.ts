import { expect, test } from '@playwright/test';

test('publishes static crawlable entries with canonical, OG and a subpath sitemap', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('./tools/compress-image/');
    await expect(page.getByRole('heading', { name: 'Compress images' })).toBeVisible();
    await expect(page).toHaveTitle('Compress images | FileFree');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://example.org/filefree/tools/compress-image/');
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://example.org/filefree/tools/compress-image/');
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /byte target/);
    await expect(page.getByRole('link', { name: 'Merge PDFs' })).toHaveAttribute('href', '/filefree/tools/merge-pdf/');
    const sitemap = await context.request.get('./sitemap.xml');
    const robots = await context.request.get('./robots.txt');
    expect(sitemap.ok() && robots.ok()).toBeTruthy();
    expect(await sitemap.text()).toContain('<loc>https://example.org/filefree/tools/organize-pdf/</loc>');
    expect(await robots.text()).toContain('Sitemap: https://example.org/filefree/sitemap.xml');
  } finally { await context.close(); }
});

test('links to GitHub feedback and handles a physical tool path and legacy hash', async ({ page }) => {
  await page.goto('./tools/merge-pdf/');
  await expect(page.getByRole('heading', { name: 'Merge PDFs' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send feedback' })).toHaveAttribute('href', 'https://github.com/example/filefree/issues');
  await page.getByRole('link', { name: 'All tools' }).click();
  await expect(page.getByRole('heading', { name: 'Your files stay yours.' })).toBeVisible();
  await page.goto('./#tool/merge');
  await expect(page.getByRole('heading', { name: 'Merge PDFs' })).toBeVisible();
});