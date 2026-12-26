import { rm } from 'node:fs/promises'
import path from 'node:path'

/** Tên project được chọn qua `--project=<tên>` / `--project <tên>` trên dòng lệnh. */
function selectedProjects(argv: string[]): string[] {
  const out: string[] = []
  argv.forEach((arg, i) => {
    if (arg.startsWith('--project=')) out.push(arg.slice('--project='.length))
    else if (arg === '--project' && argv[i + 1]) out.push(argv[i + 1]!)
  })
  return out
}

/**
 * Trước mỗi lần rà: chỉ xoá kết quả của phần đang chạy lại, để `report.md` gộp được phần còn lại —
 * `audit:lighthouse` chỉ xoá điểm Lighthouse; `audit:ui*` chỉ xoá kết quả của trình duyệt đang chạy
 * (chạy Firefox không làm mất kết quả Edge và ngược lại). `AUDIT_KEEP=1`: không xoá gì.
 */
export default async function setup() {
  if (process.env.AUDIT_KEEP === '1') return
  const outputDir = path.resolve(import.meta.dirname, '../../audit-output')
  const argv = process.argv
  if (argv.some((arg) => arg.includes('lighthouse'))) {
    await rm(path.join(outputDir, 'lighthouse'), { recursive: true, force: true })
    return
  }
  const projects = selectedProjects(argv)
  const targets = projects.length
    ? projects.flatMap((p) => [path.join(outputDir, 'results', p), path.join(outputDir, 'screens', p)])
    : [path.join(outputDir, 'results'), path.join(outputDir, 'screens')]
  await Promise.all(targets.map((dir) => rm(dir, { recursive: true, force: true })))
}
