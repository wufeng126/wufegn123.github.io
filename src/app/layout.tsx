import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import SidebarLayout from '@/components/sidebar-layout';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from '@/components/ui/sonner';
import { PermissionProvider } from '@/contexts/permission-context';
import { RouteGuard } from '@/components/route-guard';
import { ConfirmProvider } from '@/hooks/use-confirm';
import { PerfMonitor } from '@/components/perf-monitor';
import FetchInterceptor from '@/components/fetch-interceptor';
import './globals.css';

export const metadata: Metadata = {
  title: '建筑劳务管理系统',
  description: '建筑劳务企业数据管理系统 - 工人成本、报量管理、甲方报量、付款情况',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <a href="#main-content" className="skip-link">跳到主要内容</a>
        <PerfMonitor />
        <FetchInterceptor />
        <PermissionProvider>
          <ConfirmProvider>
            <Suspense fallback={<div className="flex items-center justify-center h-screen">加载中...</div>}>
              <SidebarLayout>
                <RouteGuard>{children}</RouteGuard>
              </SidebarLayout>
            </Suspense>
            <Toaster />
            <SonnerToaster position="top-center" richColors closeButton />
          </ConfirmProvider>
        </PermissionProvider>
      </body>
    </html>
  );
}
