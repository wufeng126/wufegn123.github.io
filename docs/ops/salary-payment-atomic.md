# C-01 工资发放原子化（部署说明）

## 背景
此前「新增发放」分两步：先写 `salary_payments`，再重算 `worker_salaries.payment_status`。
第二步失败会留下"钱记了但工资单显示未发放"的不一致（孤儿付款、超额状态未同步）。

## 改了什么
1. 新增数据库函数（`migrations/add_salary_payment_atomic.sql`）：
   - `record_salary_payment_atomic(p jsonb)`：插入发放记录 + 在同一事务内重算关联工资单状态
   - `recalc_salary_payment_status(p_salary_id bigint)`：重算单张工资单的发放状态
2. `POST /api/worker-payments`：优先调用 `record_salary_payment_atomic`；函数不存在时自动回退旧流程
3. `syncSalaryPaymentStatus()`：优先调用 `recalc_salary_payment_status`；不存在时回退 JS 计算
   （批量导入、修改、删除等所有调用方自动受益）
4. 对账接口 `GET /api/system/salary-reconcile`（需 `system:manage`）：
   - `summary`：工资单数、流水数、状态不一致数、孤儿付款数/金额
   - `mismatches`：状态不一致的工资单（应发/已付/当前状态/应有状态）
   - `orphanPayments`：salary_id 指向不存在工资单的付款
   - `POST { "action": "fix" }`：只重算状态，不改金额（可传 `ids` 指定）

## 上线顺序
1. 部署代码（函数不存在时自动走旧流程，不会中断）
2. 在数据库 SQL 控制台执行 `migrations/add_salary_payment_atomic.sql`
3. 执行一次对账：`GET /api/system/salary-reconcile`，查看历史异常
4. 确认后 `POST { "action": "fix" }` 修正状态（不改金额）
5. 验证：新增一笔发放 → 工资单状态立即正确；再跑对账 mismatchCount 应为 0

## 注意
- 函数使用 `SECURITY DEFINER`，与后端 service_role 访问一致
- 若 `salary_payments.id` 序列落后，函数插入会报主键冲突（旧流程有 sequence fix）；先运行一次对账/修复序列
- 对账只读；fix 仅更新 `payment_status`
