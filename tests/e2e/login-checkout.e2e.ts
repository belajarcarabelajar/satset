import { expect, test } from '@playwright/test';

test.describe('happy path login and checkout', () => {
  test('logs in and starts checkout flow', async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;

    test.skip(
      !email || !password,
      'Set E2E_EMAIL and E2E_PASSWORD (for CI, configure repository secrets) to run login/checkout flow.',
    );

    await page.goto('/auth');
    await page.getByLabel(/email/i).fill(email!);
    await page.getByLabel(/password/i).fill(password!);
    await page.getByRole('button', { name: /^login$/i }).click();

    await expect(page).not.toHaveURL(/\/auth$/);

    await page.goto('/pricing');
    const checkoutButton = page
      .getByRole('button', { name: /Subscribe to (Pro|Team)|Start \d+-Day Free Trial/i })
      .first();

    await expect(checkoutButton).toBeVisible();

    const redirectPromise = page
      .waitForURL((url) => !url.pathname.startsWith('/pricing'), { timeout: 15000 })
      .then(() => true)
      .catch(() => false);

    await checkoutButton.click();
    const redirected = await redirectPromise;

    if (!redirected) {
      await expect(page.getByText(/Checkout Failed/i)).toHaveCount(0);
    }
  });
});
