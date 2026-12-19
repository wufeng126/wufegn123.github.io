'use client';
import { useToast } from '@/hooks/use-toast';

import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { compressImageFile } from '@/lib/image-compress';
import {
  DEFAULT_CERTIFICATE_PAGINATION,
  DEFAULT_CERTIFICATE_STATS,
  buildCertificatesExportCsv,
  createEmptyCertificateForm,
  getErrorMessage,
  isImageFile,
} from './_lib/certificates-shared';
import type { Attachment, Certificate, CertificateFormState, Pagination, Stats } from './_lib/certificates-shared';
import { CertificateTopBar } from './_components/certificate-top-bar';
import { CertificateStatsCards } from './_components/certificate-stats-cards';
import { CertificateFilterBar } from './_components/certificate-filter-bar';
import { CertificateTable } from './_components/certificate-table';
import { CertificateMobileCards } from './_components/certificate-mobile-cards';
import { CertificatePagination } from './_components/certificate-pagination';
import { CertificateFormDialog } from './_components/certificate-form-dialog';
import { CertificateDetailDialog } from './_components/certificate-detail-dialog';
import { CertificateDeleteDialog } from './_components/certificate-delete-dialog';
import { CertificateImagePreviewDialog } from './_components/certificate-image-preview-dialog';

