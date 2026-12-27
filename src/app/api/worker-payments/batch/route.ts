/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
import { NextRequest, NextResponse } from 'next/server';
// 批量导入可能涉及多次校验/建档，给足执行时间（平台支持时生效）
export const maxDuration = 60;
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { insertWithSequenceFix, auditLog } from '@/lib/audit-log';
import { pushBusinessNotification } from '@/lib/business-notification';
import { SALARY_PAYMENT_TOLERANCE, syncSalaryPaymentStatus } from '@/lib/business-logic';
import { syncWorkerProjectAssignment } from '@/lib/worker-assignment-sync';
import { ensureWorkerPerson } from '@/lib/person-service';
import { requireApiWritePermission } from '@/lib/api-auth';
import { getAccessibleProjectIds } from '@/lib/api-project-access';
import { getWorkerProjectRelations } from '@/lib/worker-project-access';
import { invalidateAggregationCache } from '@/lib/data-aggregation';

type DbRow = Record<string, any>;

type ImportIssueType = 'blocked' | 'confirm' | 'warning';

type ImportIssue = {
  row: number;
  type: ImportIssueType;
  code: string;
  message: string;
};

type ParsedPaymentRow = {
  row: number;
  worker_name: string;
  id_card: string;
  project_name: string;
  project_id: number;
  worker_id?: number | null;
  salary_id?: number | null;
  year_month: string;
  payment_amount: number;
  payment_date: string;
  payment_type: string;
  payer_type: string;
  remark?: string | null;
  create_worker?: boolean;
};

class ImportValidationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ImportValidationError';
    this.status = status;
  }
}

function parsePositiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeIdList(value: unknown, maxCount = 500): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxCount) return null;

  const ids = value.map((item) => parsePositiveId(item));
  if (ids.some((id) => id === null)) return null;

  return Array.from(new Set(ids as number[]));
}

