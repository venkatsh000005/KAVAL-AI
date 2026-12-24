import { test, expect } from '@playwright/test';

test.use({
  headless: true,
  launchOptions: {
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  },
});

test('KAVAL AI frontend smoke and unauthorized WebSocket rejection', async ({ page }) => {
  const response = await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  expect(response?.ok()).toBeTruthy();
  await expect(page.locator('body')).toContainText(/KAVAL|Sign|Administrator|Login/i);

  const health = await page.request.get('http://127.0.0.1:8765/api/health');
  expect(health.ok()).toBeTruthy();

  const unauthorizedSocket = await page.evaluate(() => new Promise<string>((resolve) => {
    const socket = new WebSocket('ws://127.0.0.1:8765/api/advanced/ws/alerts');
    socket.onopen = () => resolve('unexpected-open');
    socket.onclose = (event) => resolve(`closed-${event.code}`);
    socket.onerror = () => resolve('error');
  }));
  expect(unauthorizedSocket).not.toBe('unexpected-open');
});
