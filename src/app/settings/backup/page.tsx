import { redirect } from 'next/navigation';

// 旧版备份页已废弃：统一跳转到新版「系统管理 → 数据备份」
export default function LegacyBackupRedirect() {
  redirect('/system/backups');
}
