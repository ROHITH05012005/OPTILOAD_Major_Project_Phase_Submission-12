import { test, expect } from '@playwright/test';

test.describe('Landing page button functionality', () => {
  const baseUrl = 'http://localhost:3000';

  test.beforeEach(async ({ page }) => {
    await page.goto(baseUrl);
    await expect(page).toHaveURL(/#\/dashboard|\/$/);
  });

  test('Header Sign In button opens Enterprise RBAC AuthModal', async ({ page }) => {
    const signInBtn = page.getByRole('button', { name: 'Sign In', exact: true }).first();
    await expect(signInBtn).toBeVisible({ timeout: 10000 });
    await signInBtn.click();
    await expect(page.getByText('Sign in to OptiLoad Pro')).toBeVisible({ timeout: 5000 });
  });

  test('Hero Ship a Load button opens RBAC AuthModal', async ({ page }) => {
    const shipBtn = page.getByRole('button', { name: /Ship a Load \(Customer\)/i });
    await expect(shipBtn).toBeVisible({ timeout: 10000 });
    await shipBtn.click();
    await expect(page.getByText('Sign in to OptiLoad Pro')).toBeVisible({ timeout: 5000 });
  });

  test('Hero Free 3D Space Estimator button reveals calculator section', async ({ page }) => {
    const estBtn = page.getByRole('button', { name: 'Free 3D Space Estimator' });
    await expect(estBtn).toBeVisible({ timeout: 10000 });
    await estBtn.click();
    await expect(page.getByText('Will Your Cargo Fit?')).toBeVisible({ timeout: 5000 });
  });
});
