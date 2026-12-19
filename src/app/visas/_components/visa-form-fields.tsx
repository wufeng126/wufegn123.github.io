'use client';

import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getManagersForProject } from '../_lib/visas-shared';
import type { Project, ProjectManager, VisaFormData } from '../_lib/visas-shared';

interface VisaFormFieldsProps {
  mode: 'add' | 'edit';
  form: VisaFormData;
  projects: Project[];
  projectManagers: ProjectManager[];
  onChange: (form: VisaFormData) => void;
  onProjectChange: (projectId: string) => void;
  children?: ReactNode;
}

export function VisaFormFields({
  mode,
  form,
  projects,
  projectManagers,
  onChange,
  onProjectChange,
  children,
}: VisaFormFieldsProps) {
  return (
    <div className="grid gap-4 py-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label className="required">签证编号</Label>
          <Input
            value={form.visa_number}
            onChange={(e) => onChange({ ...form, visa_number: e.target.value })}
            placeholder="输入签证编号"
          />
        </div>
        <div className="space-y-2">
          <Label className="required">发生日期</Label>
          <Input
            type="date"
            value={form.occurrence_date}
            onChange={(e) => onChange({ ...form, occurrence_date: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label className="required">签证名称/事由</Label>
        <Input
          value={form.visa_name}
          onChange={(e) => onChange({ ...form, visa_name: e.target.value })}
          placeholder="输入签证名称或事由"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label className="required">关联项目</Label>
          <Select value={form.project_id} onValueChange={onProjectChange}>
            <SelectTrigger>
              <SelectValue placeholder="选择项目" />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id.toString()}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{mode === 'add' ? '签证状态' : '办理状态'}</Label>
          <Select value={form.status} onValueChange={(v) => onChange({ ...form, status: v })}>
            <SelectTrigger>
              <SelectValue placeholder="选择状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="已提交">已提交</SelectItem>
              <SelectItem value="草稿">草稿</SelectItem>
              {mode === 'edit' && <SelectItem value="已驳回">已驳回</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label className="required">下一步负责人（项目经理）</Label>
        <Select
          value={form.project_manager_user_id}
          onValueChange={(v) => onChange({ ...form, project_manager_user_id: v })}
          disabled={!form.project_id}
        >
          <SelectTrigger>
            <SelectValue placeholder={form.project_id ? '选择负责办理签字的项目经理' : '请先选择项目'} />
          </SelectTrigger>
          <SelectContent>
            {getManagersForProject(projectManagers, form.project_id).map((manager) => (
              <SelectItem key={manager.id} value={String(manager.id)}>
                {manager.name}{manager.username && manager.username !== manager.name ? `（${manager.username}）` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {mode === 'add' && form.project_id && getManagersForProject(projectManagers, form.project_id).length === 0 && (
          <p className="text-xs text-amber-600">当前项目暂无可选项目经理，请先在系统用户或角色中配置项目经理。</p>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>工程量</Label>
          <Input
            type="number"
            value={form.visa_quantity}
            onChange={(e) => onChange({ ...form, visa_quantity: e.target.value })}
            placeholder="数量"
          />
        </div>
        <div className="space-y-2">
          <Label>单位</Label>
          <Input
            value={form.visa_unit}
            onChange={(e) => onChange({ ...form, visa_unit: e.target.value })}
            placeholder="单位"
          />
        </div>
        <div className="space-y-2">
          <Label className="required">签证金额</Label>
          <Input
            type="number"
            value={form.visa_amount}
            onChange={(e) => onChange({ ...form, visa_amount: e.target.value })}
            placeholder="金额"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>办理人</Label>
        <Input
          value={form.handler}
          onChange={(e) => onChange({ ...form, handler: e.target.value })}
          placeholder="办理人姓名"
        />
      </div>
      <div className="space-y-2">
        <Label>备注</Label>
        <Textarea
          value={form.remark}
          onChange={(e) => onChange({ ...form, remark: e.target.value })}
          placeholder="输入备注信息"
          rows={3}
        />
      </div>
      {children}
    </div>
  );
}
