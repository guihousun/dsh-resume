/**
 * 浏览器端冒烟：打开 DSH 页面、点开「简历工作台」、逐个切换页签并截图。
 * 用法：node test/ui-smoke.mjs "<带 token 的 URL>" <输出前缀>
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('C:/Users/27334/AppData/Roaming/npm/node_modules/playwright')

const url = process.argv[2]
const prefix = process.argv[3] || 'ui-smoke'
if (!url) {
  console.error('需要带 token 的 DSH 地址')
  process.exit(2)
}
const outDir = dirname(fileURLToPath(import.meta.url))
const errors = []

const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }))
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', (error) => errors.push('pageerror: ' + error.message))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push('console: ' + message.text())
})

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(6000)

await page.getByRole('button', { name: '继续' }).click({ timeout: 3000 }).catch(() => {})
await page.keyboard.press('Escape').catch(() => {})
await page.waitForTimeout(800)

const entry = page.getByRole('button', { name: '简历工作台', exact: true })
const entryCount = await entry.count()
if (entryCount > 0) {
  await entry.first().click({ force: true })
  await page.waitForTimeout(5000)
}
const opened = (await page.locator('.rs-root').count()) > 0
await page.screenshot({ path: join(outDir, prefix + '-cv.png') })

const tabs = [
  ['网申材料', 'wa'],
  ['附件', 'attachments'],
  ['投递进度', 'tracker'],
]
const details = {}
for (const [label, key] of tabs) {
  if (!opened) break
  await page.getByRole('tab', { name: label }).click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(4000)
  details[key] = {
    fields: await page.locator('.rs-field').count(),
    rows: await page.locator('.rs-table tbody tr').count(),
    textareas: await page.locator('.rs-area').count(),
  }
  await page.screenshot({ path: join(outDir, prefix + '-' + key + '.png') })
  if (key === 'wa') {
    await page.locator('.rs-toolbar select').first().selectOption('huawei').catch(() => {})
    await page.waitForTimeout(2500)
    await page.screenshot({ path: join(outDir, prefix + '-wa-huawei.png') })
    await page.getByRole('button', { name: '新增记录' }).click({ timeout: 1000 }).catch(() => {})
  }
}

// 进度页：走一遍导入面板 + 合并预览（不提交）
if (opened && process.env.EXERCISE === '1') {
  await page.getByRole('tab', { name: '投递进度' }).click().catch(() => {})
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: '导入旧记录' }).click().catch(() => {})
  await page.waitForTimeout(800)
  const sample = JSON.stringify({
    schema: 1,
    savedAt: '2026-11-30',
    records: [
      { id: 'x1', company: '演示公司甲', position: 'Agent 开发', status: '已投递', updatedAt: 500 },
      { id: 'x2', company: '演示公司乙', position: '算法工程师', status: '已约面', updatedAt: 500 },
      { id: 'x3', company: '演示公司丙', position: '后端开发', status: '已投递', updatedAt: 500 },
    ],
  })
  await page.locator('.rs-card textarea.rs-area').last().fill(sample).catch(() => {})
  await page.getByRole('button', { name: '预览合并' }).click().catch(() => {})
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(outDir, prefix + '-import.png') })
}

console.log(JSON.stringify({ entryCount, opened, details, errors: errors.slice(0, 8) }, null, 2))
await browser.close()
