import { NextRequest, NextResponse } from 'next/server';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { auditLog, insertWithSequenceFix } from '@/lib/audit-log';
import { pushBusinessNotification } from '@/lib/business-notification';
import { syncAllSalaryPaymentStatus } from '@/lib/business-logic';
import { requireApiWritePermission } from '@/lib/api-auth';
import { syncLivingAllowancesToSalary } from '@/lib/living-allowance';
import { getAccessibleProjectIds } from '@/lib/api-project-access';
import { getWorkerProjectRelations } from '@/lib/worker-project-access';
import * as XLSX from 'xlsx';

// 将各种日期格式统一为 YYYY-MM
function normalizeYearMonth(value: any): string {
  if (value === null || value === undefined || value === '') return '';

  const str = String(value).trim();

  // 已经是标准格式 YYYY-MM
  if (/^\d{4}-\d{2}$/.test(str)) return str;

  // YYYY-MM-DD 格式，截取年月
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str.substring(0, 7);

  // YYYY/M/D 或 YYYY/MM/DD 格式
  const slashDateMatch = str.match(/^(\d{4})\/(\d{1,2})(?:\/\d{1,2})?$/);
  if (slashDateMatch) {
    return `${slashDateMatch[1]}-${slashDateMatch[2].padStart(2, '0')}`;
  }

  // M/D/YYYY 美式格式
  const usDateMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usDateMatch) {
    return `${usDateMatch[3]}-${usDateMatch[1].padStart(2, '0')}`;
  }

  // 中文格式 2026年3月
  const chineseMatch = str.match(/^(\d{4})年(\d{1,2})月?$/);
  if (chineseMatch) {
    return `${chineseMatch[1]}-${chineseMatch[2].padStart(2, '0')}`;
  }

  // Excel 英文缩写 Mar-26
  const monthMap: Record<string, string> = {
    'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04',
    'may': '05', 'jun': '06', 'jul': '07', 'aug': '08',
    'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12',
  };
  const shortMatch = str.match(/^([a-zA-Z]{3})-(\d{2})$/);
  if (shortMatch) {
    const month = monthMap[shortMatch[1].toLowerCase()];
    if (month) return `20${shortMatch[2]}-${month}`;
  }
  const longMatch = str.match(/^([a-zA-Z]+)-(\d{4})$/);
  if (longMatch) {
    const month = monthMap[longMatch[1].toLowerCase().substring(0, 3)];
    if (month) return `${longMatch[2]}-${month}`;
  }

  // Excel 日期序列号（数字类型）
  const num = Number(value);
  if (!isNaN(num) && num > 10000 && num < 100000) {
    // Excel 日期序列号转日期
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + num * 86400000);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  // 无法识别，原样返回
  console.warn(`[Salaries Batch] 未识别的年月格式: "${str}"`);
  return str;
}

// 解析单元格值
function getCellValue(row: any[], index: number): any {
  if (index >= row.length) return '';
  const val = row[index];
  return val !== null && val !== undefined ? val : '';
}

type ImportIssueType = 'error' | 'warning' | 'skipped';

type ImportIssue = {
  row: number;
  type: ImportIssueType;
  workerName?: string;
  projectName?: string;
  yearMonth?: string;
  reason: string;
};

function parsePositiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

