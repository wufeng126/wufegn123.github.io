'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { RefreshCw } from 'lucide-react';
import type { Project, ProjectManager, VisaFormData } from '../_lib/visas-shared';
import { VisaFormFields } from './visa-form-fields';

interface VisaEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: VisaFormData;
  projects: Project[];
  projectManagers: ProjectManager[];
  saving: boolean;
  onChange: (form: VisaFormData) => void;
  onProjectChange: (projectId: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function VisaEditDialog({
  open,
  onOpenChange,
  form,
  projects,
  projectManagers,
  saving,
  onChange,
  onProjectChange,
  onCancel,
  onSave,
}: VisaEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>编辑签证</DialogTitle>
        </DialogHeader>
        <VisaFormFields
          mode="edit"
          form={form}
          projects={projects}
          projectManagers={projectManagers}
          onChange={onChange}
          onProjectChange={onProjectChange}
        />
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={onSave} disabled={saving} className="gap-1.5" style={{ background: 'var(--color-primary-gradient)' }}>
            {saving && <RefreshCw className="w-4 h-4 animate-spin" />}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
