import path from 'node:path'
import { loadEnv } from '../env.js'
import { openDb } from './index.js'
import { seed } from './seed.js'

// 清空所有表并重新导入示例数据：npm run seed
// 不删除数据库文件，所以服务运行时也可以执行
const env = loadEnv()
const file = path.join(env.dataDir, 'app.db')
const db = openDb(file)
const sqlite = db.$client
const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'").all() as { name: string }[]
sqlite.transaction(() => {
  for (const { name } of tables) sqlite.prepare(`DELETE FROM "${name}"`).run()
})()
seed({ db, env, fetch, now: () => Date.now() })
console.log(`示例数据已导入：${file}`)
