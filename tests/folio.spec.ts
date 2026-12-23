import { test, expect, type Page } from '@playwright/test'

async function authenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
}
async function register(page: Page, name: string) {
  await authenticator(page)
  await page.goto('/')
  await page.getByText('Create account', { exact: true }).click()
  await page.getByLabel('Username').fill(name)
  await page.getByText('Create passkey').click()
  await expect(page.getByText('My notes')).toBeVisible()
}
test('create, edit, search and delete a private note across sessions', async ({
  page,
  browser,
  baseURL,
}) => {
  await register(page, 'olive')
  await page.getByText('New note').click()
  await page.getByLabel('Title').fill('Packing list')
  await page.getByLabel('Note text').fill('Rain jacket')
  await page.getByText('Save note').click()
  await page.getByText('Packing list').click()
  await page.getByLabel('Note text').fill('Rain jacket and boots')
  await page.getByText('Save note').click()
  await expect(page.getByText('Rain jacket and boots')).toBeVisible()
  await page.reload()
  await page.getByLabel('Search notes').fill('umbrella')
  await expect(page.getByText('No matching notes')).toBeVisible()
  await page.getByLabel('Search notes').fill('boots')
  await expect(page.getByText('Packing list')).toBeVisible()
  const state = await (await page.request.get('/api/session')).json()
  const path = '/api/notes/' + state.notes[0].id
  const other = await browser.newPage({ baseURL })
  await register(other, 'hazel')
  await expect(other.getByText('Your notebook is empty')).toBeVisible()
  const second = await (await other.request.get('/api/session')).json()
  const headers = { Origin: baseURL!, 'X-Account': second.accountId }
  expect(
    (await other.request.put(path, { headers, data: { title: 'Another user', body: '' } })).status(),
  ).toBe(404)
  expect((await other.request.delete(path, { headers, data: {} })).status()).toBe(404)
  await other.close()
  await page.getByText('Sign out').click()
  await expect(page.getByText('Sign in with passkey')).toBeVisible()
  expect(await (await page.request.get('/api/session')).json()).toBeNull()
  expect((await page.request.delete(path, { headers, data: {} })).status()).toBe(401)
  await page.getByText('Sign in with passkey').click()
  await page.getByText('Packing list').click()
  await expect(page.getByLabel('Note text')).toHaveValue('Rain jacket and boots')
  await page.getByLabel('Delete note').click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Your notebook is empty')).toBeVisible()
})
test('reject foreign origins, expire consumed challenges, and require discoverable passkeys', async ({
  request,
  baseURL,
}) => {
  const data = { action: 'register', user: 'spruce' }
  const headers = { Origin: baseURL! }
  expect(
    (await request.post('/api/options', { headers: { Origin: 'https://example.org' }, data })).status(),
  ).toBe(403)
  const result = await (await request.post('/api/options', { headers, data })).json()
  expect(result.authenticatorSelection).toMatchObject({
    residentKey: 'required',
    userVerification: 'required',
  })
  expect(result.authenticatorSelection.authenticatorAttachment).toBeUndefined()
  const attempt = (await request.storageState()).cookies.find((c) => c.name.endsWith('_attempt'))!
  const replay = { headers: { ...headers, Cookie: attempt.name + '=' + attempt.value }, data: {} }
  expect((await request.post('/api/verify', replay)).status()).toBe(401)
  expect((await request.post('/api/verify', replay)).status()).toBe(400)
})
test('phone instructions and narrow layouts', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await page.getByText('Use a nearby phone').click()
  await expect(page.getByText(/Scan the QR code/)).toBeVisible()
  await page.getByText('Got it').click()
  await register(page, 'pine')
  await page.getByText('New note').click()
  await page.getByLabel('Note text').fill('Mobile')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByText('Keep editing').click()
  await page.getByText('Save note').click()
  await expect(page.getByText('Mobile')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})
test('a failed sign-out can be retried and a successful sign-out locks other tabs', async ({
  page,
}) => {
  await register(page, 'aspen')
  const tab = await page.context().newPage()
  await tab.goto('/')
  await expect(tab.getByText('My notes')).toBeVisible()
  await page.route('**/api/logout', (route) => route.abort(), { times: 1 })
  await page.getByText('Sign out').click()
  await expect(page.getByRole('alert')).toContainText('You may still be signed in')
  await page.getByText('Sign out', { exact: true }).click()
  await expect(page.getByText('Sign in with passkey')).toBeVisible()
  await expect(tab.getByText('Sign in with passkey')).toBeVisible()
})
