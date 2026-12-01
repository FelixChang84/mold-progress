-- =============================================================================
-- 补丁：热流道外发（2026-11-30）
-- 适用：已执行 db/schema.sql 之后再执行本文件；MySQL 8.0.16+
-- 背景：本批 DF288 / DM1390 系列中 7 套 1×8 多腔模需热流道外发，原 schema 未覆盖。
-- 设计：沿用「模胚外发单」的思路 —— 单头 hotrunner_order 管商务与交期，
--       八个环节挂 task 表（target_type='hotrunner'），因此每个环节都能独立指定
--       承接人、计划/实际日期、状态，并天然接入 progress_log 留痕与我的待办。
-- =============================================================================

SET NAMES utf8mb4;

-- -----------------------------------------------------------------------------
-- 一、放开枚举约束
-- -----------------------------------------------------------------------------

-- 1.1 工序字典分组增加 hotrunner
ALTER TABLE `dict_process`
  DROP CHECK `chk_process_group`,
  ADD CONSTRAINT `chk_process_group`
    CHECK (`process_group` IN ('design','moldbase','part','hotrunner'));

-- 1.2 工序表对象类型增加 hotrunner
ALTER TABLE `task`
  DROP CHECK `chk_task_target`,
  ADD CONSTRAINT `chk_task_target`
    CHECK (`target_type` IN ('design','moldbase','part','hotrunner'));

-- 1.3 变更流水对象类型增加 hotrunner
ALTER TABLE `progress_log`
  DROP CHECK `chk_log_target`,
  ADD CONSTRAINT `chk_log_target`
    CHECK (`target_type` IN ('mold','mold_revision','design','moldbase','part',
                            'task','purchase','member','hotrunner'));

-- 1.4 供应商类型增加 hotrunner（热流道供应商要能建档，否则 task.supplier_id 落不了地）
ALTER TABLE `supplier`
  DROP CHECK `chk_supplier_type`,
  ADD CONSTRAINT `chk_supplier_type`
    CHECK (`supplier_type` IN ('design','moldbase','steel','ht','texture','other','hotrunner'));

-- -----------------------------------------------------------------------------
-- 二、热流道外发单
-- -----------------------------------------------------------------------------