function parseAmount(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = String(value ?? '')
    .replace(/[,，￥¥元\s]/g, '')
    .trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeText(value?: string | null) {
  return String(value || '').trim().replace(/\s+/g, '');
}

function normalizePayerType(value?: unknown): string {
  const v = String(value || '').trim();
  return v === '甲方代付' || v === '公司支付' ? v : '公司支付';
}

function normalizeIdCard(value?: string | null) {
  return String(value || '').trim().toUpperCase();
}

function normalizeYearMonth(value?: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 7);
  }

  const text = String(value || '').trim();
  if (!text) return '';

  let match = text.match(/^(\d{4})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}`;

  match = text.match(/^(\d{4})[年/.](\d{1,2})月?$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}`;

  match = text.match(/^(\d{4})(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}`;

  if (/^\d+$/.test(text)) {
    const num = Number(text);
    if (num > 40000) {
      const excelEpoch = new Date(1899, 11, 30);
      const jsDate = new Date(excelEpoch.getTime() + num * 86400000);
      return jsDate.toISOString().slice(0, 7);
    }
  }

  return text;
}

function normalizeDate(value?: unknown, yearMonth?: string | null) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  const text = String(value || '').trim();

  if (/^\d+$/.test(text) && Number(text) > 40000) {
    const excelEpoch = new Date(1899, 11, 30);
    const jsDate = new Date(excelEpoch.getTime() + Number(text) * 86400000);
    return jsDate.toISOString().slice(0, 10);
  }

  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;

  match = text.match(/^(\d{4})[年/.](\d{1,2})[月/.](\d{1,2})日?$/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;

  if (text) return text;
  return yearMonth ? `${yearMonth}-15` : '';
}

function duplicatePaymentKey(params: {
  workerName?: string | null;
  projectName?: string | null;
  yearMonth?: string | null;
  amount?: number | string | null;
}) {
  return [
    normalizeText(params.workerName),
    normalizeText(params.projectName),
    // 月份统一按 YYYY-MM 比较，兼容历史数据里的 2026-05-01 / 2026-05 两种写法
    normalizeText(params.yearMonth).replace(/\//g, '-').slice(0, 7),
    parseAmount(params.amount).toFixed(2),
  ].join('|');
}

function sanitize(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u200B\u200C\u200D\uFEFF\u00A0\u2028\u2029\u202F\u205F\u3000]/g, '')
    .trim();
}

function stripToChinese(value: string): string {
  return value.replace(/[^\u4e00-\u9fff]/g, '');
}

function findIndex(headers: string[], names: string[]) {
  for (const name of names) {
    const idx = headers.findIndex(h => h.includes(name) || name.includes(h));
    if (idx >= 0) return idx;
  }

  for (const name of names) {
    const pureName = stripToChinese(name);
    const idx = headers.findIndex(h => {
      const pureHeader = stripToChinese(h);
      return pureHeader && (pureHeader.includes(pureName) || pureName.includes(pureHeader));
    });
    if (idx >= 0) return idx;
  }

  return -1;
}

function parseCsv(text: string) {
  return text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current.trim());
    return result;
  });
}

async function readRowsFromFile(file: File) {
  const fileName = file.name.toLowerCase();
  if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls') && !fileName.endsWith('.csv')) {
    throw new ImportValidationError('请上传 Excel 文件（.xlsx/.xls）或 CSV 文件');
  }

  const buffer = await file.arrayBuffer();
  const uint8 = new Uint8Array(buffer);

  if (fileName.endsWith('.csv')) {
    const startOffset = uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF ? 3 : 0;
    return parseCsv(new TextDecoder('utf-8').decode(uint8.slice(startOffset)));
  }

  const XLSX = require('xlsx');
  const workbook = XLSX.read(uint8, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false }) as any[][];
}

async function analyzeRows(
  rows: any[][],
  client: ReturnType<typeof getSupabaseClient>,
  accessibleProjectIds: number[] | null,
) {
  if (rows.length < 2) {
    throw new ImportValidationError('文件内容为空或格式不正确');
  }

  const nameKeywords = ['工人姓名', '姓名', '工人', '员工姓名', '员工'];
  let headerRowIndex = 0;
  let headers = rows[0].map((h: unknown) => sanitize(h));

  for (let r = 0; r < Math.min(5, rows.length); r++) {
    const sanitized = rows[r].map((h: unknown) => sanitize(h));
    const hasNameCol = sanitized.some((h: string) => nameKeywords.some(k => h.includes(k) || k.includes(h)));
    if (hasNameCol) {
      headerRowIndex = r;
      headers = sanitized;
      break;
    }
  }

  const workerNameIdx = findIndex(headers, ['工人姓名', '姓名', '工人', '员工姓名', '员工']);
  const idCardIdx = findIndex(headers, ['身份证号', '身份证号码', '身份证', '证件号码']);
  const projectNameIdx = findIndex(headers, ['项目名称', '项目', '所属项目']);
  const paymentDateIdx = findIndex(headers, ['付款日期', '发放日期', '日期', '支付日期', '发放时间', '付款时间']);
  const amountIdx = findIndex(headers, ['实发金额', '付款金额', '金额', '发放金额', '支付金额', '发放额', '付款额']);
  const paymentTypeIdx = findIndex(headers, ['付款类型', '发放类型', '类型', '付款方式', '支付方式']);
  const payerTypeIdx = findIndex(headers, ['付款主体', '付款方', '付款来源', '代发方']);
  const yearMonthIdx = findIndex(headers, ['工资所属月份', '所属月份', '工资月份', '年月', '核算月份', '月份', '核算周期']);
  const remarkIdx = findIndex(headers, ['备注', '说明', '备注说明']);

  const missingCols: string[] = [];
  if (workerNameIdx === -1) missingCols.push('工人姓名');
  if (idCardIdx === -1) missingCols.push('身份证号');
  if (projectNameIdx === -1) missingCols.push('项目名称');
  if (yearMonthIdx === -1) missingCols.push('工资所属月份');
  if (amountIdx === -1) missingCols.push('实发金额');

  if (missingCols.length > 0) {
    throw new ImportValidationError(`缺少必要列：${missingCols.join('、')}。当前表头：${headers.join('、')}`);
  }

  // 花名册人数已超 1000，必须分页取全量；否则后面的人会被误报"不在花名册"并自动重复建档。
  const [workersData, projectsResult] = await Promise.all([
    fetchAllRows<any>((from, to) =>
      client.from('workers').select('id, name, id_card').order('id').range(from, to)),
    (() => {
      let query = client.from('projects').select('id, name');
      if (accessibleProjectIds !== null) {
        query = query.in('id', accessibleProjectIds);
      }
      return query;
    })(),
  ]);

  if (projectsResult.error) {
    throw new Error(`查询项目列表失败：${projectsResult.error.message}`);
  }

  const allWorkers = (workersData || []) as Array<{ id: number; name: string | null; id_card: string | null }>;
  const workerProjectRelations = await getWorkerProjectRelations(
    client,
    allWorkers.map((worker) => Number(worker.id)).filter((id) => Number.isInteger(id) && id > 0),
  );
  const workersByIdCard = new Map<string, typeof allWorkers>();
  allWorkers.forEach((worker) => {
    const idCard = normalizeIdCard(worker.id_card);
    if (!idCard) return;
    const workers = workersByIdCard.get(idCard) || [];
    workers.push(worker);
    workersByIdCard.set(idCard, workers);
  });
  // 工人 id -> 归一化姓名，用于工资核算单按姓名回退匹配（如调离人员、Excel 缺身份证）
  const workerNameById = new Map<number, string>(
    allWorkers.map((w: any) => [Number(w.id), normalizeText(w.name)]),
  );
  const projectMap = new Map((projectsResult.data || []).map((project: any) => [normalizeText(project.name), project]));
  const batchDuplicateKeys = new Set<string>();
  const parsedRows: ParsedPaymentRow[] = [];
  const issues: ImportIssue[] = [];
  let dataRowCount = 0;

  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell: unknown) => !sanitize(cell))) continue;

    dataRowCount++;
    const rowNo = i + 1;
    const getCell = (idx: number) => idx >= 0 && idx < row.length ? sanitize(row[idx]) : '';
    const workerName = getCell(workerNameIdx);
    const idCard = normalizeIdCard(getCell(idCardIdx));
    const projectName = getCell(projectNameIdx);
    const rawYearMonth = getCell(yearMonthIdx);
    const yearMonth = normalizeYearMonth(rawYearMonth);
    const rawAmount = getCell(amountIdx);
    const amount = parseAmount(rawAmount);
    const paymentDate = normalizeDate(getCell(paymentDateIdx), yearMonth);
    const paymentType = getCell(paymentTypeIdx) || '月度工资';
    const payerType = normalizePayerType(getCell(payerTypeIdx));
    const remark = getCell(remarkIdx);
    let blocked = false;

    const block = (code: string, message: string) => {
      blocked = true;
      issues.push({ row: rowNo, type: 'blocked', code, message });
    };

    if (!workerName) block('missing_worker_name', '工人姓名为空，已拦截');
    if (!idCard) block('missing_id_card', '身份证号为空，已拦截');
    if (!projectName) block('missing_project_name', '项目名称为空，已拦截');
    if (!yearMonth) block('missing_year_month', '工资所属月份为空，已拦截');
    if (yearMonth && !/^\d{4}-\d{2}$/.test(yearMonth)) {
      block('invalid_year_month', `工资所属月份“${rawYearMonth}”格式错误，应为 YYYY-MM，已拦截`);
    }
    if (!rawAmount || amount <= 0) block('invalid_amount', `实发金额“${rawAmount || '空'}”无效，已拦截`);
    // 红线：公司公共项目/非项目日志 不允许出现在工资发放
    if (projectName && String(projectName).includes('公司公共项目')) {
      block('forbidden_public_log_project', '「公司公共项目/非项目日志」只允许在施工日志使用，已拦截');
    }

    const project = projectMap.get(normalizeText(projectName));
    if (projectName && !project) block('project_not_found', `项目“${projectName}”不存在，已拦截`);

    const duplicateKey = duplicatePaymentKey({ workerName, projectName, yearMonth, amount });
    if (workerName && projectName && yearMonth && amount > 0) {
      if (batchDuplicateKeys.has(duplicateKey)) {
        block('duplicate_in_file', '本次导入文件内存在重复记录（姓名+项目名称+月份+金额相同），已拦截');
      } else {
        batchDuplicateKeys.add(duplicateKey);
      }
    }

    if (blocked || !project) continue;

    const workerCandidates = workersByIdCard.get(idCard) || [];
    // 同项目任职优先；工人已退场或当前不在该项目时，仍按身份证认人（工资可能是补发）
    const worker = workerCandidates.find((candidate) =>
      workerProjectRelations.get(Number(candidate.id))?.has(Number(project.id))
    ) || workerCandidates[0];
    if (blocked) continue;

    const parsed: ParsedPaymentRow = {
      row: rowNo,
      worker_name: workerName,
      id_card: idCard,
      project_name: project.name,
      project_id: project.id,
      worker_id: worker?.id || null,
      year_month: yearMonth,
      payment_amount: amount,
      payment_date: paymentDate,
      payment_type: paymentType,
      payer_type: payerType,
      remark: remark || null,
      create_worker: !worker,
    };

    if (!worker) {
      issues.push({
        row: rowNo,
        type: 'confirm',
        code: 'worker_not_in_roster',
        message: `工人“${workerName}”不在花名册中，确认导入后将自动新增工人档案，缺失资料后续补充`,
      });
    }

    parsedRows.push(parsed);
  }

  const existingDuplicateKeys = new Set<string>();
  const projectIds = [...new Set(parsedRows.map(row => row.project_id))];
  if (projectIds.length > 0) {
    // 分页取全量：发放记录已超 1000 行，截断会漏判重复导致重复发放
    const existingPayments = await fetchAllRows<any>((from, to) =>
      client
        .from('salary_payments')
        .select('payment_amount, year_month, project_id, workers(name), projects(name)')
        .in('project_id', projectIds)
        // 不按 year_month 精确过滤：历史月份可能存成 2026-05-01，需在内存中按 YYYY-MM 比较
        .range(from, to));

    existingPayments.forEach((payment: any) => {
      existingDuplicateKeys.add(duplicatePaymentKey({
        workerName: payment.workers?.name,
        projectName: payment.projects?.name,
        yearMonth: payment.year_month,
        amount: payment.payment_amount,
      }));
    });
  }

  // 按项目+月份全量拉取工资核算单（不只局限于身份证匹配到的 worker_id），
  // 这样调离人员、Excel 缺身份证等场景也能按 项目+月份+姓名 回退匹配到历史工资单。
  const salaryProjectIds = [...new Set(parsedRows.map(row => row.project_id).filter(Boolean))];
  const salaryYearMonths = [...new Set(parsedRows.map(row => row.year_month).filter(Boolean))];
  const salaryMap = new Map<string, any>();
  // 回退索引：`项目:月份:归一化姓名` -> 工资核算单；同名多条时标记歧义
  const salaryByNameMap = new Map<string, any>();
  const ambiguousNameKeys = new Set<string>();
  const duplicateSalaryKeys = new Set<string>();
  const paidMap = new Map<number, number>();

  // 跨项目兜底索引：工人 + 月份 → 工资行（工人调离后补发原项目工资）
  const salaryByWorkerMonth = new Map<string, any>();

  if (salaryProjectIds.length > 0 && salaryYearMonths.length > 0) {
    // 分页取全量：工资单已超 1000 行
    const salaries = await fetchAllRows<any>((from, to) =>
      client
        .from('worker_salaries')
        .select('id, worker_id, project_id, year_month, net_pay')
        .in('project_id', salaryProjectIds)
        .range(from, to));

    const wantedMonths = new Set(salaryYearMonths.map((m: string) => String(m).slice(0, 7)));
    salaries.forEach((salary: any) => {
      if (!wantedMonths.has(String(salary.year_month || '').slice(0, 7))) return;
      const monthKey = String(salary.year_month || '').slice(0, 7);
      const idKey = `${salary.worker_id}:${salary.project_id}:${monthKey}`;
      if (salaryMap.has(idKey)) duplicateSalaryKeys.add(idKey);
      salaryMap.set(idKey, salary);

      const workerName = workerNameById.get(Number(salary.worker_id)) || '';
      if (workerName) {
        const nameKey = `${salary.project_id}:${monthKey}:${workerName}`;
        if (salaryByNameMap.has(nameKey)) ambiguousNameKeys.add(nameKey);
        salaryByNameMap.set(nameKey, salary);
      }
    });

    // 跨项目兜底索引：工人 + 月份 → 工资行（工人调离后补发原项目工资）
    const workerIdsForSalary = Array.from(new Set(parsedRows.map((row) => row.worker_id).filter(Boolean))) as number[];
    for (let i = 0; i < workerIdsForSalary.length; i += 200) {
      const chunk = workerIdsForSalary.slice(i, i + 200);
      const workerSalaries = await fetchAllRows<any>((from, to) =>
        client
          .from('worker_salaries')
          .select('id, worker_id, project_id, year_month, net_pay')
          .in('worker_id', chunk)
          .range(from, to));
      workerSalaries.forEach((salary: any) => {
        const monthKey = String(salary.year_month || '').slice(0, 7);
        salaryByWorkerMonth.set(`${salary.worker_id}:${monthKey}`, salary);
      });
    }

    const salaryIds = salaries.map((salary: any) => salary.id);
    if (salaryIds.length > 0) {
      // 分段 IN + 分页，避免已发金额少算
      for (let i = 0; i < salaryIds.length; i += 200) {
        const chunk = salaryIds.slice(i, i + 200);
        const existingSalaryPayments = await fetchAllRows<any>((from, to) =>
          client
            .from('salary_payments')
            .select('salary_id, payment_amount')
            .in('salary_id', chunk)
            .range(from, to));
        existingSalaryPayments.forEach((payment: any) => {
          if (!payment.salary_id) return;
          paidMap.set(payment.salary_id, (paidMap.get(payment.salary_id) || 0) + parseAmount(payment.payment_amount));
        });
      }
    }
  }

  const importPaidMap = new Map<number, number>();
  const nameMatchedRows = new Set<number>();
  const readyRows = parsedRows.filter(row => {
    const duplicateKey = duplicatePaymentKey({
      workerName: row.worker_name,
      projectName: row.project_name,
      yearMonth: row.year_month,
      amount: row.payment_amount,
    });

    if (existingDuplicateKeys.has(duplicateKey)) {
      issues.push({
        row: row.row,
        type: 'blocked',
        code: 'duplicate_existing',
        message: '系统中已存在相同工资发放记录（姓名+项目名称+月份+金额相同），已拦截',
      });
      return false;
    }

    // 1) 精确匹配：工人(身份证) + 项目 + 月份
    let salary = row.worker_id
      ? salaryMap.get(`${row.worker_id}:${row.project_id}:${row.year_month}`)
      : null;

    // 2) 回退匹配：项目 + 月份 + 姓名。
    //    覆盖工人已调离（档案不在当前项目）、Excel 缺身份证/识别到空档案等场景，
    //    确保“某月在某项目有工资”的人员，导入该项目当月发放时能匹配到对应工资单。
    if (!salary) {
      const nameKey = `${row.project_id}:${row.year_month}:${normalizeText(row.worker_name)}`;
      if (ambiguousNameKeys.has(nameKey)) {
        issues.push({
          row: row.row,
          type: 'blocked',
          code: 'duplicate_salary',
          message: `当前项目该月份存在多名“${row.worker_name}”的工资核算单，无法按姓名匹配，请补充身份证号后重试`,
        });
        return false;
      }
      const fallback = salaryByNameMap.get(nameKey);
      if (fallback) {
        salary = fallback;
        // 以工资单上的工人为准，避免把发放记录挂到空档案或误建工人
        if (row.worker_id !== fallback.worker_id) {
          // 原本未识别到有效工人（缺身份证/命中空档案），按姓名匹配到了老工人
          nameMatchedRows.add(row.row);
          row.worker_id = fallback.worker_id;
          row.create_worker = false;
        }
        // 工人调离/退场后补发工资是正常业务：按姓名+项目+月份匹配到即视为正常，不再标记“需确认”。
        // 仅当同一项目同月存在多个同名工人时才拦截（见上方 ambiguousNameKeys）。
      }
    } else if (duplicateSalaryKeys.has(`${row.worker_id}:${row.project_id}:${row.year_month}`)) {
      issues.push({
        row: row.row,
        type: 'blocked',
        code: 'duplicate_salary',
        message: '该工人在当前项目、当前月份存在多张工资核算单，请先处理重复工资记录',
      });
      return false;
    }

    // 3) 兜底：按「工人 + 月份」跨项目匹配（工人在 A 项目有工资、但已调离到 B 项目）
    if (!salary && row.worker_id) {
      const cross = salaryByWorkerMonth.get(`${row.worker_id}:${row.year_month}`);
      if (cross) {
        salary = cross;
        // 发放跟随工资所属项目，保证账目一致
        row.project_id = Number(cross.project_id);
      }
    }

    if (!salary) {
      issues.push({
        row: row.row,
        type: 'confirm',
        code: 'salary_not_found',
        message: '该人员当月无工资核算记录，请核实；确认后仍可继续导入并特别标注',
      });
      row.salary_id = null;
      return true;
    }

    row.salary_id = salary.id;
    const alreadyPaid = paidMap.get(salary.id) || 0;
    const importingPaid = importPaidMap.get(salary.id) || 0;
    const netPay = parseAmount(salary.net_pay);

    if (Math.round((alreadyPaid + importingPaid + row.payment_amount - netPay) * 100) / 100 > SALARY_PAYMENT_TOLERANCE) {
      issues.push({
        row: row.row,
        type: 'warning',
        code: 'amount_exceeds_salary',
        message: `发放金额可能超过工资核算实发金额：实发 ${netPay}，已发 ${alreadyPaid}，本批已排 ${importingPaid}，本次 ${row.payment_amount}`,
      });
    }

    importPaidMap.set(salary.id, importingPaid + row.payment_amount);
    return true;
  });

  // 按姓名回退匹配到老工人的行，剔除早先“不在花名册”的误报（实际已定位到工人）
  const finalIssues = nameMatchedRows.size > 0
    ? issues.filter(issue => !(nameMatchedRows.has(issue.row) && issue.code === 'worker_not_in_roster'))
    : issues;

  return {
    readyRows,
    issues: finalIssues,
    summary: {
      totalRows: dataRowCount,
      importable: readyRows.length,
      blocked: issues.filter(issue => issue.type === 'blocked').length,
      confirm: issues.filter(issue => issue.type === 'confirm').length,
      warning: issues.filter(issue => issue.type === 'warning').length,
      missingRoster: issues.filter(issue => issue.code === 'worker_not_in_roster').length,
      missingSalary: issues.filter(issue => issue.code === 'salary_not_found').length,
    },
  };
}

async function validateConfirmRows(
  rows: unknown,
  client: ReturnType<typeof getSupabaseClient>,
  accessibleProjectIds: number[] | null,
) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ImportValidationError('没有可导入的工资发放数据');
  }
  if (rows.length > 1000) {
    throw new ImportValidationError('单次最多确认导入1000条工资发放记录');
  }

  const normalizedRows = (rows as Array<Record<string, unknown>>).map((raw, index): ParsedPaymentRow => {
    const projectId = parsePositiveId(raw.project_id);
    const workerId = raw.worker_id == null || raw.worker_id === '' ? null : parsePositiveId(raw.worker_id);
    const salaryId = raw.salary_id == null || raw.salary_id === '' ? null : parsePositiveId(raw.salary_id);
    const yearMonth = normalizeYearMonth(raw.year_month);
    const paymentAmount = parseAmount(raw.payment_amount);
    const paymentDate = String(raw.payment_date || '').trim();

    if (!projectId) {
      throw new ImportValidationError(`第${index + 1}行项目ID无效`);
    }
    if (raw.worker_id != null && raw.worker_id !== '' && !workerId) {
      throw new ImportValidationError(`第${index + 1}行工人ID无效`);
    }
    if (raw.salary_id != null && raw.salary_id !== '' && !salaryId) {
      throw new ImportValidationError(`第${index + 1}行工资核算单ID无效`);
    }
    if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) {
      throw new ImportValidationError(`第${index + 1}行工资所属月份格式错误，应为 YYYY-MM`);
    }
    if (paymentAmount <= 0) {
      throw new ImportValidationError(`第${index + 1}行发放金额必须大于0`);
    }
    if (!paymentDate) {
      throw new ImportValidationError(`第${index + 1}行发放日期为空`);
    }

    return {
      row: parsePositiveId(raw.row) || index + 1,
      worker_name: String(raw.worker_name || '').trim(),
      id_card: normalizeIdCard(String(raw.id_card || '')),
      project_name: String(raw.project_name || '').trim(),
      project_id: projectId,
      worker_id: workerId,
      salary_id: salaryId,
      year_month: yearMonth,
      payment_amount: paymentAmount,
      payment_date: paymentDate,
      payment_type: String(raw.payment_type || '月度工资').trim() || '月度工资',
      payer_type: normalizePayerType(raw.payer_type),
      remark: raw.remark == null ? null : String(raw.remark).trim() || null,
      create_worker: raw.create_worker === true && !workerId,
    };
  });

  const projectIds = [...new Set(normalizedRows.map((row) => row.project_id))];
  if (
    accessibleProjectIds !== null &&
    normalizedRows.some((row) => !accessibleProjectIds.includes(row.project_id))
  ) {
    throw new ImportValidationError('导入数据包含当前账号无权访问的项目，批量导入已取消', 403);
  }

  const { data: projects, error: projectsError } = await client
    .from('projects')
    .select('id, name')
    .in('id', projectIds);
  if (projectsError) {
    throw new Error(`查询项目列表失败：${projectsError.message}`);
  }

  const projectMap = new Map((projects || []).map((project: any) => [Number(project.id), project]));
  normalizedRows.forEach((row) => {
    const project = projectMap.get(row.project_id);
    if (!project) {
      throw new ImportValidationError(`项目ID ${row.project_id} 不存在`, 404);
    }
    row.project_name = String(project.name || row.project_name || '');
  });

  const workerIds = [...new Set(
    normalizedRows
      .map((row) => row.worker_id)
      .filter((id): id is number => id !== null),
  )];
  const workers = workerIds.length > 0
    ? await client.from('workers').select('id, name, id_card, project_id').in('id', workerIds)
    : { data: [], error: null };

  if (workers.error) {
    throw new Error(`查询工人档案失败：${workers.error.message}`);
  }

  const workerMap = new Map((workers.data || []).map((worker: any) => [Number(worker.id), worker]));
  const relations = await getWorkerProjectRelations(client, workerIds);

  for (const row of normalizedRows) {
    if (!row.worker_id) {
      if (!row.create_worker || !row.worker_name || !row.id_card) {
        throw new ImportValidationError(`第${row.row}行缺少可确认的工人信息`);
      }
      continue;
    }

    const worker = workerMap.get(row.worker_id);
    if (!worker) {
      throw new ImportValidationError(`第${row.row}行工人不存在，批量导入已取消`, 404);
    }
    row.worker_name = String(worker.name || row.worker_name || '').trim();
    // 工人调离/退场后补发原项目工资属正常业务：只要该月在该项目有工资核算单即放行
    if (!relations.get(row.worker_id)?.has(row.project_id) && !row.salary_id) {
      throw new ImportValidationError(`第${row.row}行工人与工资所属项目不匹配，批量导入已取消`);
    }
  }

  const newWorkerIdCards = [...new Set(
    normalizedRows
      .filter((row) => !row.worker_id && row.create_worker)
      .map((row) => row.id_card)
      .filter(Boolean),
  )];
  if (newWorkerIdCards.length > 0) {
    const { data: existingWorkers, error: existingWorkersError } = await client
      .from('workers')
      .select('id, id_card')
      .in('id_card', newWorkerIdCards);
    if (existingWorkersError) {
      throw new Error(`检查工人身份证号失败：${existingWorkersError.message}`);
    }
    if ((existingWorkers || []).length > 0) {
      throw new ImportValidationError('确认数据时发现身份证号已存在，请重新上传并预览后再导入', 409);
    }
  }

  const salaryIds = [...new Set(
    normalizedRows
      .map((row) => row.salary_id)
      .filter((id): id is number => id !== null),
  )];
  if (salaryIds.length > 0) {
    const { data: salaryRows, error: salaryError } = await client
      .from('worker_salaries')
      .select('id, worker_id, project_id, year_month')
      .in('id', salaryIds);
    if (salaryError) {
      throw new Error(`查询工资核算单失败：${salaryError.message}`);
    }

    const salaryMap = new Map((salaryRows || []).map((salary: any) => [Number(salary.id), salary]));
    for (const row of normalizedRows) {
      if (!row.salary_id) continue;
      const salary = salaryMap.get(row.salary_id);
      if (!salary) {
        throw new ImportValidationError(`第${row.row}行工资核算单不存在，批量导入已取消`, 404);
      }
      if (
        Number(salary.worker_id) !== Number(row.worker_id) ||
        Number(salary.project_id) !== row.project_id ||
        String(salary.year_month || '').trim().replace(/\//g, '-').slice(0, 7) !== row.year_month
      ) {
        throw new ImportValidationError(`第${row.row}行工资发放信息与工资核算单不一致，批量导入已取消`);
      }
    }
  }

  return normalizedRows;
}

async function ensureMissingWorkers(
  rows: ParsedPaymentRow[],
  client: ReturnType<typeof getSupabaseClient>,
) {
  const missingRows = rows.filter(row => row.create_worker && !row.worker_id);
  if (missingRows.length === 0) return rows;

  const uniqueRows = new Map<string, ParsedPaymentRow>();
  missingRows.forEach(row => {
    if (!uniqueRows.has(row.id_card)) uniqueRows.set(row.id_card, row);
  });

  const insertRows = Array.from(uniqueRows.values()).map(row => ({
    name: row.worker_name,
    id_card: row.id_card,
    project_id: row.project_id,
    status: 'in_service',
    remark: `工资发放导入时自动创建，来源行号：${row.row}`,
  }));

  const { data, error } = await insertWithSequenceFix('workers', insertRows, client);
  if (error) throw new Error(`自动新增工人档案失败：${error.message}`);

  const createdWorkers = Array.isArray(data) ? data : (data ? [data] : []);
  const workerMap = new Map(createdWorkers.map((worker: any) => [normalizeIdCard(worker.id_card), worker]));

  for (const worker of createdWorkers) {
    if (worker.project_id && worker.id) {
      await syncWorkerProjectAssignment(client, {
        workerId: worker.id,
        projectId: worker.project_id,
        startDate: null,
      });
    }
    // 自动创建的工人也要接入 persons 人员主档，否则会脱离人员统一台账、
    // 后续按身份证号合并/统计时出现"同人不同档"。
    try {
      await ensureWorkerPerson(client, worker);
    } catch (personError) {
      console.error('[Worker Payments Batch] ensureWorkerPerson failed:', personError);
    }
  }

  return rows.map(row => {
    if (!row.worker_id && row.create_worker) {
      const worker = workerMap.get(row.id_card);
      if (!worker?.id) throw new Error(`自动新增工人档案后未能匹配身份证号：${row.id_card}`);
      return { ...row, worker_id: worker.id };
    }
    return row;
  });
}

async function confirmImport(
  rows: unknown,
  request: NextRequest,
  client: ReturnType<typeof getSupabaseClient>,
  accessibleProjectIds: number[] | null,
) {
  const validatedRows = await validateConfirmRows(rows, client, accessibleProjectIds);
  const rowsWithWorkers = await ensureMissingWorkers(validatedRows, client);
  const finalRows = await validateConfirmRows(rowsWithWorkers, client, accessibleProjectIds);

  const existingBusinessKeys = new Set<string>();
  const existingIdentityKeys = new Set<string>();
  const projectIds = [...new Set(finalRows.map((row) => row.project_id))];
  // 按项目分页取全量，月份在内存中按 YYYY-MM 归一比较：
  // 既能查全超过 1000 条的发放记录，也能识别历史上存成 2026-05-01 的同一月份记录。
  const existingPayments = projectIds.length > 0
    ? await fetchAllRows<any>((from, to) =>
        client
          .from('salary_payments')
          .select('worker_id, project_id, year_month, payment_amount, workers(name), projects(name)')
          .in('project_id', projectIds)
          .order('id')
          .range(from, to))
    : [];

  (existingPayments || []).forEach((payment: any) => {
    existingIdentityKeys.add(
      `${Number(payment.worker_id)}:${Number(payment.project_id)}:${normalizeText(payment.year_month).replace(/\//g, '-').slice(0, 7)}:${parseAmount(payment.payment_amount).toFixed(2)}`,
    );

    const workerName = normalizeText(payment.workers?.name);
    const projectName = normalizeText(payment.projects?.name);
    if (workerName && projectName) {
      existingBusinessKeys.add(duplicatePaymentKey({
        workerName,
        projectName,
        yearMonth: payment.year_month,
        amount: payment.payment_amount,
      }));
    }
  });

  const importedBusinessKeys = new Set<string>();
  const importedIdentityKeys = new Set<string>();
  for (const row of finalRows) {
    const identityKey = `${Number(row.worker_id)}:${row.project_id}:${row.year_month}:${row.payment_amount.toFixed(2)}`;
    const businessKey = duplicatePaymentKey({
      workerName: row.worker_name,
      projectName: row.project_name,
      yearMonth: row.year_month,
      amount: row.payment_amount,
    });
    const hasBusinessIdentity = Boolean(normalizeText(row.worker_name) && normalizeText(row.project_name));

    if (
      existingIdentityKeys.has(identityKey) ||
      importedIdentityKeys.has(identityKey) ||
      (hasBusinessIdentity && (
        existingBusinessKeys.has(businessKey) ||
        importedBusinessKeys.has(businessKey)
      ))
    ) {
      throw new ImportValidationError(`第${row.row}行工资发放记录已存在，批量导入已取消`, 409);
    }
    importedIdentityKeys.add(identityKey);
    if (hasBusinessIdentity) importedBusinessKeys.add(businessKey);
  }

  const insertRows = finalRows.map(row => ({
    salary_id: row.salary_id || null,
    worker_id: row.worker_id,
    project_id: row.project_id,
    year_month: row.year_month,
    payment_amount: row.payment_amount,
    payment_date: row.payment_date,
    payment_type: row.payment_type || '月度工资',
    payer_type: row.payer_type || '公司支付',
    remark: [
      row.remark || '',
      row.create_worker ? '导入时自动新增工人档案' : '',
      !row.salary_id ? '未匹配到当月工资核算记录，人工确认导入' : '',
    ].filter(Boolean).join('；') || null,
  }));

  const { data, error } = await insertWithSequenceFix('salary_payments', insertRows, client);
  if (error) {
    return NextResponse.json({ error: `批量导入失败：${error.message}` }, { status: 500 });
  }

  invalidateAggregationCache();

  const affectedSalaryIds = [...new Set(insertRows.map(row => row.salary_id).filter(Boolean))];
  for (const salaryId of affectedSalaryIds) {
    await syncSalaryPaymentStatus(Number(salaryId));
  }

  await auditLog({
    operationType: 'create',
    resourceType: 'salary_payment',
    resourceId: 0,
    details: {
      action: 'batch_import_confirmed',
      count: data?.length || 0,
      autoCreatedWorkers: finalRows.filter(row => row.create_worker).length,
      unmatchedSalary: finalRows.filter(row => !row.salary_id).length,
    },
    request,
  });

  if ((data?.length || 0) > 0) {
    const importedYearMonths = [...new Set(finalRows.map(row => row.year_month).filter(Boolean))];
    const importedProjects = [...new Set(finalRows.map(row => row.project_name).filter(Boolean))].slice(0, 5);
    const autoCreatedWorkers = finalRows.filter(row => row.create_worker).length;
    const unmatchedSalary = finalRows.filter(row => !row.salary_id).length;
    const totalPaymentAmount = finalRows.reduce((sum, row) => sum + parseAmount(row.payment_amount), 0);
    await pushBusinessNotification({
      type: 'new_worker_payment',
      title: '批量导入工资发放',
      content: `批量导入工资发放记录，成功导入 ${data?.length || 0} 条`,
      severity: autoCreatedWorkers > 0 || unmatchedSalary > 0 ? 'warning' : 'info',
      relatedType: 'salary_payment_batch',
      metadata: {
        count: data?.length || 0,
        autoCreatedWorkers,
        unmatchedSalary,
        yearMonth: importedYearMonths.join('、'),
        projectName: importedProjects.join('、'),
        paymentAmount: totalPaymentAmount,
        amount: totalPaymentAmount,
        businessSummary: `批量导入工资发放 ${data?.length || 0} 条，涉及月份 ${importedYearMonths.join('、') || '-'}，合计 ¥${totalPaymentAmount.toLocaleString()}${autoCreatedWorkers ? `，自动新增工人 ${autoCreatedWorkers} 人` : ''}${unmatchedSalary ? `，未匹配工资 ${unmatchedSalary} 条` : ''}`,
      },
    });
  }

  return NextResponse.json({
    success: true,
    count: data?.length || 0,
    autoCreatedWorkers: finalRows.filter(row => row.create_worker).length,
    unmatchedSalary: finalRows.filter(row => !row.salary_id).length,
  });
}

