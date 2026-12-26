import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${test.info().project.name}-${name}.png`, fullPage: true });
const open = async (page: Page) => { const wrong: string[] = []; page.on('pageerror', error => wrong.push(error.message)); await page.goto('./'); await page.waitForSelector('[data-ready]'); return wrong; };
const notes = (page: Page, part: string) => page.getByRole('group', { name: `${part}, as notes` }).locator('[data-note]');

test('three parts are heard, played together and taken to Discobot', async ({ page }) => {
  const wrong = await open(page); await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled(); await shot(page, 'empty');
  for (const [part, count] of [['Tune', 8], ['Bass', 5], ['Beat', 16]] as const) { await page.getByRole('button', { name: `Example for the ${part}` }).click(); await expect(notes(page, part)).toHaveCount(count, { timeout: 30_000 }); }
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 40_000 }); await expect(page.locator('.notes .now').first()).toBeVisible(); await shot(page, 'whole');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const first = notes(page, 'Tune').first(), was = await first.getAttribute('aria-label'); await first.focus(); await page.keyboard.press('ArrowUp'); await expect(first).not.toHaveAttribute('aria-label', was!); await page.getByRole('button', { name: 'Undo' }).click(); await expect(first).toHaveAttribute('aria-label', was!);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as a Discobot Project' }).click()]); const project = JSON.parse(await readFile(await file.path(), 'utf8')); expect(project.format).toBe('discobot-project'); expect(project.project.synths).toHaveLength(3);
  await page.waitForTimeout(500); await page.reload(); await expect(notes(page, 'Beat')).toHaveCount(16); expect(wrong).toEqual([]);
});
test('a recording that is opened becomes notes', async ({ page }) => { const wrong = await open(page); await page.locator('.tune input[type=file]').setInputFiles(resolve(import.meta.dirname, 'made/tune.wav')); await expect(notes(page, 'Tune')).toHaveCount(8, { timeout: 30_000 }); expect(wrong).toEqual([]); });
test('humming into the microphone becomes notes', async ({ page }) => {
  test.skip(test.info().project.name === 'firefox', 'its pretend microphone only plays a tone'); const wrong = await open(page);
  await page.getByRole('button', { name: 'Hum the Tune' }).click(); await page.waitForTimeout(3500); await shot(page, 'recording'); await page.waitForTimeout(4000); await page.getByRole('button', { name: 'Done' }).click();
  await expect.poll(() => notes(page, 'Tune').count(), { timeout: 30_000 }).toBeGreaterThan(5); expect(wrong).toEqual([]);
});