// GET: 下载导入模板
export async function GET() {
  try {
    const XLSXModule = await import('xlsx');
    const data = [
      ['工人姓名', '身份证号（选填）', '项目名称', '年月', '工时', '工价', '包活工资', '个税', '借支', '劳保', '罚款', '备注'],
      ['张三', '', '示例项目', '2026-01', 200, 35, 0, 0, 0, 45, 0, '1月份工资'],
    ];
    const ws = XLSXModule.utils.aoa_to_sheet(data);
    // 设置列宽
    ws['!cols'] = [
      { wch: 10 }, { wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 6 }, { wch: 6 },
      { wch: 8 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 12 },
    ];
    const wb = XLSXModule.utils.book_new();
    XLSXModule.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buffer = XLSXModule.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': "attachment; filename*=UTF-8''%E6%9C%88%E5%BA%A6%E5%B7%A5%E8%B5%84%E5%AF%BC%E5%85%A5%E6%A8%A1%E6%9D%BF.xlsx",
      },
    });
  } catch (error: any) {
    console.error('[Salaries Batch] Template download error:', error);
    return NextResponse.json({ error: '生成模板失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiWritePermission(request);
    if (!auth.ok) return auth.response;

    const contentType = request.headers.get('content-type') || '';
    const client = getSupabaseClient();

    const accessibleProjectIds = await getAccessibleProjectIds(client, auth.user);
    const isSuperAdmin = accessibleProjectIds === null;
    if (!isSuperAdmin && accessibleProjectIds.length === 0) {
      return NextResponse.json({ error: '当前账号没有可导入工资的项目权限' }, { status: 403 });
    }

    // 匹配必须基于完整花名册：
    // 1) 分页取全量（花名册已超 1000 人，截断会让后面的人被误报"不在花名册"）；
    // 2) 不再按 workers.project_id 过滤——"未分配项目"的在册工人同样要被识别出来并给出明确提示，
    //    而不是被当成查无此人。真正能否写入由后面的项目权限 + 项目归属关系校验决定，
    //    返回结果里也不会泄露其它项目的工人资料。
    let workersData: any[] = [];
    try {
      workersData = await fetchAllRows<any>((from, to) =>
        client.from('workers').select('id, name, project_id, id_card, status').order('id').range(from, to));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`查询工人档案失败: ${message}`);
    }

    let projectsQuery = client.from('projects').select('id, name');
    if (!isSuperAdmin) {
      projectsQuery = projectsQuery.in('id', accessibleProjectIds);
    }
    const { data: projectsData, error: projectsError } = await projectsQuery;
    if (projectsError) {
      throw new Error(`查询项目列表失败: ${projectsError.message}`);
    }

    const workersList = workersData || [];
    const projectsList = projectsData || [];
    const workerProjectRelations = await getWorkerProjectRelations(
      client,
      workersList.map((worker: any) => Number(worker.id)).filter((id: number) => Number.isInteger(id) && id > 0),
    );
    const isAccessibleProject = (projectId: unknown) => {
      const parsedProjectId = parsePositiveId(projectId);
      return parsedProjectId !== null && (isSuperAdmin || accessibleProjectIds.includes(parsedProjectId));
    };

    const recordsToInsert: any[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    const issues: ImportIssue[] = [];
    const notInRoster: { row: number; name: string; projectName?: string; yearMonth?: string; reason?: string }[] = [];
    const notFoundProjects: string[] = [];
    const importedYearMonths: Set<string> = new Set();
    let totalRows = 0;
    let headerRowIndex = 0;
    let totalDataRows = 0;
    let skippedEmpty = 0;
    let skippedNoName = 0;

    const addIssue = (issue: ImportIssue) => {
      issues.push(issue);
    };

    const normalizeIdCard = (value: any): string => String(value || '').replace(/\s/g, '').trim().toUpperCase();

    // ========== 文件上传模式 ==========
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
      if (!file) {
        return NextResponse.json({ error: '请上传文件' }, { status: 400 });
      }

      const fileName = file.name.toLowerCase();
      let rows: any[][] = [];

      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        // Excel 文件解析
        const arrayBuffer = await file.arrayBuffer();
        const wb = XLSX.read(arrayBuffer, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      } else if (fileName.endsWith('.csv')) {
        // CSV 文件解析
        const arrayBuffer = await file.arrayBuffer();
        let uint8 = new Uint8Array(arrayBuffer);
        // 跳过 BOM
        if (uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF) {
          uint8 = uint8.slice(3);
        }
        const text = new TextDecoder('utf-8').decode(uint8);
        const lines = text.split(/\r?\n/).filter(line => line.trim());
        for (let i = 0; i < lines.length; i++) {
          const cells: string[] = [];
          let current = '';
          let inQuotes = false;
          for (const ch of lines[i]) {
            if (ch === '"') { inQuotes = !inQuotes; }
            else if (ch === ',' && !inQuotes) { cells.push(current.trim()); current = ''; }
            else { current += ch; }
          }
          cells.push(current.trim());
          rows.push(cells);
        }
      } else {
        return NextResponse.json({ error: '请上传 Excel 文件（.xlsx, .xls）或 CSV 文件' }, { status: 400 });
      }

      totalRows = rows.length;
      if (rows.length < 2) {
        return NextResponse.json({ error: '文件内容为空或格式不正确' }, { status: 400 });
      }

      // 查找列索引
      // 清洗字符串：去除隐藏字符（零宽空格、BOM、不间断空格等）
      const sanitize = (s: string): string => {
        if (!s) return '';
        return String(s)
          .replace(/[\u200B\u200C\u200D\uFEFF\u00A0\u2028\u2029\u202F\u205F\u3000]/g, '')
          .trim();
      };

      // 自动检测表头行：扫描前5行，找到包含"工人姓名"或"姓名"等关键词的行
      const nameKeywords = ['工人姓名', '姓名', '员工姓名', '工人', '员工'];
      let header: string[] = [];

      for (let r = 0; r < Math.min(5, rows.length); r++) {
        const sanitized = rows[r].map((h: any) => sanitize(String(h || '')));
        const hasNameCol = sanitized.some((h: string) =>
          nameKeywords.some(k => h.includes(k) || k.includes(h))
        );
        if (hasNameCol) {
          headerRowIndex = r;
          header = sanitized;
          break;
        }
        // 如果第一行没匹配到，先记录下来继续找
        if (r === 0) {
          header = sanitized;
          headerRowIndex = 0;
        }
      }

      console.log('[Salaries Batch] Detected header row index:', headerRowIndex);
      console.log('[Salaries Batch] Raw row[' + headerRowIndex + ']:', JSON.stringify(rows[headerRowIndex]));
      console.log('[Salaries Batch] Sanitized headers:', JSON.stringify(header));
      console.log('[Salaries Batch] Total rows:', rows.length);

      // 提取纯中文字符（用于兜底匹配）
      const stripToChinese = (s: string): string => s.replace(/[^\u4e00-\u9fff]/g, '');

      const findIndex = (names: string[]) => {
        // 第一轮：标准匹配（includes 双向）
        for (const name of names) {
          const idx = header.findIndex(h => h.includes(name) || name.includes(h));
          if (idx >= 0) return idx;
        }
        // 第二轮：纯中文匹配（去除所有非中文字符后比较）
        for (const name of names) {
          const pureName = stripToChinese(name);
          const idx = header.findIndex(h => {
            const pureH = stripToChinese(h);
            return pureH.includes(pureName) || pureName.includes(pureH);
          });
          if (idx >= 0) return idx;
        }
        return -1;
      };

      const workerNameIdx = findIndex(['工人姓名', '姓名', '员工姓名', '工人', '员工']);
      const idCardIdx = findIndex(['身份证号', '身份证号码', '身份证', '证件号码']);
      const projectNameIdx = findIndex(['项目名称', '所属项目', '项目']);
      const yearMonthIdx = findIndex(['年月', '工资月份', '所属月份', '月份']);
      const workHoursIdx = findIndex(['工时', '工作小时', '出勤天数', '天数']);
      const hourlyRateIdx = findIndex(['工价', '时薪', '单价', '日薪']);
      const contractPayIdx = findIndex(['包活工资', '包工工资', '包活', '计件工资']);
      const incomeTaxIdx = findIndex(['个税', '个人所得税', '所得税']);
      const advancePayIdx = findIndex(['借支', '预支', '预支款', '借款']);
      const laborInsIdx = findIndex(['劳保', '劳保费', '社保']);
      const fineIdx = findIndex(['罚款', '扣款', '罚款扣款']);
      const remarkIdx = findIndex(['备注', '说明', '备注说明']);

      // 必填列检查
      const missingCols: string[] = [];
      if (workerNameIdx < 0) missingCols.push('工人姓名');
      if (yearMonthIdx < 0) missingCols.push('年月');
      if (missingCols.length > 0) {
        // 输出每个表头的 hex 编码，帮助排查隐藏字符
        const headerDebug = header.map((h: string) => {
          const hex = Array.from(h).map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join(' ');
          return `"${h}" [${hex}]`;
        }).join(', ');
        console.error('[Salaries Batch] Header match failed! Debug:', headerDebug);
        return NextResponse.json({
          error: `缺少必要列: ${missingCols.join('、')}。当前表头: ${header.join('、')}`,
          debug: headerDebug,
        }, { status: 400 });
      }

      // 逐行解析（从表头行的下一行开始）
      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) { skippedEmpty++; continue; }

        const workerName = String(getCellValue(row, workerNameIdx)).trim();
        const idCard = normalizeIdCard(getCellValue(row, idCardIdx));
        const projectName = String(getCellValue(row, projectNameIdx)).trim();
        const rawYearMonth = getCellValue(row, yearMonthIdx);
        const yearMonth = normalizeYearMonth(rawYearMonth);
        const rowNumber = i + 1; // Excel行号（1-based，含表头）

        totalDataRows++;
        if (!workerName) { skippedNoName++; }

        if (!workerName) {
          const reason = '工人姓名为空';
          errors.push(`第${rowNumber}行：${reason}`);
          addIssue({ row: rowNumber, type: 'error', projectName, yearMonth, reason });
          continue;
        }
        if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) {
          const reason = `月份格式错误"${rawYearMonth}"，应为YYYY-MM格式`;
          errors.push(`第${rowNumber}行：${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName, projectName, reason });
          continue;
        }

        // 金额字段校验
        const rawWorkHours = getCellValue(row, workHoursIdx);
        const rawHourlyRate = getCellValue(row, hourlyRateIdx);
        const rawContractPay = getCellValue(row, contractPayIdx);
        const rawIncomeTax = getCellValue(row, incomeTaxIdx);
        const rawAdvancePay = getCellValue(row, advancePayIdx);
        const rawLaborIns = getCellValue(row, laborInsIdx);
        const rawFine = getCellValue(row, fineIdx);

        const validateNumber = (raw: any, fieldName: string): number | null => {
          if (raw === '' || raw === null || raw === undefined) return 0;
          const num = Number(raw);
          if (isNaN(num)) {
            const reason = `${fieldName}"${raw}"不是有效数字`;
            errors.push(`第${rowNumber}行：${reason}`);
            addIssue({ row: rowNumber, type: 'error', workerName, projectName, yearMonth, reason });
            return null;
          }
          return num;
        };

        const workHours = validateNumber(rawWorkHours, '工时');
        if (workHours === null) continue;
        const hourlyRate = validateNumber(rawHourlyRate, '工价');
        if (hourlyRate === null) continue;
        const contractWorkPay = validateNumber(rawContractPay, '包活工资');
        if (contractWorkPay === null) continue;
        const incomeTax = validateNumber(rawIncomeTax, '个税');
        if (incomeTax === null) continue;
        const advancePay = validateNumber(rawAdvancePay, '借支');
        if (advancePay === null) continue;
        const laborInsurance = validateNumber(rawLaborIns, '劳保');
        if (laborInsurance === null) continue;
        const fine = validateNumber(rawFine, '罚款');
        if (fine === null) continue;
        const remark = String(getCellValue(row, remarkIdx)).trim();

        // 匹配项目
        let projectId: number | null = null;
        if (projectName) {
          const project = projectsList.find(p => p.name.trim() === projectName);
          if (project) {
            projectId = project.id;
          } else {
            const reason = `项目名称"${projectName}"不存在`;
            if (!notFoundProjects.includes(projectName)) notFoundProjects.push(projectName);
            errors.push(`第${rowNumber}行：${reason}`);
            addIssue({ row: rowNumber, type: 'error', workerName, projectName, yearMonth, reason });
            continue;
          }
        }

        // 匹配工人：身份证优先，其次姓名；项目只作为工资归属维度，不阻止跨项目工资导入。
        let workerCandidates = idCard
          ? workersList.filter(w => normalizeIdCard((w as any).id_card) === idCard)
          : workersList.filter(w => String(w.name || '').trim() === workerName);
        // 历史花名册里身份证号可能没登记（为空），而工资表里有身份证号。
        // 此时按"同名且档案未登记身份证号"回退匹配，避免把同一个人误报为"不在花名册"后被重复建档。
        // 仅在同名未登记身份证号的候选唯一（或指定项目下唯一）时回退，重名时仍然要求人工核对。
        if (idCard && workerCandidates.length === 0) {
          const nameOnlyCandidates = workersList.filter(w =>
            String(w.name || '').trim() === workerName && !normalizeIdCard(w.id_card));
          const matchedByName = projectId
            ? nameOnlyCandidates.filter(w => workerProjectRelations.get(Number(w.id))?.has(Number(projectId)))
            : nameOnlyCandidates;
          if (matchedByName.length === 1) workerCandidates = matchedByName;
        }
        const worker = projectId
          ? workerCandidates.find(w => workerProjectRelations.get(Number(w.id))?.has(Number(projectId)))
          : workerCandidates[0];

        if (!worker) {
          if (workerCandidates.length === 0) {
            // 花名册里确实没有这个身份证号/姓名
            const reason = idCard
              ? `未找到身份证号"${idCard}"对应的工人档案`
              : `未找到工人"${workerName}"（不在花名册中）`;
            notInRoster.push({ row: rowNumber, name: workerName, projectName, yearMonth, reason });
            warnings.push(`第${rowNumber}行：${reason}`);
            addIssue({ row: rowNumber, type: 'skipped', workerName, projectName, yearMonth, reason });
            continue;
          }

          // 花名册里有这个人，但不能归到当前工资项目。区分原因，避免统一误报"不在花名册"。
          const anyUnassigned = workerCandidates.some(candidate => !parsePositiveId(candidate.project_id));
          const relationProjects = workerCandidates
            .flatMap(candidate => Array.from(workerProjectRelations.get(Number(candidate.id)) || []));
          const relatedToTarget = projectId ? workerCandidates.some(candidate =>
            workerProjectRelations.get(Number(candidate.id))?.has(Number(projectId))) : false;
          let reason: string;
          if (!projectId) {
            reason = anyUnassigned
              ? `工人"${workerName}"在花名册中，但尚未分配项目，无法确定工资归属；请先在花名册中为其分配项目后再导入`
              : `工人"${workerName}"在花名册中，但有多条档案且无法唯一确定项目；请填写"项目名称"列后再导入`;
          } else if (anyUnassigned && !relatedToTarget) {
            reason = `工人"${workerName}"在花名册中，但尚未分配项目；请先在花名册中把 TA 分配到"${projectName || projectId}"后再导入`;
          } else if (relatedToTarget && idCard) {
            reason = `工人"${workerName}"在花名册中，但当前不属于项目"${projectName || projectId}"（历史归属已在其他项目，请重新分配/调动后再导入）`;
          } else {
            const currentProjectNames = Array.from(new Set(relationProjects))
              .map(pid => projectsList.find(p => Number(p.id) === Number(pid))?.name)
              .filter(Boolean);
            reason = `工人"${workerName}"在花名册中，但当前不属于项目"${projectName || projectId}"`
              + (currentProjectNames.length > 0 ? `（当前项目：${currentProjectNames.join('、')}）` : '')
              + '；请先在花名册中办理项目调动后再导入';
          }
          errors.push(`第${rowNumber}行：${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName, projectName, yearMonth, reason });
          continue;
        }

        if (!projectId) {
          projectId = parsePositiveId(worker.project_id);
        }

        if (!projectId || !isAccessibleProject(projectId)) {
          const reason = '工资记录缺少可访问的项目归属，已跳过';
          errors.push(`第${rowNumber}行：${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName, projectName, yearMonth, reason });
          continue;
        }

        if (!workerProjectRelations.get(Number(worker.id))?.has(projectId)) {
          const reason = `工人"${workerName}"不属于项目"${projectName || projectId}"，已跳过`;
          errors.push(`第${rowNumber}行：${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName, projectName, yearMonth, reason });
          continue;
        }

        // 计算应发和实发
        const grossPay = workHours * hourlyRate + contractWorkPay;
        const netPay = grossPay - incomeTax - advancePay - laborInsurance - fine;

        importedYearMonths.add(yearMonth);

        recordsToInsert.push({
          worker_id: worker.id,
          project_id: projectId,
          year_month: yearMonth,
          _rowNumber: rowNumber,
          _workerName: workerName,
          _projectName: projectName || projectsList.find(p => p.id === projectId)?.name || '',
          work_hours: workHours,
          hourly_rate: hourlyRate,
          contract_work_pay: contractWorkPay,
          gross_pay: grossPay,
          income_tax: incomeTax,
          advance_pay: advancePay,
          labor_insurance: laborInsurance,
          fine: fine,
          net_pay: netPay,
          remark: remark || null,
        });
      }

    } else {
      // ========== JSON 模式（向后兼容） ==========
      const body = await request.json();
      const { salaries } = body;

      if (!salaries || !Array.isArray(salaries) || salaries.length === 0) {
        return NextResponse.json({ error: '请提供有效的工资数据' }, { status: 400 });
      }

      for (let i = 0; i < salaries.length; i++) {
        const s = salaries[i];
        const rowNumber = i + 1;
        const workerId = parsePositiveId(s.worker_id);
        if (!workerId) {
          const reason = '缺少工人信息';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', projectName: s.project_name, yearMonth: s.year_month, reason });
          continue;
        }
        if (!s.year_month) {
          const reason = '缺少年月信息';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }

        let projectId: number | null = s.project_id !== undefined && s.project_id !== null && s.project_id !== ''
          ? parsePositiveId(s.project_id)
          : null;
        if (s.project_id !== undefined && s.project_id !== null && s.project_id !== '' && !projectId) {
          const reason = '项目ID无效';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }

        const worker = workersList.find((item: any) => Number(item.id) === workerId);
        if (!worker) {
          const reason = '工人不存在或当前账号无权访问该工人';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }

        if (!projectId) {
          projectId = parsePositiveId(worker.project_id);
        }
        if (!projectId || !isAccessibleProject(projectId)) {
          const reason = '工资记录缺少可访问的项目归属';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }
        if (!workerProjectRelations.get(workerId)?.has(projectId)) {
          const reason = '工人与工资所属项目不匹配';
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }

        const workHours = Number(s.work_hours) || 0;
        const hourlyRate = Number(s.hourly_rate) || 0;
        const contractWorkPay = Number(s.contract_work_pay) || 0;
        const incomeTax = Number(s.income_tax) || 0;
        const advancePay = Number(s.advance_pay) || 0;
        const laborInsurance = Number(s.labor_insurance) || 0;
        const fine = Number(s.fine) || 0;
        const grossPay = Number(s.gross_pay) || (workHours * hourlyRate + contractWorkPay);
        const netPay = Number(s.net_pay) || (grossPay - incomeTax - advancePay - laborInsurance - fine);

        // 确保 year_month 格式为 YYYY-MM
        const normalizedYM = normalizeYearMonth(s.year_month);
        if (!/^\d{4}-\d{2}$/.test(normalizedYM)) {
          const reason = `月份格式错误"${s.year_month}"，应为YYYY-MM格式`;
          errors.push(`第${rowNumber}条记录${reason}`);
          addIssue({ row: rowNumber, type: 'error', workerName: s.worker_name, projectName: s.project_name, reason });
          continue;
        }
        importedYearMonths.add(normalizedYM);

        recordsToInsert.push({
          worker_id: workerId,
          project_id: projectId,
          year_month: normalizedYM,
          _rowNumber: rowNumber,
          _workerName: s.worker_name || '',
          _projectName: s.project_name || '',
          work_hours: workHours,
          hourly_rate: hourlyRate,
          contract_work_pay: contractWorkPay,
          gross_pay: grossPay,
          income_tax: incomeTax,
          advance_pay: advancePay,
          labor_insurance: laborInsurance,
          fine: fine,
          net_pay: netPay,
          remark: s.remark || null,
        });
      }
    }

    if (recordsToInsert.length === 0) {
      const debugInfo = {
        totalRows,
        headerRowIndex,
        totalDataRows,
        skippedEmpty,
        skippedNoName,
        notInRosterCount: notInRoster.length,
        errorCount: errors.length,
        warningCount: warnings.length,
        firstErrors: errors.slice(0, 5),
        firstWarnings: warnings.slice(0, 5),
        notInRosterNames: notInRoster.slice(0, 10).map(n => n.name),
      };
      console.error('[Salaries Batch] No valid records. Debug:', JSON.stringify(debugInfo));
      return NextResponse.json({
        error: '没有有效的工资数据',
        details: errors.join('；') || warnings.join('；') || `共${totalDataRows}行数据，全部被跳过`,
        errors,
        warnings,
        issues,
        notInRoster,
        notFoundProjects,
        debug: debugInfo,
      }, { status: 400 });
    }

    // 查重时月份统一按 YYYY-MM 比较，兼容历史上存成 2026-05-01 / 2026/05 的旧数据，
    // 否则同一个月的另一条工资记录会被漏判、重复导入。
    const monthKey = (value: any) => String(value || '').trim().replace(/\//g, '-').slice(0, 7);
    const makeSalaryKey = (record: any) => `${record.worker_id}:${record.project_id || ''}:${monthKey(record.year_month)}`;
    const seenSalaryKeys = new Set<string>();
    const dedupedRecords = recordsToInsert.filter((record: any) => {
      const key = makeSalaryKey(record);
      if (seenSalaryKeys.has(key)) {
        const reason = `本次导入文件内已存在该工人在当前项目、当前月份的工资核算记录`;
        warnings.push(`第${record._rowNumber || '-'}行：${reason}，已跳过`);
        addIssue({
          row: record._rowNumber || 0,
          type: 'skipped',
          workerName: record._workerName,
          projectName: record._projectName,
          yearMonth: record.year_month,
          reason,
        });
        return false;
      }
      seenSalaryKeys.add(key);
      return true;
    });

    const workerIdsToCheck = [...new Set(dedupedRecords.map((record: any) => record.worker_id).filter(Boolean))];
    const projectIdsToCheck = [...new Set(dedupedRecords.map((record: any) => record.project_id).filter(Boolean))];
    const existingSalaryKeys = new Set<string>();

    if (workerIdsToCheck.length > 0) {
      let existingQuery = client
        .from('worker_salaries')
        .select('worker_id, project_id, year_month')
        .in('worker_id', workerIdsToCheck);

      if (projectIdsToCheck.length > 0) {
        existingQuery = existingQuery.in('project_id', projectIdsToCheck);
      }

      // 分页取全量：工资单已超 1000 行，截断会让查重失效、重复导入
    let existingSalaries: any[] = [];
    let existingSalaryError: { message?: string } | null = null;
    try {
      existingSalaries = await fetchAllRows<any>((from, to) => existingQuery.range(from, to));
    } catch (error) {
      existingSalaryError = { message: error instanceof Error ? error.message : String(error) };
    }

      if (existingSalaryError) {
        return NextResponse.json({ error: `检查重复工资记录失败: ${existingSalaryError.message}` }, { status: 500 });
      }

      (existingSalaries || []).forEach((record: any) => existingSalaryKeys.add(makeSalaryKey(record)));
    }

    const finalRecordsToInsert = dedupedRecords.filter((record: any) => {
      const key = makeSalaryKey(record);
      if (existingSalaryKeys.has(key)) {
        const reason = `系统中已存在该工人在当前项目、当前月份的工资核算记录`;
        warnings.push(`第${record._rowNumber || '-'}行：${reason}，已跳过`);
        addIssue({
          row: record._rowNumber || 0,
          type: 'skipped',
          workerName: record._workerName,
          projectName: record._projectName,
          yearMonth: record.year_month,
          reason,
        });
        return false;
      }
      return true;
    });

    if (finalRecordsToInsert.length === 0) {
      return NextResponse.json({
        error: '没有可导入的工资数据',
        details: warnings.join('；') || '本次导入数据均为重复工资记录',
        warnings,
        issues,
        notInRoster,
        notFoundProjects,
      }, { status: 400 });
    }

    console.log('[Salaries Batch] Inserting', finalRecordsToInsert.length, 'records');

    const dbRecordsToInsert = finalRecordsToInsert.map((record: any) => {
      const { _rowNumber, _workerName, _projectName, ...dbRecord } = record;
      return dbRecord;
    });

    const { data, error: insertError } = await insertWithSequenceFix('worker_salaries', dbRecordsToInsert, client);

    if (insertError) {
      console.error('[Salaries Batch] Insert error:', insertError);
      return NextResponse.json({ error: `批量创建工资记录失败: ${insertError.message}` }, { status: 500 });
    }

    console.log('[Salaries Batch] Successfully inserted', data?.length || 0, 'records');

    let livingAllowanceSyncedCount = 0;
    let livingAllowanceSyncedAmount = 0;
    let livingAllowanceAddedAdvancePay = 0;

    for (const salary of data || []) {
      try {
        const syncResult = await syncLivingAllowancesToSalary(client, {
          id: Number((salary as any).id),
          worker_id: Number((salary as any).worker_id),
          project_id: (salary as any).project_id == null ? null : Number((salary as any).project_id),
          year_month: String((salary as any).year_month || ''),
          gross_pay: (salary as any).gross_pay,
          income_tax: (salary as any).income_tax,
          advance_pay: (salary as any).advance_pay,
          labor_insurance: (salary as any).labor_insurance,
          fine: (salary as any).fine,
        });

        if (syncResult.synced) {
          livingAllowanceSyncedCount += syncResult.linkedCount;
          livingAllowanceSyncedAmount += Number(syncResult.amount || 0);
          livingAllowanceAddedAdvancePay += Number(syncResult.addedAdvancePay || 0);
        }
      } catch (syncError) {
        const workerName = (salary as any).worker_name || (salary as any)._workerName || `工资记录${(salary as any).id || ''}`;
        warnings.push(`${workerName}：生活费自动同步失败，工资已导入，可在生活费台账中人工核对`);
        addIssue({
          row: 0,
          type: 'warning',
          workerName,
          projectName: '',
          yearMonth: (salary as any).year_month || '',
          reason: syncError instanceof Error ? syncError.message : '生活费自动同步失败',
        });
      }
    }

    livingAllowanceSyncedAmount = Math.round(livingAllowanceSyncedAmount * 100) / 100;
    livingAllowanceAddedAdvancePay = Math.round(livingAllowanceAddedAdvancePay * 100) / 100;

    await syncAllSalaryPaymentStatus();

    const result: any = {
      salaries: data,
      count: data?.length || 0,
      imported: data?.length || 0,
      errors: errors,
      warnings: warnings,
      issues: issues,
      notInRoster: notInRoster,
      notFoundProjects: notFoundProjects,
      successCount: data?.length || 0,
      errorCount: errors.length,
      warningCount: warnings.length,
      skippedCount: issues.filter(issue => issue.type === 'skipped').length,
      livingAllowanceSyncedCount,
      livingAllowanceSyncedAmount,
      livingAllowanceAddedAdvancePay,
      message: errors.length > 0
        ? `成功导入 ${data?.length || 0} 条，失败 ${errors.length} 条`
        : livingAllowanceSyncedCount > 0
          ? `成功导入 ${data?.length || 0} 条工资记录，已匹配 ${livingAllowanceSyncedCount} 条生活费，补入预支款 ¥${livingAllowanceAddedAdvancePay.toLocaleString()}`
          : `成功导入 ${data?.length || 0} 条工资记录`,
      importedYearMonths: Array.from(importedYearMonths),
    };

    await auditLog({
      operationType: 'import',
      resourceType: 'worker_salary',
      details: { count: data?.length || 0, errors: errors.length },
      request,
    });

    // 钉钉推送通知
    if (result.imported > 0 || result.updated > 0) {
      const yearMonthText = Array.from(importedYearMonths).join('、');
      await pushBusinessNotification({
        type: 'new_worker_salary',
        title: '批量导入月度工资',
        content: `批量导入月度工资记录，新增 ${result.imported || 0} 条，更新 ${result.updated || 0} 条${notInRoster.length > 0 ? `，${notInRoster.length} 人不在花名册中` : ''}`,
        severity: notInRoster.length > 0 ? 'warning' : 'info',
        projectId: undefined,
        relatedType: 'worker_salary_batch',
        metadata: {
          imported: result.imported,
          updated: result.updated,
          notInRosterCount: notInRoster.length,
          livingAllowanceSyncedCount,
          livingAllowanceSyncedAmount,
          livingAllowanceAddedAdvancePay,
          yearMonth: yearMonthText,
          businessSummary: `批量导入月度工资，新增 ${result.imported || 0} 条，更新 ${result.updated || 0} 条${yearMonthText ? `，月份 ${yearMonthText}` : ''}${livingAllowanceSyncedCount > 0 ? `，匹配生活费 ${livingAllowanceSyncedCount} 条` : ''}${notInRoster.length > 0 ? `，${notInRoster.length} 人不在花名册中` : ''}`,
        },
      });
    }

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[Salaries Batch] API Error:', error);
    return NextResponse.json(
      { error: error.message || '创建失败，请稍后重试' },
      { status: 500 }
    );
  }
}
