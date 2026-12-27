-- C-01：工资发放写入原子化（写付款 + 重算工资单发放状态 同一事务）
-- 用法：在 Supabase/Coze 数据库 SQL 控制台执行一次（幂等）。
-- 应用侧会在函数不存在时自动回退旧的两步写入，因此可先部署代码再执行本脚本。

CREATE OR REPLACE FUNCTION recalc_salary_payment_status(p_salary_id bigint)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_net numeric;
  v_worker bigint;
  v_project bigint;
  v_month text;
  v_paid numeric := 0;
  v_unlinked numeric := 0;
  v_count int := 1;
  v_diff numeric;
  v_status text;
BEGIN
  SELECT net_pay, worker_id, project_id, year_month
    INTO v_net, v_worker, v_project, v_month
    FROM worker_salaries WHERE id = p_salary_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'unpaid';
  END IF;

  SELECT COALESCE(SUM(payment_amount), 0) INTO v_paid
    FROM salary_payments WHERE salary_id = p_salary_id;

  IF v_worker IS NOT NULL AND v_project IS NOT NULL AND v_month IS NOT NULL THEN
    SELECT COALESCE(SUM(payment_amount), 0) INTO v_unlinked
      FROM salary_payments
     WHERE salary_id IS NULL AND worker_id = v_worker AND project_id = v_project
       AND left(replace(year_month, '/', '-'), 7) = left(replace(v_month, '/', '-'), 7);
    SELECT GREATEST(COUNT(*), 1) INTO v_count
      FROM worker_salaries WHERE worker_id = v_worker AND project_id = v_project
        AND left(replace(year_month, '/', '-'), 7) = left(replace(v_month, '/', '-'), 7);
    v_paid := v_paid + v_unlinked / v_count;
  END IF;

  v_diff := round((v_paid - COALESCE(v_net, 0)) * 100) / 100;
  IF v_paid <= 0 THEN
    v_status := 'unpaid';
  ELSIF abs(v_diff) <= 3 THEN
    v_status := 'paid';
  ELSIF v_diff > 3 THEN
    v_status := 'overpaid';
  ELSE
    v_status := 'partial';
  END IF;

  UPDATE worker_salaries SET payment_status = v_status WHERE id = p_salary_id;
  RETURN v_status;
END;
$$;

-- 原子写付款：插入 salary_payments 并在同一事务内重算关联工资单状态；任一步失败整体回滚。
CREATE OR REPLACE FUNCTION record_salary_payment_atomic(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_salary_id bigint := NULLIF(p->>'salary_id', '')::bigint;
  v_payment salary_payments;
  v_status text;
BEGIN
  INSERT INTO salary_payments (
    salary_id, worker_id, project_id, payment_amount, payment_date,
    payment_type, payer_type, team_id, year_month, remark
  ) VALUES (
    v_salary_id,
    NULLIF(p->>'worker_id', '')::bigint,
    NULLIF(p->>'project_id', '')::bigint,
    COALESCE(NULLIF(p->>'payment_amount', '')::numeric, 0),
    NULLIF(p->>'payment_date', '')::date,
    NULLIF(p->>'payment_type', ''),
    NULLIF(p->>'payer_type', ''),
    NULLIF(p->>'team_id', '')::bigint,
    left(replace(NULLIF(p->>'year_month', ''), '/', '-'), 7),
    NULLIF(p->>'remark', '')
  ) RETURNING * INTO v_payment;

  IF v_salary_id IS NOT NULL THEN
    v_status := recalc_salary_payment_status(v_salary_id);
  END IF;

  RETURN to_jsonb(v_payment);
END;
$$;
