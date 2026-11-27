import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const template = readFileSync(root + 'client.template.js', 'utf8')
const searchData = readFileSync(root + 'stock-search.json', 'utf8').trim()
const marker = '__STOCK_SEARCH_DATA__'

if (!template.includes(marker)) {
  throw new Error('client.template.js is missing the ' + marker + ' marker')
}

writeFileSync(root + 'client.js', template.replace(marker, searchData), 'utf8')
console.log('built client.js')