DROP TABLE IF EXISTS `hotrunner_order`;
CREATE TABLE `hotrunner_order` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT       COMMENT '主键',
  `order_no`        VARCHAR(32)     NOT NULL                      COMMENT '热流道单号，如 HR-2511-007',
  `mold_id`         BIGINT UNSIGNED NOT NULL                      COMMENT '关联模具ID',
  `revision_no`     INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '所属修模次（R0=首开）',
  `supplier_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '热流道供应商ID（未定点时可空）',
  `hr_type`         VARCHAR(16)     NOT NULL DEFAULT 'needle_valve' COMMENT '形式：needle_valve针阀 open开放式 single单点',
  `points`          INT             NOT NULL DEFAULT 0            COMMENT '进胶点数（针阀点数）',
  `spec`            VARCHAR(64)     DEFAULT NULL                  COMMENT '型号规格，如 YUDO-SV8-70',
  `with_moldbase`   TINYINT(1)      NOT NULL DEFAULT 0            COMMENT '是否随模外发：1=外发开模项目由外发厂配套，本厂只确认点位与验收',
  `po_no`           VARCHAR(32)     DEFAULT NULL                  COMMENT '采购单号',
  `po_date`         DATE            DEFAULT NULL                  COMMENT '下单日期',
  `eta_date`        DATE            DEFAULT NULL                  COMMENT '供应商承诺到货日',
  `arrival_date`    DATE            DEFAULT NULL                  COMMENT '实际到货日期',
  `amount`          DECIMAL(12,2)   NOT NULL DEFAULT 0            COMMENT '金额',
  `status`          VARCHAR(16)     NOT NULL DEFAULT 'plan'       COMMENT '状态：plan待定点 quoted询价中 ordered已下单 producing制造中 arrived已到货 installed已安装 accepted验收合格 rejected不合格',
  `inspect_result`  VARCHAR(16)     DEFAULT NULL                  COMMENT '到货验收结论：pass合格 rework返修 reject退货',
  `inspect_by`      BIGINT UNSIGNED DEFAULT NULL                  COMMENT '验收人ID（必须为钳工组长或质检，采购不得代签）',
  `inspect_at`      DATETIME        DEFAULT NULL                  COMMENT '验收时间',
  `inspect_remark`  VARCHAR(500)    DEFAULT NULL                  COMMENT '验收说明（阀针动作、热电偶阻值、尺寸超差等）',
  `remark`          VARCHAR(500)    DEFAULT NULL                  COMMENT '备注',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '乐观锁版本号',
  `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hr_order_no` (`order_no`),
  UNIQUE KEY `uk_hr_mold_rev` (`mold_id`,`revision_no`),   -- 一个模号一个修模次只允许一张热流道单
  KEY `idx_hr_supplier` (`supplier_id`),
  KEY `idx_hr_status` (`status`),
  KEY `idx_hr_eta` (`eta_date`),
  CONSTRAINT `fk_hr_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hr_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`),
  CONSTRAINT `fk_hr_inspector` FOREIGN KEY (`inspect_by`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_hr_type`   CHECK (`hr_type` IN ('needle_valve','open','single')),
  CONSTRAINT `chk_hr_status` CHECK (`status` IN ('plan','quoted','ordered','producing','arrived','installed','accepted','rejected')),
  CONSTRAINT `chk_hr_inspect` CHECK (`inspect_result` IS NULL OR `inspect_result` IN ('pass','rework','reject')),
  CONSTRAINT `chk_hr_points` CHECK (`points` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='热流道外发单（管商务与交期，八环节挂 task 表 target_type=hotrunner）';

-- -----------------------------------------------------------------------------
-- 三、八个环节的工序字典
-- -----------------------------------------------------------------------------

INSERT INTO `dict_process`
  (`process_code`,`process_name`,`process_group`,`default_assign_type`,`default_weight`,`need_photo`,`sort_no`)
VALUES
  ('PR_HR_01','HR1 选型与点位确认','hotrunner','dept',      2,0, 1),
  ('PR_HR_02','HR2 询价比价下单',  'hotrunner','dept',      1,0, 2),
  ('PR_HR_03','HR3 供应商签图',    'hotrunner','dept',      2,0, 3),
  ('PR_HR_04','HR4 制造与交期跟催','hotrunner','outsource', 3,1, 4),
  ('PR_HR_05','HR5 到货验收',      'hotrunner','dept',      2,1, 5),
  ('PR_HR_06','HR6 安装接线试压',  'hotrunner','dept',      3,1, 6),
  ('PR_HR_07','HR7 试模验证',      'hotrunner','dept',      2,1, 7),
  ('PR_HR_08','HR8 异常与对账',    'hotrunner','dept',      1,0, 8)
ON DUPLICATE KEY UPDATE `process_name`=VALUES(`process_name`);

INSERT INTO `process_template` (`template_name`,`part_type`,`process_list`,`is_default`)
VALUES
  ('热流道外发标准流程','热流道',
   JSON_ARRAY(
     JSON_OBJECT('code','PR_HR_01','assign','dept','weight',2,'offset_day',0),
     JSON_OBJECT('code','PR_HR_02','assign','dept','weight',1,'offset_day',3),
     JSON_OBJECT('code','PR_HR_03','assign','dept','weight',2,'offset_day',6),
     JSON_OBJECT('code','PR_HR_04','assign','outsource','weight',3,'offset_day',8),
     JSON_OBJECT('code','PR_HR_05','assign','dept','weight',2,'offset_day',28),
     JSON_OBJECT('code','PR_HR_06','assign','dept','weight',3,'offset_day',36),
     JSON_OBJECT('code','PR_HR_07','assign','dept','weight',2,'offset_day',41),
     JSON_OBJECT('code','PR_HR_08','assign','dept','weight',1,'offset_day',44)
   ), 1)
ON DUPLICATE KEY UPDATE `process_list`=VALUES(`process_list`);

-- -----------------------------------------------------------------------------
-- 四、跟踪视图：一张表看全部热流道单的当前环节
-- -----------------------------------------------------------------------------

CREATE OR REPLACE VIEW `v_hotrunner_tracking` AS
SELECT
  o.`order_no`,
  m.`mold_no`,
  m.`product_name`                                  AS part_name,   -- 这套模做的部件（与台账「部件名称」同源）
  m.`cavity`,
  o.`hr_type`,
  o.`points`,
  s.`supplier_name`,
  o.`status`                                        AS order_status,
  o.`po_date`,
  o.`eta_date`,
  o.`arrival_date`,
  -- 当前环节 = seq 最小的未完成环节
  (SELECT t.`process_name`
     FROM `task` t
    WHERE t.`target_type`='hotrunner' AND t.`target_id`=o.`id`
      AND t.`status` NOT IN ('done','skipped')
    ORDER BY t.`seq` LIMIT 1)                       AS cur_stage,
  -- 当前环节的跟进人
  (SELECT u.`real_name`
     FROM `task` t JOIN `sys_user` u ON u.`id`=t.`assignee_id`
    WHERE t.`target_type`='hotrunner' AND t.`target_id`=o.`id`
      AND t.`status` NOT IN ('done','skipped')
    ORDER BY t.`seq` LIMIT 1)                       AS cur_owner,
  -- 八环节完成度
  (SELECT ROUND(
            SUM(CASE WHEN t.`status`='done' THEN 1 WHEN t.`status`='running' THEN 0.5 ELSE 0 END)
            / NULLIF(COUNT(*),0) * 100, 0)
     FROM `task` t
    WHERE t.`target_type`='hotrunner' AND t.`target_id`=o.`id`) AS stage_pct,
  -- 逾期：承诺到货日已过但仍未到货
  CASE WHEN o.`eta_date` IS NOT NULL AND o.`eta_date` < CURDATE()
        AND o.`arrival_date` IS NULL THEN 1 ELSE 0 END AS is_overdue,
  o.`inspect_result`,
  o.`id`                                            AS order_id,
  m.`id`                                            AS mold_id
FROM `hotrunner_order` o
JOIN `mold` m       ON m.`id` = o.`mold_id`
LEFT JOIN `supplier` s ON s.`id` = o.`supplier_id`
ORDER BY o.`eta_date`;

-- -----------------------------------------------------------------------------
-- 五、说明
-- -----------------------------------------------------------------------------
-- 1. 建单后按 process_template「热流道外发标准流程」展开 8 条 task，
--    target_type='hotrunner'、target_id=hotrunner_order.id，seq=1..8。
--    注意 chk_task_outsrc：HR4 的 assign_type='outsource'，展开时必须同时写 supplier_id，
--    否则插入被约束拦下；未定点供应商前，HR4 先按 'dept'（本厂跟催）建，定点后再改。
-- 2. 每个环节的 assignee_id 就是该环节的跟进人：
--      HR1/HR3 设计组长   HR2/HR4/HR8 采购    HR5 采购(主)+钳工组长(验收)
--      HR6 钳工组长(主)+CNC编程(接线)         HR7 工模主管
-- 3. inspect_by 必须填钳工组长或质检，采购代签视为无效验收（应用层拦截）。
-- 4. 我的待办视图 v_my_todo 需补一段 UNION，把热流道环节并进来：
--      SELECT t.id AS task_id, m.mold_no, CONCAT('热流道 · ', t.process_name) AS title,
--             t.plan_end, t.status, t.assignee_id
--        FROM task t
--        JOIN hotrunner_order o ON o.id = t.target_id AND t.target_type='hotrunner'
--        JOIN mold m ON m.id = o.mold_id
--       WHERE t.status NOT IN ('done','skipped');
-- 5. 模具总进度要不要把热流道算进去：建议算，但权重压低（默认 3），
--    否则一套模具 40% 的进度会被外发件带走，车间自己的活反而看不出进展。