export async function GET() {
  try {
    const XLSX = require('xlsx');
    const headers = ['工人姓名', '身份证号', '项目名称', '工资所属月份', '实发金额', '付款主体', '付款方式', '付款日期', '备注'];
    const sampleRow1 = ['张三', '110101199001010011', '测试项目', '2025-01', 5000, '公司支付', '银行转账', '2025-05-15', '发放1月份工资'];
    const sampleRow2 = ['李四', '110101199002020022', '测试项目', '2025-01', 3000, '甲方代付', '现金', '', '付款日期可空，默认取工资月份15日'];
    const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow1, sampleRow2]);
    ws['!cols'] = [
      { wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 14 },
      { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 28 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '工资发放导入');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent('工资发放导入模板.xlsx'),
      },
    });
  } catch (error: any) {
    console.error('[Worker Payments Batch Template] Error:', error);
    return NextResponse.json({ error: '生成模板失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiWritePermission(request);
    if (!auth.ok) return auth.response;

    const client = getSupabaseClient();
    const accessibleProjectIds = await getAccessibleProjectIds(client, auth.user);
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File;
    // 防御：限制导入文件大小与类型，避免超大文件/非 Excel 拖垮服务
    const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024;
    if (file && file.size > MAX_IMPORT_FILE_BYTES) {
      return NextResponse.json({ error: '导入文件不能超过 20MB' }, { status: 400 });
    }
    if (file && !/\.(xlsx|xls|csv)$/i.test(file.name)) {
      return NextResponse.json({ error: '只支持 Excel（.xlsx/.xls）或 CSV 文件' }, { status: 400 });
    }
      if (!file) return NextResponse.json({ error: '请上传文件' }, { status: 400 });

      const rows = await readRowsFromFile(file);
      const preview = await analyzeRows(rows, client, accessibleProjectIds);
      return NextResponse.json({
        mode: 'preview',
        needsConfirmation: preview.readyRows.length > 0,
        ...preview,
      });
    }

    const body = await request.json();
    if (body?.mode === 'confirm') {
      try {
        return await confirmImport(body.rows || [], request, client, accessibleProjectIds);
      } catch (confirmError: any) {
        console.error('[Worker Payments Batch] Confirm failed:', confirmError);
        return NextResponse.json(
          { error: `确认导入失败：${confirmError?.message || '未知错误'}` },
          { status: confirmError instanceof ImportValidationError ? confirmError.status : 500 },
        );
      }
    }

    return NextResponse.json({ error: '无效的导入请求' }, { status: 400 });
  } catch (error: any) {
    console.error('[Worker Payments Batch] API Error:', error);
    const status = error instanceof ImportValidationError
      ? error.status
      : 500;
    return NextResponse.json(
      { error: error.message || '批量导入失败' },
      { status }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireApiWritePermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const ids = normalizeIdList(body?.ids);

    if (!ids) {
      return NextResponse.json(
        { error: '请提供有效的工资发放记录ID，且单次最多删除500条' },
        { status: 400 },
      );
    }

    const client = getSupabaseClient();
    const { data: existingRows, error: fetchError } = await client
      .from('salary_payments')
      .select('id, salary_id, worker_id, project_id')
      .in('id', ids);

    if (fetchError) {
      throw new Error(`查询工资发放记录失败：${fetchError.message}`);
    }

    if (!existingRows || existingRows.length !== ids.length) {
      const existingIds = new Set((existingRows || []).map((row: any) => Number(row.id)));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      return NextResponse.json({
        error: `部分工资发放记录不存在，批量删除已取消：${missingIds.join('、')}`,
      }, { status: 404 });
    }

    const accessibleProjectIds = await getAccessibleProjectIds(client, auth.user);
    if (
      accessibleProjectIds !== null &&
      existingRows.some((row: any) => !accessibleProjectIds.includes(Number(row.project_id)))
    ) {
      return NextResponse.json(
        { error: '所选记录中包含无权删除的项目数据，批量删除已取消' },
        { status: 403 },
      );
    }

    const { error } = await client
      .from('salary_payments')
      .delete()
      .in('id', ids);

    if (error) {
      throw new Error(`批量删除失败：${error.message}`);
    }

    await auditLog({
      operationType: 'delete',
      resourceType: 'salary_payment',
      resourceId: 0,
      details: { action: 'batch_delete', count: ids.length, ids },
      request,
    });

    const { syncAllSalaryPaymentStatus } = await import('@/lib/business-logic');
    await syncAllSalaryPaymentStatus();
    invalidateAggregationCache();

    return NextResponse.json({ success: true, count: ids.length });
  } catch (error: any) {
    console.error('[Worker Payments Batch DELETE] Error:', error);
    return NextResponse.json(
      { error: error.message || '批量删除失败' },
      { status: 500 }
    );
  }
}