export default function CertificatesPage() {
  const { toast } = useToast();
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);
  const [stats, setStats] = useState<Stats>(DEFAULT_CERTIFICATE_STATS);
  const [pagination, setPagination] = useState<Pagination>(DEFAULT_CERTIFICATE_PAGINATION);

  // 筛选条件
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedOwnerType, setSelectedOwnerType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  // 对话框状态
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentCertificate, setCurrentCertificate] = useState<Certificate | null>(null);
  const [saving, setSaving] = useState(false);

  // 表单数据
  const [form, setForm] = useState<CertificateFormState>(createEmptyCertificateForm());

  // 附件相关状态
  const [formAttachments, setFormAttachments] = useState<Attachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string>('');
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [listThumbnailUrls, setListThumbnailUrls] = useState<Record<string, string>>({});

  // 加载列表中图片附件的缩略图
  const loadListThumbnails = async (certificates: Certificate[]) => {
    const urls: Record<string, string> = {};
    const promises: Promise<void>[] = [];
    for (const cert of certificates) {
      if (cert.attachments && cert.attachments.length > 0) {
        for (const att of cert.attachments) {
          if (isImageFile(att.name) && !listThumbnailUrls[att.key] && !urls[att.key]) {
            promises.push(
              fetch('/api/certificates/attachment-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: att.key, expireTime: 3600 }),
              })
                .then(res => res.json())
                .then(data => { if (data.url) urls[att.key] = data.url; })
                .catch(() => {})
            );
          }
        }
      }
    }
    await Promise.all(promises);
    if (Object.keys(urls).length > 0) {
      setListThumbnailUrls(prev => ({ ...prev, ...urls }));
    }
  };

  const fetchCertificates = async (page = pagination.page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedOwnerType !== 'all') params.append('ownerType', selectedOwnerType);
      if (selectedStatus !== 'all') params.append('status', selectedStatus);
      if (searchKeyword) params.append('keyword', searchKeyword);
      params.append('page', page.toString());
      params.append('pageSize', pagination.pageSize.toString());

      const res = await fetch(`/api/certificates?${params.toString()}`);
      const data = await res.json();

      if (res.ok) {
        const certs = data.certificates || [];
        setCertificates(certs);
        setPagination(data.pagination);
        setStats(data.stats);
        // 后台加载列表缩略图
        loadListThumbnails(certs);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('获取证件失败:', error);
      toast({
        title: '获取失败',
        description: getErrorMessage(error, '获取证件列表失败'),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCertificates();
  }, []);

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setShowContent(true), 50);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  // 监听筛选条件变化
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCertificates(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchKeyword, selectedOwnerType, selectedStatus]);

  // 导出证件数据
  const handleExport = () => {
    const csvContent = buildCertificatesExportCsv(certificates);
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `证件数据_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    
    toast({
      title: '导出成功',
      description: `已导出 ${certificates.length} 条证件数据`,
    });
  };

  // 重置筛选
  const handleReset = () => {
    setSearchKeyword('');
    setSelectedOwnerType('all');
    setSelectedStatus('all');
  };

  // 上传附件
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, certificateId?: number) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingFile(true);
    try {
      for (const file of Array.from(files)) {
        // 限制文件大小 20MB
        if (file.size > 20 * 1024 * 1024) {
          toast({ title: '文件过大', description: `${file.name} 超过20MB限制`, variant: 'error' });
          continue;
        }

        // 图片先压缩再上传（照片可省 70%+ 存储与流量；PDF 等非图片原样上传）
        const uploadFile = await compressImageFile(file, { maxSize: 1600, quality: 0.8 });
        const formData = new FormData();
        formData.append('file', uploadFile);
        if (certificateId) {
          formData.append('certificateId', certificateId.toString());
        }

        const res = await fetch('/api/certificates/upload', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        // 无论有无 certificateId，都更新 formAttachments 状态
        setFormAttachments(prev => [...prev, data.attachment]);
        // 如果是图片，立即加载缩略图URL
        if (isImageFile(file.name) && data.attachment?.key) {
          try {
            const urlRes = await fetch('/api/certificates/attachment-url', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: data.attachment.key, expireTime: 3600 }),
            });
            const urlData = await urlRes.json();
            if (urlRes.ok && urlData.url) {
              setThumbnailUrls(prev => ({ ...prev, [data.attachment.key]: urlData.url }));
            }
          } catch { /* ignore */ }
        }
      }

      if (certificateId) {
        fetchCertificates(pagination.page);
      }

      toast({ title: '上传成功', description: '附件已上传' });
    } catch (error) {
      toast({ title: '上传失败', description: getErrorMessage(error, '附件上传失败'), variant: 'error' });
    } finally {
      setUploadingFile(false);
      // 重置 input
      e.target.value = '';
    }
  };

  // 删除附件
  const handleDeleteAttachment = async (attachmentKey: string, certificateId?: number) => {
    try {
      if (certificateId) {
        const res = await fetch('/api/certificates/attachment', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ certificateId, attachmentKey }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
      }
      // 始终更新 formAttachments 状态
      setFormAttachments(prev => prev.filter(a => a.key !== attachmentKey));
      // 清理缩略图缓存
      setThumbnailUrls(prev => {
        const next = { ...prev };
        delete next[attachmentKey];
        return next;
      });
      toast({ title: '删除成功', description: '附件已删除' });
    } catch (error) {
      toast({ title: '删除失败', description: getErrorMessage(error, '删除附件失败'), variant: 'error' });
    }
  };

  // 预览/下载附件
  const handlePreviewAttachment = async (attachmentKey: string, fileName: string) => {
    try {
      const res = await fetch('/api/certificates/attachment-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: attachmentKey, expireTime: 3600 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // 判断是否为图片类型，直接预览
      const isImage = /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(fileName);
      if (isImage) {
        setPreviewUrl(data.url);
        setPreviewName(fileName);
      } else {
        // 非图片文件，下载
        const response = await fetch(data.url);
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        link.click();
        window.URL.revokeObjectURL(blobUrl);
      }
    } catch (error) {
      toast({ title: '获取文件失败', description: getErrorMessage(error, '无法预览文件'), variant: 'error' });
    }
  };

  // 加载附件缩略图URL
  const loadThumbnailUrls = async (attachments: Attachment[]) => {
    const imageAttachments = attachments.filter(att => isImageFile(att.name));
    if (imageAttachments.length === 0) return;

    const urls: Record<string, string> = {};
    await Promise.all(imageAttachments.map(async (att) => {
      try {
        const res = await fetch('/api/certificates/attachment-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: att.key, expireTime: 3600 }),
        });
        const data = await res.json();
        if (res.ok && data.url) {
          urls[att.key] = data.url;
        }
      } catch { /* ignore */ }
    }));
    setThumbnailUrls(prev => ({ ...prev, ...urls }));
  };

  // 分页
  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchCertificates(newPage);
    }
  };

  // 打开新增对话框
  const handleAdd = () => {
    setForm(createEmptyCertificateForm());
    setFormAttachments([]);
    setAddDialogOpen(true);
  };

  // 打开编辑对话框
  const handleEdit = (cert: Certificate) => {
    setCurrentCertificate(cert);
    setForm({
      name: cert.name,
      certificateNumber: cert.certificate_number,
      ownerType: cert.owner_type,
      ownerName: cert.owner_name,
      issueDate: cert.issue_date,
      expiryDate: cert.expiry_date,
      remark: cert.remark || '',
    });
    setFormAttachments(cert.attachments || []);
    setEditDialogOpen(true);
    // 加载图片附件的缩略图
    if (cert.attachments && cert.attachments.length > 0) {
      loadThumbnailUrls(cert.attachments);
    }
  };

  // 打开查看对话框
  const handleView = (cert: Certificate) => {
    setCurrentCertificate(cert);
    setViewDialogOpen(true);
    // 加载图片附件的缩略图
    if (cert.attachments && cert.attachments.length > 0) {
      loadThumbnailUrls(cert.attachments);
    }
  };

  // 打开删除确认对话框
  const handleDeleteConfirm = (cert: Certificate) => {
    setCurrentCertificate(cert);
    setDeleteDialogOpen(true);
  };

  // 保存新增
  const handleSaveAdd = async () => {
    if (!form.name || !form.certificateNumber || !form.ownerType || !form.ownerName || !form.issueDate || !form.expiryDate) {
      toast({
        title: '验证失败',
        description: '请填写所有必填项',
        variant: 'error',
      });
      return;
    }

    if (new Date(form.expiryDate) <= new Date(form.issueDate)) {
      toast({
        title: '验证失败',
        description: '到期日期必须晚于发证日期',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, attachments: formAttachments }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast({
        title: '创建成功',
        description: '证件已成功创建',
      });
      setAddDialogOpen(false);
      fetchCertificates(1);
    } catch (error) {
      toast({
        title: '创建失败',
        description: getErrorMessage(error, '创建证件失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 保存编辑
  const handleSaveEdit = async () => {
    if (!currentCertificate || !form.name || !form.certificateNumber || !form.ownerType || !form.ownerName || !form.issueDate || !form.expiryDate) {
      toast({
        title: '验证失败',
        description: '请填写所有必填项',
        variant: 'error',
      });
      return;
    }

    if (new Date(form.expiryDate) <= new Date(form.issueDate)) {
      toast({
        title: '验证失败',
        description: '到期日期必须晚于发证日期',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/certificates/${currentCertificate.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, attachments: formAttachments }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast({
        title: '更新成功',
        description: '证件已成功更新',
      });
      setEditDialogOpen(false);
      fetchCertificates(pagination.page);
    } catch (error) {
      toast({
        title: '更新失败',
        description: getErrorMessage(error, '更新证件失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 删除证件
  const handleDelete = async () => {
    if (!currentCertificate) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/certificates/${currentCertificate.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast({
        title: '删除成功',
        description: '证件已成功删除',
      });
      setDeleteDialogOpen(false);
      fetchCertificates(pagination.page);
    } catch (error) {
      toast({
        title: '删除失败',
        description: getErrorMessage(error, '删除证件失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部操作栏 */}
      <CertificateTopBar
        showContent={showContent}
        stats={stats}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        onAdd={handleAdd}
        onExport={handleExport}
      />

      {/* 数据概览区域 */}
      <CertificateStatsCards
        showContent={showContent}
        stats={stats}
        selectedOwnerType={selectedOwnerType}
        selectedStatus={selectedStatus}
        onOwnerTypeChange={setSelectedOwnerType}
        onStatusChange={setSelectedStatus}
      />

      {/* 证件列表区域 */}
      <div id="certificate-list-section" className={`transition-all duration-500 delay-300 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        <Card style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          {/* 筛选区域 */}
          <CertificateFilterBar
            searchKeyword={searchKeyword}
            selectedOwnerType={selectedOwnerType}
            selectedStatus={selectedStatus}
            onSearchKeywordChange={setSearchKeyword}
            onOwnerTypeChange={setSelectedOwnerType}
            onStatusChange={setSelectedStatus}
            onReset={handleReset}
            onRefresh={() => fetchCertificates(pagination.page)}
          />

          {/* 列表区域 */}
          <CardContent className="p-0">
            <CertificateTable
              loading={loading}
              certificates={certificates}
              listThumbnailUrls={listThumbnailUrls}
              onView={handleView}
              onEdit={handleEdit}
              onDelete={handleDeleteConfirm}
            />
            <CertificateMobileCards
              loading={loading}
              certificates={certificates}
              onView={handleView}
              onEdit={handleEdit}
              onDelete={handleDeleteConfirm}
            />
          </CardContent>

          {/* 分页 */}
          <CertificatePagination pagination={pagination} onPageChange={handlePageChange} />
        </Card>
      </div>

      {/* 新增证件对话框 */}
      <CertificateFormDialog
        mode="add"
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        form={form}
        onFormChange={setForm}
        attachments={formAttachments}
        thumbnailUrls={thumbnailUrls}
        uploadingFile={uploadingFile}
        saving={saving}
        onUpload={handleFileUpload}
        onDeleteAttachment={handleDeleteAttachment}
        onPreviewAttachment={handlePreviewAttachment}
        onCancel={() => setAddDialogOpen(false)}
        onSave={handleSaveAdd}
      />

      {/* 编辑证件对话框 */}
      <CertificateFormDialog
        mode="edit"
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        form={form}
        onFormChange={setForm}
        attachments={formAttachments}
        thumbnailUrls={thumbnailUrls}
        uploadingFile={uploadingFile}
        saving={saving}
        onUpload={(e) => currentCertificate ? handleFileUpload(e, currentCertificate.id) : handleFileUpload(e)}
        onDeleteAttachment={(key) => currentCertificate ? handleDeleteAttachment(key, currentCertificate.id) : handleDeleteAttachment(key)}
        onPreviewAttachment={handlePreviewAttachment}
        onCancel={() => setEditDialogOpen(false)}
        onSave={handleSaveEdit}
      />

      {/* 查看证件对话框 */}
      <CertificateDetailDialog
        open={viewDialogOpen}
        onOpenChange={setViewDialogOpen}
        certificate={currentCertificate}
        thumbnailUrls={thumbnailUrls}
        onPreviewAttachment={handlePreviewAttachment}
        onEdit={() => { setViewDialogOpen(false); handleEdit(currentCertificate!); }}
      />

      {/* 删除确认对话框 */}
      <CertificateDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        certificateName={currentCertificate?.name}
        saving={saving}
        onConfirm={handleDelete}
      />

      {/* 图片预览对话框 */}
      <CertificateImagePreviewDialog
        previewUrl={previewUrl}
        previewName={previewName}
        onClose={() => { setPreviewUrl(null); setPreviewName(''); }}
      />
    </div>
  );
}
