import path from 'node:path'
import { writeReport } from './report'

/** Sau khi chạy xong mọi route: gom JSON trong `audit-output/results` thành `audit-output/report.md`. */
export default async function teardown() {
  const file = await writeReport(path.resolve(import.meta.dirname, '../../audit-output'))
  console.log(`\n📋 Báo cáo rà soát: ${path.relative(process.cwd(), file)}`)
}
