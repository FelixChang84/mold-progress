-- =============================================================================
--  塑胶模具加工进度协同小程序 · 数据库建表脚本
--  版本   : v1.0
--  日期   : 2026-11-30
--  数据库 : MySQL 8.0.16+ (InnoDB / utf8mb4)
--  字符集 : utf8mb4_0900_ai_ci
--
--  ── 设计原则 ────────────────────────────────────────────────────────────────
--  1. 模号唯一：一套模具在 mold 表只有一条主档，改模不新开模号，用 revision_no
--     （修模次数）区分。R0 = 首模，每次改模/修模 +1，明细落 mold_revision。
--  2. 进度是算出来的：任何表都不允许人工填写"完成百分比"，mold.progress_pct
--     仅是冗余缓存，由 sp_recalc_mold_progress 或应用层重算，禁止手工 UPDATE。
--  3. 最小更新单元是工序：task 表承载设计、模胚、零件三类有严格前后序的对象，
--     用 target_type + target_id 多态关联。采购项是清单型对象，单独成表。
--  4. 一切变更留痕：progress_log 只允许 INSERT，禁止 UPDATE/DELETE。
--     纠错 = 追加一条 action='correct' 的记录，原记录 superseded_by 指向新记录。
--  5. 并发控制：所有可编辑表带 version 字段，更新必须 WHERE version = ?，
--     affected_rows = 0 即视为冲突，由应用层返回 409。
--
--  ── 表清单 ──────────────────────────────────────────────────────────────────
--   组织权限   sys_dept / sys_user / sys_role / sys_user_role
--              sys_permission / sys_role_permission
--   基础资料   supplier / dict_process / process_template
--   模具主档   mold / mold_revision / mold_member / mold_invite
--   业务对象   part / moldbase_order / design_task / purchase_item
--   核心       task（工序）
--   留痕审计   progress_log / attachment
--   通知统计   notification / my_work_daily
--   视图       v_mold_progress / v_part_progress / v_my_todo / v_my_work_stat
--
--  ── 关键外键关系 ────────────────────────────────────────────────────────────
--   sys_user.dept_id            → sys_dept.id
--   sys_user_role.user_id       → sys_user.id
--   sys_user_role.role_id       → sys_role.id
--   mold.owner_id               → sys_user.id
--   mold_revision.mold_id       → mold.id
--   mold_member.mold_id         → mold.id
--   mold_member.user_id         → sys_user.id
--   mold_invite.mold_id         → mold.id
--   part.mold_id                → mold.id
--   moldbase_order.mold_id      → mold.id
--   moldbase_order.supplier_id  → supplier.id
--   design_task.mold_id         → mold.id
--   purchase_item.mold_id       → mold.id
--   purchase_item.supplier_id   → supplier.id
--   task.mold_id                → mold.id
--   task.dept_id                → sys_dept.id
--   task.supplier_id            → supplier.id
--   task.assignee_id            → sys_user.id
--   progress_log.operator_id    → sys_user.id
--
--   task.target_id 为多态外键（指向 design_task / moldbase_order / part），
--   数据库层不建外键，由应用层保证一致性，并加 CHECK 限定 target_type 取值。
-- =============================================================================

SET NAMES utf8mb4;
-- 建表期间关闭外键检查，保证脚本可重复执行（表按依赖顺序创建）
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `mold_progress`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `mold_progress`;

-- =============================================================================
-- 一、组织与权限
-- =============================================================================

DROP TABLE IF EXISTS `sys_dept`;
CREATE TABLE `sys_dept` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `parent_id`   BIGINT UNSIGNED NOT NULL DEFAULT 0                COMMENT '上级部门ID，0=根节点',
  `dept_name`   VARCHAR(50)     NOT NULL                          COMMENT '部门/班组名称',
  `dept_type`   VARCHAR(16)     NOT NULL DEFAULT 'dept'           COMMENT '类型：dept=部门 team=班组 machine=机台组',
  `sort_no`     INT             NOT NULL DEFAULT 0                COMMENT '排序号',
  `is_active`   TINYINT(1)      NOT NULL DEFAULT 1                COMMENT '是否启用：1=启用 0=停用',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_dept_parent` (`parent_id`),
  CONSTRAINT `chk_dept_type` CHECK (`dept_type` IN ('dept','team','machine'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='部门/班组/机台组';

DROP TABLE IF EXISTS `sys_user`;
CREATE TABLE `sys_user` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `openid`      VARCHAR(64)     DEFAULT NULL                      COMMENT '微信 openid，小程序登录用',
  `emp_no`      VARCHAR(32)     DEFAULT NULL                      COMMENT '工号',
  `real_name`   VARCHAR(32)     NOT NULL                          COMMENT '姓名',
  `dept_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '所属部门/班组ID',
  `job_title`   VARCHAR(32)     DEFAULT NULL                      COMMENT '岗位，如 模具设计员/CNC编程/磨床师傅',
  `phone`       VARCHAR(20)     DEFAULT NULL                      COMMENT '手机号',
  `avatar_url`  VARCHAR(255)    DEFAULT NULL                      COMMENT '头像地址',
  `is_active`   TINYINT(1)      NOT NULL DEFAULT 1                COMMENT '是否在职：1=是 0=否',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_openid` (`openid`),
  UNIQUE KEY `uk_user_empno`  (`emp_no`),
  KEY `idx_user_dept` (`dept_id`),
  CONSTRAINT `fk_user_dept` FOREIGN KEY (`dept_id`) REFERENCES `sys_dept` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户（员工）';

DROP TABLE IF EXISTS `sys_role`;
CREATE TABLE `sys_role` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `role_code`   VARCHAR(32)     NOT NULL                          COMMENT '角色编码：admin/manager/followup/designer/buyer/teamlead/worker/outsource/qc/viewer',
  `role_name`   VARCHAR(32)     NOT NULL                          COMMENT '角色名称',
  `data_scope`  VARCHAR(16)     NOT NULL DEFAULT 'self'           COMMENT '数据范围：all=全部 dept=本部门 mold=我参与的模具 self=我名下的工序',
  `remark`      VARCHAR(255)    DEFAULT NULL                      COMMENT '说明',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_role_code` (`role_code`),
  CONSTRAINT `chk_role_scope` CHECK (`data_scope` IN ('all','dept','mold','self'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='角色';

DROP TABLE IF EXISTS `sys_user_role`;
CREATE TABLE `sys_user_role` (
  `user_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '用户ID',
  `role_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '角色ID',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授予时间',
  PRIMARY KEY (`user_id`,`role_id`),
  KEY `idx_ur_role` (`role_id`),
  CONSTRAINT `fk_ur_user` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ur_role` FOREIGN KEY (`role_id`) REFERENCES `sys_role` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户-角色关联（一个用户可多角色）';

DROP TABLE IF EXISTS `sys_permission`;
CREATE TABLE `sys_permission` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `perm_code`   VARCHAR(64)     NOT NULL                          COMMENT '权限编码，如 mold.edit / task.update / plan_date.approve',
  `perm_name`   VARCHAR(64)     NOT NULL                          COMMENT '权限名称',
  `module`      VARCHAR(32)     NOT NULL                          COMMENT '所属模块',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_perm_code` (`perm_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='功能权限字典';

DROP TABLE IF EXISTS `sys_role_permission`;
CREATE TABLE `sys_role_permission` (
  `role_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '角色ID',
  `perm_code`   VARCHAR(64)     NOT NULL                          COMMENT '权限编码',
  PRIMARY KEY (`role_id`,`perm_code`),
  CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `sys_role` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='角色-功能权限关联';

-- =============================================================================
-- 二、基础资料
-- =============================================================================

DROP TABLE IF EXISTS `supplier`;
CREATE TABLE `supplier` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT         COMMENT '主键',
  `supplier_code` VARCHAR(32)     NOT NULL                        COMMENT '供应商编码',
  `supplier_name` VARCHAR(100)    NOT NULL                        COMMENT '供应商名称',
  `supplier_type` VARCHAR(20)     NOT NULL                        COMMENT '类型：design外发设计 moldbase模胚 steel钢材 ht热处理 texture蚀纹 other其他外协',
  `contact_name`  VARCHAR(32)     DEFAULT NULL                    COMMENT '联系人',
  `contact_phone` VARCHAR(20)     DEFAULT NULL                    COMMENT '联系电话',
  `lead_days`     INT             NOT NULL DEFAULT 0              COMMENT '常规交期（天），用于倒排',
  `ontime_rate`   DECIMAL(5,2)    NOT NULL DEFAULT 0              COMMENT '准时率%，定时任务回写',
  `is_active`     TINYINT(1)      NOT NULL DEFAULT 1              COMMENT '是否启用：1=是 0=否',
  `remark`        VARCHAR(255)    DEFAULT NULL                    COMMENT '备注',
  `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_supplier_code` (`supplier_code`),
  KEY `idx_supplier_type` (`supplier_type`),
  CONSTRAINT `chk_supplier_type` CHECK (`supplier_type` IN ('design','moldbase','steel','ht','texture','other'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='供应商 / 外协单位';

DROP TABLE IF EXISTS `dict_process`;
CREATE TABLE `dict_process` (
  `id`                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT  COMMENT '主键',
  `process_code`         VARCHAR(32)     NOT NULL                 COMMENT '工序代码，如 PR_CNC_ROUGH',
  `process_name`         VARCHAR(32)     NOT NULL                 COMMENT '工序名称',
  `process_group`        VARCHAR(16)     NOT NULL                 COMMENT '工序分组：design设计 moldbase模胚 part零件',
  `default_assign_type`  VARCHAR(16)     NOT NULL DEFAULT 'dept'  COMMENT '默认承接方式：dept本部门 other_dept其他部门 outsource外发',
  `default_weight`       INT             NOT NULL DEFAULT 1       COMMENT '默认进度权重（近似按工时给）',
  `default_dept_id`      BIGINT UNSIGNED DEFAULT NULL             COMMENT '默认承接部门/班组',
  `need_photo`           TINYINT(1)      NOT NULL DEFAULT 0       COMMENT '完工是否必须拍照：1=必须',
  `need_qc`              TINYINT(1)      NOT NULL DEFAULT 0       COMMENT '完工后是否需质检',
  `sort_no`              INT             NOT NULL DEFAULT 0       COMMENT '排序号',
  `is_active`            TINYINT(1)      NOT NULL DEFAULT 1       COMMENT '是否启用',
  `created_at`           DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_process_code` (`process_code`),
  KEY `idx_process_group` (`process_group`),
  CONSTRAINT `chk_process_group` CHECK (`process_group` IN ('design','moldbase','part')),
  CONSTRAINT `chk_process_assign` CHECK (`default_assign_type` IN ('dept','other_dept','outsource'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工序字典';

DROP TABLE IF EXISTS `process_template`;
CREATE TABLE `process_template` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT          COMMENT '主键',
  `template_name` VARCHAR(50)    NOT NULL                         COMMENT '模板名称，如 型腔标准工艺',
  `part_type`    VARCHAR(20)     NOT NULL                         COMMENT '适用对象类型：型腔/型芯/行位/斜顶/镶件/模胚/设计自主/设计外发',
  `process_list` JSON            NOT NULL                         COMMENT '工序序列 JSON：[{"code":"PR_CNC_ROUGH","assign":"dept","weight":3},...]',
  `is_default`   TINYINT(1)      NOT NULL DEFAULT 0               COMMENT '是否该类型默认模板：1=是',
  `is_active`    TINYINT(1)      NOT NULL DEFAULT 1               COMMENT '是否启用',
  `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_tpl_part_type` (`part_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工艺模板（新建零件/模胚时一键展开工序）';

-- =============================================================================
-- 三、模具主档
-- =============================================================================

DROP TABLE IF EXISTS `mold`;
CREATE TABLE `mold` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT       COMMENT '主键',
  `mold_no`         VARCHAR(32)     NOT NULL                      COMMENT '模号，全公司唯一，业务主键',
  `current_revision` INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '当前修模次数：0=首模 R0，每次改模/修模 +1',
  `customer`        VARCHAR(64)     DEFAULT NULL                  COMMENT '客户',
  `project_name`    VARCHAR(64)     DEFAULT NULL                  COMMENT '项目/机型',
  `product_name`    VARCHAR(64)     DEFAULT NULL                  COMMENT '产品名称',
  `mold_type`       VARCHAR(16)     NOT NULL DEFAULT 'new'        COMMENT '模具类型：new新模 modify改模 copy复制模 transfer移模',
  `cavity`          VARCHAR(16)     DEFAULT NULL                  COMMENT '穴数，如 1*2',
  `tonnage`         INT             DEFAULT NULL                  COMMENT '适配注塑机吨位',
  `moldbase_spec`   VARCHAR(64)     DEFAULT NULL                  COMMENT '模架规格，如 3540×2500',
  `steel_spec`      VARCHAR(64)     DEFAULT NULL                  COMMENT '主要钢料',
  `design_mode`     VARCHAR(16)     NOT NULL DEFAULT 'inhouse'    COMMENT '设计方式：inhouse自主设计 outsourced外发设计',
  `plan_start_date` DATE            DEFAULT NULL                  COMMENT '计划开工日',
  `plan_t0_date`    DATE            DEFAULT NULL                  COMMENT '计划T0（首次试模）日期',
  `actual_t0_date`  DATE            DEFAULT NULL                  COMMENT '实际T0日期',
  `status`          VARCHAR(16)     NOT NULL DEFAULT 'not_started' COMMENT '模具状态：not_started未开工 designing设计中 purchasing采购中 processing加工中 trialing试模中 delivered已交付 paused暂停 closed结案',
  `owner_id`        BIGINT UNSIGNED DEFAULT NULL                  COMMENT '跟模工程师ID',
  `priority`        VARCHAR(8)      NOT NULL DEFAULT 'mid'        COMMENT '优先级：high/mid/low',
  `progress_pct`    DECIMAL(5,2)    NOT NULL DEFAULT 0            COMMENT '总进度%（冗余缓存，禁止手工填写，由重算任务写入）',
  `remark`          VARCHAR(500)    DEFAULT NULL                  COMMENT '备注',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '乐观锁版本号',
  `created_by`      BIGINT UNSIGNED DEFAULT NULL                  COMMENT '创建人ID',
  `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mold_no` (`mold_no`),
  KEY `idx_mold_status` (`status`),
  KEY `idx_mold_owner` (`owner_id`),
  KEY `idx_mold_t0` (`plan_t0_date`),
  CONSTRAINT `fk_mold_owner` FOREIGN KEY (`owner_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `fk_mold_creator` FOREIGN KEY (`created_by`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_mold_type` CHECK (`mold_type` IN ('new','modify','copy','transfer')),
  CONSTRAINT `chk_mold_design_mode` CHECK (`design_mode` IN ('inhouse','outsourced')),
  CONSTRAINT `chk_mold_status` CHECK (`status` IN ('not_started','designing','purchasing','processing','trialing','delivered','paused','closed')),
  CONSTRAINT `chk_mold_priority` CHECK (`priority` IN ('high','mid','low')),
  CONSTRAINT `chk_mold_progress` CHECK (`progress_pct` >= 0 AND `progress_pct` <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='模具档案（模号唯一，改模不新开模号）';

DROP TABLE IF EXISTS `mold_revision`;
CREATE TABLE `mold_revision` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT        COMMENT '主键',
  `mold_id`        BIGINT UNSIGNED NOT NULL                       COMMENT '所属模具ID',
  `revision_no`    INT UNSIGNED    NOT NULL                       COMMENT '第几次修模：0=首模 R0，1=R1，依次递增',
  `revision_reason` VARCHAR(20)    NOT NULL                       COMMENT '修模原因：customer客户设变 trial试模整改 massprod量产维修 designerr设计失误 other其他',
  `change_desc`    VARCHAR(1000)   NOT NULL                       COMMENT '修模内容描述（改了什么、改了哪些零件）',
  `design_mode`    VARCHAR(16)     NOT NULL DEFAULT 'inhouse'     COMMENT '本次设计方式：inhouse/outsourced',
  `designer_id`    BIGINT UNSIGNED DEFAULT NULL                   COMMENT '承接设计人ID',
  `plan_date`      DATE            DEFAULT NULL                   COMMENT '计划完成日',
  `actual_date`    DATE            DEFAULT NULL                   COMMENT '实际完成日',
  `est_hours`      DECIMAL(6,1)    DEFAULT NULL                   COMMENT '预估工时（小时）',
  `cost_amount`    DECIMAL(12,2)    NOT NULL DEFAULT 0             COMMENT '修模费用',
  `affects_t0`     TINYINT(1)      NOT NULL DEFAULT 0             COMMENT '是否影响T0：1=是（触发交期预警）',
  `created_by`     BIGINT UNSIGNED NOT NULL                       COMMENT '登记人ID',
  `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '登记时间',
  `updated_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_revision` (`mold_id`,`revision_no`),
  KEY `idx_rev_designer` (`designer_id`),
  CONSTRAINT `fk_rev_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rev_designer` FOREIGN KEY (`designer_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_rev_reason` CHECK (`revision_reason` IN ('customer','trial','massprod','designerr','other')),
  CONSTRAINT `chk_rev_mode` CHECK (`design_mode` IN ('inhouse','outsourced'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='修模记录（每次修模一行，与 mold.current_revision 对应）';

DROP TABLE IF EXISTS `mold_member`;
CREATE TABLE `mold_member` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `mold_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '模具ID',
  `user_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '成员用户ID',
  `relation`    VARCHAR(16)     NOT NULL DEFAULT 'process'        COMMENT '参与关系：owner跟模 design设计 purchase采购 process加工 outsource外协 qc质检 viewer只读',
  `perm_level`  VARCHAR(10)     NOT NULL DEFAULT 'view'           COMMENT '授权级别：view仅查看 edit可更新 admin可管理成员',
  `source`      VARCHAR(16)     NOT NULL DEFAULT 'assign'         COMMENT '来源：assign指派 invite邀请码 apply申请 join自动加入',
  `granted_by`  BIGINT UNSIGNED DEFAULT NULL                      COMMENT '授权人ID（谁开放的权限）',
  `granted_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授权时间',
  `expire_at`   DATETIME        DEFAULT NULL                      COMMENT '授权到期时间，NULL=长期有效',
  `is_active`   TINYINT(1)      NOT NULL DEFAULT 1                COMMENT '是否有效：1=是 0=已撤销',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_member` (`mold_id`,`user_id`,`relation`),
  KEY `idx_member_user` (`user_id`),
  KEY `idx_member_mold` (`mold_id`),
  CONSTRAINT `fk_member_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_member_user` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_member_relation` CHECK (`relation` IN ('owner','design','purchase','process','outsource','qc','viewer')),
  CONSTRAINT `chk_member_perm` CHECK (`perm_level` IN ('view','edit','admin')),
  CONSTRAINT `chk_member_source` CHECK (`source` IN ('assign','invite','apply','join'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='模具参与成员（协作授权，支持同事在我的模具内开放操作）';

DROP TABLE IF EXISTS `mold_invite`;
CREATE TABLE `mold_invite` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `mold_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '模具ID',
  `invite_code` VARCHAR(16)     NOT NULL                          COMMENT '邀请码，6位大写字母数字',
  `relation`    VARCHAR(16)     NOT NULL DEFAULT 'process'        COMMENT '加入后的参与关系',
  `perm_level`  VARCHAR(10)     NOT NULL DEFAULT 'edit'           COMMENT '加入后授权级别',
  `max_uses`    INT             NOT NULL DEFAULT 10               COMMENT '最多可使用次数，0=不限',
  `used_count`  INT             NOT NULL DEFAULT 0                COMMENT '已使用次数',
  `expire_at`   DATETIME        DEFAULT NULL                      COMMENT '邀请码失效时间',
  `created_by`  BIGINT UNSIGNED NOT NULL                          COMMENT '发起邀请人ID',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invite_code` (`invite_code`),
  KEY `idx_invite_mold` (`mold_id`),
  CONSTRAINT `fk_invite_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_invite_creator` FOREIGN KEY (`created_by`) REFERENCES `sys_user` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='协作邀请码（分享卡片扫码加入）';

-- =============================================================================
-- 四、业务对象
-- =============================================================================

DROP TABLE IF EXISTS `part`;
CREATE TABLE `part` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT          COMMENT '主键',
  `mold_id`      BIGINT UNSIGNED NOT NULL                         COMMENT '所属模具ID',
  `revision_no`  INT UNSIGNED    NOT NULL DEFAULT 0               COMMENT '所属修模次：该零件在哪一次修模中新增/变更',
  `part_no`      VARCHAR(32)     NOT NULL                         COMMENT '零件号',
  `part_name`    VARCHAR(64)     NOT NULL                         COMMENT '零件名称',
  `part_type`    VARCHAR(16)     NOT NULL                         COMMENT '零件类型：cavity型腔 core型芯 slider行位 lifter斜顶 insert镶件 ejector顶针板 cooling水路件 other其他',
  `material`     VARCHAR(32)     DEFAULT NULL                     COMMENT '材质，如 S136 / 718H / NAK80',
  `hardness`     VARCHAR(32)     DEFAULT NULL                     COMMENT '硬度要求，如 HRC48-52',
  `dimensions`   VARCHAR(64)     DEFAULT NULL                     COMMENT '主要尺寸，如 320×280×95',
  `qty`          INT             NOT NULL DEFAULT 1               COMMENT '数量',
  `is_key_part`  TINYINT(1)      NOT NULL DEFAULT 0               COMMENT '是否关键件：1=是（影响T0，进度权重×3）',
  `weight`       INT             NOT NULL DEFAULT 1               COMMENT '零件进度权重',
  `status`       VARCHAR(16)     NOT NULL DEFAULT 'pending'       COMMENT '零件状态（由工序自动汇总，禁止手填）：pending待开工 running加工中 done已完工 paused暂停',
  `remark`       VARCHAR(500)    DEFAULT NULL                     COMMENT '备注',
  `version`      INT UNSIGNED    NOT NULL DEFAULT 0               COMMENT '乐观锁版本号',
  `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_part_no` (`mold_id`,`part_no`),
  KEY `idx_part_type` (`mold_id`,`part_type`),
  CONSTRAINT `fk_part_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_part_type` CHECK (`part_type` IN ('cavity','core','slider','lifter','insert','ejector','cooling','other')),
  CONSTRAINT `chk_part_status` CHECK (`status` IN ('pending','running','done','paused'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='模具零件';

DROP TABLE IF EXISTS `moldbase_order`;
CREATE TABLE `moldbase_order` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT        COMMENT '主键',
  `order_no`       VARCHAR(32)     NOT NULL                       COMMENT '模胚单号，如 MB-2511-038',
  `mold_id`        BIGINT UNSIGNED NOT NULL                       COMMENT '关联模具ID',
  `revision_no`    INT UNSIGNED    NOT NULL DEFAULT 0             COMMENT '所属修模次',
  `supplier_id`    BIGINT UNSIGNED NOT NULL                       COMMENT '模胚供应商ID（全部外发）',
  `spec`           VARCHAR(64)     NOT NULL                       COMMENT '模胚规格，如 3540×2500×650 CI',
  `material`       VARCHAR(32)     DEFAULT NULL                   COMMENT '模胚材质，如 S50C / 45#',
  `qty`            INT             NOT NULL DEFAULT 1             COMMENT '数量',
  `po_no`          VARCHAR(32)     DEFAULT NULL                   COMMENT '采购单号',
  `po_date`        DATE            DEFAULT NULL                   COMMENT '下单日期',
  `eta_date`       DATE            DEFAULT NULL                   COMMENT '预计回厂日期',
  `arrival_date`   DATE            DEFAULT NULL                   COMMENT '实际回厂日期',
  `amount`         DECIMAL(12,2)   NOT NULL DEFAULT 0             COMMENT '金额',
  `status`         VARCHAR(16)     NOT NULL DEFAULT 'ordered'     COMMENT '状态：ordered已下单 producing供应商加工中 shipped在途 arrived已回厂 accepted验收合格 rework返修 rejected退货',
  `inspect_result` VARCHAR(16)     DEFAULT NULL                   COMMENT '回厂验收结论：pass合格 rework返修 reject退货',
  `inspect_by`     BIGINT UNSIGNED DEFAULT NULL                   COMMENT '验收人ID',
  `inspect_at`     DATETIME        DEFAULT NULL                   COMMENT '验收时间',
  `inspect_remark` VARCHAR(500)    DEFAULT NULL                   COMMENT '验收说明（尺寸超差、外观磕碰等）',
  `remark`         VARCHAR(500)    DEFAULT NULL                   COMMENT '备注',
  `version`        INT UNSIGNED    NOT NULL DEFAULT 0             COMMENT '乐观锁版本号',
  `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mb_order_no` (`order_no`),
  KEY `idx_mb_mold` (`mold_id`),
  KEY `idx_mb_supplier` (`supplier_id`),
  KEY `idx_mb_status` (`status`),
  KEY `idx_mb_eta` (`eta_date`),
  CONSTRAINT `fk_mb_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mb_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`),
  CONSTRAINT `fk_mb_inspector` FOREIGN KEY (`inspect_by`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_mb_status` CHECK (`status` IN ('ordered','producing','shipped','arrived','accepted','rework','rejected')),
  CONSTRAINT `chk_mb_inspect` CHECK (`inspect_result` IS NULL OR `inspect_result` IN ('pass','rework','reject')),
  CONSTRAINT `chk_mb_qty` CHECK (`qty` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='模胚外发单（单列管理，全部外发加工，含回厂验收）';

DROP TABLE IF EXISTS `design_task`;
CREATE TABLE `design_task` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT       COMMENT '主键',
  `mold_id`         BIGINT UNSIGNED NOT NULL                      COMMENT '所属模具ID',
  `revision_no`     INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '所属修模次',
  `design_mode`     VARCHAR(16)     NOT NULL                      COMMENT '设计方式：inhouse自主设计 outsourced外发设计',
  `supplier_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '外发设计供应商ID（design_mode=outsourced 必填）',
  `designer_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '本厂设计人ID（inhouse 必填）',
  `drawing_no`      VARCHAR(64)     DEFAULT NULL                  COMMENT '图纸编号',
  `drawing_version` VARCHAR(16)     NOT NULL DEFAULT 'V1'         COMMENT '图纸版本',
  `review_result`   VARCHAR(16)     DEFAULT NULL                  COMMENT '审图结论：pass通过 pass_mod修改后通过 redo重做',
  `reviewer_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '审图人ID',
  `review_at`       DATETIME        DEFAULT NULL                  COMMENT '审图时间',
  `review_remark`   VARCHAR(500)    DEFAULT NULL                  COMMENT '审图意见',
  `drawing_url`     VARCHAR(255)    DEFAULT NULL                  COMMENT '图纸链接（不存文件本体）',
  `status`          VARCHAR(16)     NOT NULL DEFAULT 'pending'    COMMENT '设计任务状态（由工序汇总）：pending进行中 done已完成',
  `remark`          VARCHAR(500)    DEFAULT NULL                  COMMENT '备注',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '乐观锁版本号',
  `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_design_mold_rev` (`mold_id`,`revision_no`),
  KEY `idx_design_designer` (`designer_id`),
  CONSTRAINT `fk_design_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_design_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`),
  CONSTRAINT `fk_design_designer` FOREIGN KEY (`designer_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `fk_design_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_design_mode` CHECK (`design_mode` IN ('inhouse','outsourced')),
  CONSTRAINT `chk_design_review` CHECK (`review_result` IS NULL OR `review_result` IN ('pass','pass_mod','redo')),
  CONSTRAINT `chk_design_supplier` CHECK (`design_mode` <> 'outsourced' OR `supplier_id` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设计任务（自主/外发，工序挂 task 表 target_type=design）';

DROP TABLE IF EXISTS `purchase_item`;
CREATE TABLE `purchase_item` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT       COMMENT '主键',
  `mold_id`         BIGINT UNSIGNED NOT NULL                      COMMENT '所属模具ID',
  `revision_no`     INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '所属修模次',
  `category`        VARCHAR(16)     NOT NULL                      COMMENT '品类：steel钢材 standard标准件 hotrunner热流道 cylinder油缸 cooling水路件 other其他',
  `item_name`       VARCHAR(64)     NOT NULL                      COMMENT '物料名称',
  `spec`            VARCHAR(128)    DEFAULT NULL                  COMMENT '规格型号',
  `qty`             DECIMAL(10,2)   NOT NULL DEFAULT 1            COMMENT '数量',
  `unit`            VARCHAR(8)      NOT NULL DEFAULT '件'         COMMENT '单位',
  `supplier_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '供应商ID',
  `req_date`        DATE            DEFAULT NULL                  COMMENT '需求日期（由加工计划倒排）',
  `po_no`           VARCHAR(32)     DEFAULT NULL                  COMMENT '采购单号',
  `po_date`         DATE            DEFAULT NULL                  COMMENT '下单日期',
  `eta_date`        DATE            DEFAULT NULL                  COMMENT '预计到货日期',
  `arrival_date`    DATE            DEFAULT NULL                  COMMENT '实际到货日期',
  `status`          VARCHAR(16)     NOT NULL DEFAULT 'to_apply'   COMMENT '状态：to_apply待申请 to_order待下单 ordered已下单 intransit在途 partial部分到货 arrived已入库 abnormal异常',
  `unit_price`      DECIMAL(12,2)   NOT NULL DEFAULT 0            COMMENT '单价',
  `amount`          DECIMAL(12,2)   NOT NULL DEFAULT 0            COMMENT '金额',
  `related_part_id` BIGINT UNSIGNED DEFAULT NULL                  COMMENT '关联零件ID（这批料是给哪个零件的）',
  `assignee_id`     BIGINT UNSIGNED DEFAULT NULL                  COMMENT '跟催负责人ID（用于我的待办）',
  `version`         INT UNSIGNED    NOT NULL DEFAULT 0            COMMENT '乐观锁版本号',
  `remark`          VARCHAR(500)    DEFAULT NULL                  COMMENT '备注',
  `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_pur_mold` (`mold_id`),
  KEY `idx_pur_status` (`status`),
  KEY `idx_pur_assignee` (`assignee_id`),
  KEY `idx_pur_eta` (`eta_date`),
  CONSTRAINT `fk_pur_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pur_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`),
  CONSTRAINT `fk_pur_part` FOREIGN KEY (`related_part_id`) REFERENCES `part` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_pur_assignee` FOREIGN KEY (`assignee_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_pur_category` CHECK (`category` IN ('steel','standard','hotrunner','cylinder','cooling','other')),
  CONSTRAINT `chk_pur_status` CHECK (`status` IN ('to_apply','to_order','ordered','intransit','partial','arrived','abnormal'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='采购项（清单型对象，自带状态，不进 task 表）';

-- =============================================================================
-- 五、核心表：工序
-- =============================================================================

DROP TABLE IF EXISTS `task`;
CREATE TABLE `task` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT      COMMENT '主键',
  `mold_id`          BIGINT UNSIGNED NOT NULL                     COMMENT '所属模具ID（冗余，便于按模具聚合）',
  `revision_no`      INT UNSIGNED    NOT NULL DEFAULT 0           COMMENT '所属修模次',
  `target_type`      VARCHAR(10)     NOT NULL                     COMMENT '对象类型：design设计 moldbase模胚 part零件',
  `target_id`        BIGINT UNSIGNED NOT NULL                     COMMENT '对象ID（多态外键，指向 design_task / moldbase_order / part）',
  `seq`              INT             NOT NULL DEFAULT 0           COMMENT '工序顺序号',
  `process_code`     VARCHAR(32)     NOT NULL                     COMMENT '工序代码，关联 dict_process',
  `process_name`     VARCHAR(32)     NOT NULL                     COMMENT '工序名称（冗余，避免联表）',
  `assign_type`      VARCHAR(12)     NOT NULL DEFAULT 'dept'      COMMENT '承接方式：dept本部门 other_dept其他部门 outsource外发',
  `dept_id`          BIGINT UNSIGNED DEFAULT NULL                 COMMENT '承接部门/班组ID（assign_type=other_dept 必填）',
  `supplier_id`      BIGINT UNSIGNED DEFAULT NULL                 COMMENT '外协供应商ID（assign_type=outsource 必填）',
  `assignee_id`      BIGINT UNSIGNED DEFAULT NULL                 COMMENT '承接人ID（可空=班组级任务）',
  `machine_id`       BIGINT UNSIGNED DEFAULT NULL                 COMMENT '机台/设备ID',
  `plan_start`       DATE            DEFAULT NULL                 COMMENT '计划开始日',
  `plan_end`         DATE            DEFAULT NULL                 COMMENT '计划完成日',
  `actual_start`     DATETIME        DEFAULT NULL                 COMMENT '实际开始时间',
  `actual_end`       DATETIME        DEFAULT NULL                 COMMENT '实际完成时间',
  `status`           VARCHAR(12)     NOT NULL DEFAULT 'pending'   COMMENT '状态：pending待开始 ready可开工 running进行中 done已完工 blocked阻塞 skipped不适用',
  `block_reason`     VARCHAR(255)    DEFAULT NULL                 COMMENT '阻塞原因（status=blocked 必填）',
  `block_owner`      VARCHAR(32)     DEFAULT NULL                 COMMENT '阻塞责任方（status=blocked 必填）',
  `block_eta`        DATE            DEFAULT NULL                 COMMENT '预计恢复日期',
  `qc_status`        VARCHAR(12)     NOT NULL DEFAULT 'na'        COMMENT '质检状态：na无需 wait待检 pass合格 rework返工',
  `qc_by`            BIGINT UNSIGNED DEFAULT NULL                 COMMENT '质检人ID',
  `qc_at`            DATETIME        DEFAULT NULL                 COMMENT '质检时间',
  `qty_plan`         DECIMAL(10,2)   NOT NULL DEFAULT 1           COMMENT '计划数量',
  `qty_done`         DECIMAL(10,2)   NOT NULL DEFAULT 0           COMMENT '已完成数量',
  `weight`           INT             NOT NULL DEFAULT 1           COMMENT '进度权重（取工序字典默认值，关键件×3）',
  `is_outsourced`    TINYINT(1)      NOT NULL DEFAULT 0           COMMENT '是否外发（冗余，用于外发在途统计）',
  `last_operator_id` BIGINT UNSIGNED DEFAULT NULL                 COMMENT '最后操作人ID（前端展示"最后修改：张工 10:24"）',
  `last_updated_at`  DATETIME        DEFAULT NULL                 COMMENT '最后操作时间',
  `version`          INT UNSIGNED    NOT NULL DEFAULT 0           COMMENT '乐观锁版本号',
  `remark`           VARCHAR(500)    DEFAULT NULL                 COMMENT '备注',
  `created_at`       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at`       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_task_mold`      (`mold_id`,`target_type`,`status`),
  KEY `idx_task_target`    (`target_type`,`target_id`,`seq`),
  KEY `idx_task_assignee`  (`assignee_id`,`status`),
  KEY `idx_task_dept`      (`dept_id`,`status`),
  KEY `idx_task_plan_end`  (`plan_end`),
  KEY `idx_task_outsourced`(`is_outsourced`,`status`),
  CONSTRAINT `fk_task_mold`      FOREIGN KEY (`mold_id`)     REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_task_dept`      FOREIGN KEY (`dept_id`)     REFERENCES `sys_dept` (`id`),
  CONSTRAINT `fk_task_supplier`  FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`),
  CONSTRAINT `fk_task_assignee`  FOREIGN KEY (`assignee_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_task_target`   CHECK (`target_type` IN ('design','moldbase','part')),
  CONSTRAINT `chk_task_assign`   CHECK (`assign_type` IN ('dept','other_dept','outsource')),
  CONSTRAINT `chk_task_status`   CHECK (`status` IN ('pending','ready','running','done','blocked','skipped')),
  CONSTRAINT `chk_task_qc`       CHECK (`qc_status` IN ('na','wait','pass','rework')),
  CONSTRAINT `chk_task_outsrc`   CHECK (`assign_type` <> 'outsource' OR `supplier_id` IS NOT NULL),
  CONSTRAINT `chk_task_otherdept`CHECK (`assign_type` <> 'other_dept' OR `dept_id` IS NOT NULL),
  CONSTRAINT `chk_task_block`    CHECK (`status` <> 'blocked' OR (`block_reason` IS NOT NULL AND `block_owner` IS NOT NULL)),
  CONSTRAINT `chk_task_done`     CHECK (`status` <> 'done' OR `actual_end` IS NOT NULL),
  CONSTRAINT `chk_task_dates`    CHECK (`plan_start` IS NULL OR `plan_end` IS NULL OR `plan_end` >= `plan_start`),
  CONSTRAINT `chk_task_qty`      CHECK (`qty_done` >= 0 AND `qty_plan` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工序/任务（最小更新单元，设计/模胚/零件共用）';

-- =============================================================================
-- 六、留痕与附件
-- =============================================================================

DROP TABLE IF EXISTS `progress_log`;
CREATE TABLE `progress_log` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT     COMMENT '主键',
  `mold_id`           BIGINT UNSIGNED NOT NULL                    COMMENT '所属模具ID（按模具聚合查询用）',
  `target_type`       VARCHAR(12)     NOT NULL                    COMMENT '对象类型：mold模具 mold_revision修模 design设计 moldbase模胚 part零件 task工序 purchase采购 member成员',
  `target_id`         BIGINT UNSIGNED NOT NULL                    COMMENT '对象ID',
  `action`            VARCHAR(16)     NOT NULL                    COMMENT '动作：create新增 update_status改状态 update_date改日期 assign改派 comment备注 correct更正 void作废',
  `field_diff`        JSON            DEFAULT NULL                COMMENT '字段级变更：[{"field":"status","label":"状态","old":"pending","new":"done"}]',
  `from_status`       VARCHAR(16)     DEFAULT NULL                COMMENT '变更前状态',
  `to_status`         VARCHAR(16)     DEFAULT NULL                COMMENT '变更后状态',
  `operator_id`       BIGINT UNSIGNED NOT NULL                    COMMENT '操作人ID',
  `operator_name`     VARCHAR(32)     NOT NULL                    COMMENT '操作人姓名快照（防人员变更后失真）',
  `operator_role`     VARCHAR(32)     DEFAULT NULL                COMMENT '操作人角色快照',
  `is_proxy`          TINYINT(1)      NOT NULL DEFAULT 0          COMMENT '是否代录：1=主管代班组录入（前端标红）',
  `source`            VARCHAR(16)     NOT NULL DEFAULT 'miniprogram' COMMENT '来源：miniprogram小程序 admin后台 import导入 api接口',
  `client_request_id` VARCHAR(64)     DEFAULT NULL                COMMENT '幂等键（客户端UUID），唯一索引防弱网重复提交',
  `occurred_at`       DATETIME        NOT NULL                    COMMENT '实际发生时间（补录时可早于录入时间）',
  `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '系统记录时间',
  `note`              VARCHAR(500)    DEFAULT NULL                COMMENT '备注',
  `superseded_by`     BIGINT UNSIGNED DEFAULT NULL                COMMENT '被哪条更正记录替代（NULL=该记录仍然有效）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_log_request` (`client_request_id`),
  KEY `idx_log_mold`     (`mold_id`,`created_at`),
  KEY `idx_log_target`   (`target_type`,`target_id`,`created_at`),
  KEY `idx_log_operator` (`operator_id`,`occurred_at`),
  CONSTRAINT `fk_log_mold`     FOREIGN KEY (`mold_id`)     REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_log_operator` FOREIGN KEY (`operator_id`) REFERENCES `sys_user` (`id`),
  CONSTRAINT `chk_log_target` CHECK (`target_type` IN ('mold','mold_revision','design','moldbase','part','task','purchase','member')),
  CONSTRAINT `chk_log_action` CHECK (`action` IN ('create','update_status','update_date','assign','comment','correct','void')),
  CONSTRAINT `chk_log_source` CHECK (`source` IN ('miniprogram','admin','import','api'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='变更流水（只允许 INSERT，禁止 UPDATE/DELETE）';

DROP TABLE IF EXISTS `attachment`;
CREATE TABLE `attachment` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `mold_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '所属模具ID',
  `owner_type`  VARCHAR(12)     NOT NULL                          COMMENT '归属对象类型：mold模具 task工序 part零件 moldbase模胚 design设计',
  `owner_id`    BIGINT UNSIGNED NOT NULL                          COMMENT '归属对象ID',
  `file_type`   VARCHAR(16)     NOT NULL                          COMMENT '文件类型：drawing图纸 photo完工照片 inspection检验单 other其他',
  `file_name`   VARCHAR(128)    DEFAULT NULL                      COMMENT '文件名',
  `file_url`    VARCHAR(500)    NOT NULL                          COMMENT '文件地址（云存储）',
  `thumb_url`   VARCHAR(500)    DEFAULT NULL                      COMMENT '缩略图地址',
  `file_size`   INT UNSIGNED    NOT NULL DEFAULT 0                COMMENT '文件大小（字节）',
  `uploader_id` BIGINT UNSIGNED NOT NULL                          COMMENT '上传人ID',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '上传时间',
  PRIMARY KEY (`id`),
  KEY `idx_att_owner` (`owner_type`,`owner_id`),
  KEY `idx_att_mold`  (`mold_id`),
  CONSTRAINT `fk_att_mold`     FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_att_uploader` FOREIGN KEY (`uploader_id`) REFERENCES `sys_user` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='附件（图纸/照片/检验单）';

-- =============================================================================
-- 七、通知与个人统计
-- =============================================================================

DROP TABLE IF EXISTS `notification`;
CREATE TABLE `notification` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT           COMMENT '主键',
  `user_id`     BIGINT UNSIGNED NOT NULL                          COMMENT '接收人ID',
  `mold_id`     BIGINT UNSIGNED DEFAULT NULL                      COMMENT '关联模具ID（点击跳转用）',
  `notify_type` VARCHAR(16)     NOT NULL                          COMMENT '类型：todo待办 done完工阻塞 block异常 overdue逾期 invite协作邀请 system系统',
  `title`       VARCHAR(100)    NOT NULL                          COMMENT '标题',
  `content`     VARCHAR(500)    DEFAULT NULL                      COMMENT '内容',
  `payload`     JSON            DEFAULT NULL                      COMMENT '跳转参数',
  `channel`     VARCHAR(16)     NOT NULL DEFAULT 'mp'             COMMENT '渠道：mp订阅消息 wecom企微群 inapp站内',
  `is_read`     TINYINT(1)      NOT NULL DEFAULT 0                COMMENT '是否已读',
  `read_at`     DATETIME        DEFAULT NULL                      COMMENT '阅读时间',
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_notify_user` (`user_id`,`is_read`,`created_at`),
  CONSTRAINT `fk_notify_user` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notify_mold` FOREIGN KEY (`mold_id`) REFERENCES `mold` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_notify_type` CHECK (`notify_type` IN ('todo','done','block','overdue','invite','system'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息通知';

DROP TABLE IF EXISTS `my_work_daily`;
CREATE TABLE `my_work_daily` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT        COMMENT '主键',
  `user_id`        BIGINT UNSIGNED NOT NULL                       COMMENT '用户ID',
  `stat_date`      DATE            NOT NULL                       COMMENT '统计日期（每天一行，定时任务写入）',
  `due_count`      INT             NOT NULL DEFAULT 0             COMMENT '当日应完成工序数',
  `done_count`     INT             NOT NULL DEFAULT 0             COMMENT '当日实际完成数',
  `ontime_count`   INT             NOT NULL DEFAULT 0             COMMENT '其中按时完成数',
  `overdue_count`  INT             NOT NULL DEFAULT 0             COMMENT '逾期未完成数',
  `done_hours`     DECIMAL(8,1)    NOT NULL DEFAULT 0             COMMENT '当日完成工时',
  `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '生成时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_work_user_date` (`user_id`,`stat_date`),
  CONSTRAINT `fk_work_user` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='个人工作日报统计（供"我的工作"页快速展示）';

-- =============================================================================
-- 八、视图：进度汇总 / 我的待办 / 我的工作
-- =============================================================================

-- 8.1 模具进度汇总（按工序加权：done=1, running=0.5, 其他=0）
CREATE OR REPLACE VIEW `v_mold_progress` AS
SELECT
  m.id                                   AS mold_id,
  m.mold_no,
  m.current_revision,
  m.status                               AS mold_status,
  m.plan_t0_date,
  COUNT(t.id)                            AS task_total,
  SUM(t.status = 'done')                 AS task_done,
  SUM(t.status = 'running')              AS task_running,
  SUM(t.status = 'blocked')              AS task_blocked,
  ROUND(
    SUM(t.weight * CASE t.status WHEN 'done' THEN 1 WHEN 'running' THEN 0.5 ELSE 0 END)
    / NULLIF(SUM(CASE WHEN t.status <> 'skipped' THEN t.weight ELSE 0 END), 0) * 100, 1
  )                                      AS progress_pct,
  ROUND(SUM(CASE WHEN t.target_type = 'design' THEN t.weight ELSE 0 END)
      * 100 / NULLIF(SUM(t.weight), 0), 1) AS weight_design_pct,
  ROUND(SUM(CASE WHEN t.target_type = 'moldbase' THEN t.weight ELSE 0 END)
      * 100 / NULLIF(SUM(t.weight), 0), 1) AS weight_moldbase_pct,
  ROUND(SUM(CASE WHEN t.target_type = 'part' THEN t.weight ELSE 0 END)
      * 100 / NULLIF(SUM(t.weight), 0), 1) AS weight_part_pct
FROM `mold` m
LEFT JOIN `task` t ON t.mold_id = m.id
GROUP BY m.id, m.mold_no, m.current_revision, m.status, m.plan_t0_date;

-- 8.2 零件进度
CREATE OR REPLACE VIEW `v_part_progress` AS
SELECT
  p.id                                   AS part_id,
  p.mold_id,
  p.part_no,
  p.part_name,
  p.part_type,
  p.is_key_part,
  COUNT(t.id)                            AS step_total,
  SUM(t.status = 'done')                 AS step_done,
  SUM(t.status = 'blocked')              AS step_blocked,
  ROUND(
    SUM(t.weight * CASE t.status WHEN 'done' THEN 1 WHEN 'running' THEN 0.5 ELSE 0 END)
    / NULLIF(SUM(CASE WHEN t.status <> 'skipped' THEN t.weight ELSE 0 END), 0) * 100, 1
  )                                      AS progress_pct
FROM `part` p
LEFT JOIN `task` t ON t.target_type = 'part' AND t.target_id = p.id
GROUP BY p.id, p.mold_id, p.part_no, p.part_name, p.part_type, p.is_key_part;

-- 8.3 我的待办（工序 + 采购项 UNION，统一字段）
CREATE OR REPLACE VIEW `v_my_todo` AS
SELECT
  'task'                AS src_type,
  t.id                  AS src_id,
  t.mold_id             AS mold_id,
  m.mold_no             AS mold_no,
  m.current_revision    AS revision_no,
  t.process_name        AS title,
  t.target_type         AS object_type,
  t.status              AS status,
  t.plan_end            AS due_date,
  t.assignee_id         AS owner_id,
  t.version             AS version
FROM `task` t
JOIN `mold` m ON m.id = t.mold_id
WHERE t.status IN ('pending','ready','running','blocked')
  AND t.assignee_id IS NOT NULL
UNION ALL
SELECT
  'purchase'            AS src_type,
  p.id                  AS src_id,
  p.mold_id             AS mold_id,
  m.mold_no             AS mold_no,
  m.current_revision    AS revision_no,
  CONCAT('采购：', p.item_name) AS title,
  'purchase'            AS object_type,
  p.status              AS status,
  COALESCE(p.eta_date, p.req_date) AS due_date,
  p.assignee_id         AS owner_id,
  p.version             AS version
FROM `purchase_item` p
JOIN `mold` m ON m.id = p.mold_id
WHERE p.status NOT IN ('arrived')
  AND p.assignee_id IS NOT NULL;

-- 8.4 我的工作统计（本月，按当前用户过滤时在应用层加 WHERE）
CREATE OR REPLACE VIEW `v_my_work_stat` AS
SELECT
  t.assignee_id                                              AS user_id,
  DATE_FORMAT(COALESCE(t.actual_end, t.plan_end), '%Y-%m')   AS stat_month,
  COUNT(*)                                                   AS due_count,
  SUM(t.status = 'done')                                     AS done_count,
  SUM(t.status = 'done' AND DATE(t.actual_end) <= t.plan_end) AS ontime_count,
  SUM(t.status <> 'done' AND t.plan_end < CURDATE())         AS overdue_count,
  ROUND(
    SUM(t.status = 'done' AND DATE(t.actual_end) <= t.plan_end)
    / NULLIF(SUM(t.status = 'done'), 0) * 100, 1
  )                                                          AS ontime_rate
FROM `task` t
WHERE t.assignee_id IS NOT NULL
GROUP BY t.assignee_id, DATE_FORMAT(COALESCE(t.actual_end, t.plan_end), '%Y-%m');

-- =============================================================================
-- 九、进度重算存储过程（可由定时任务或写操作后调用）
-- =============================================================================

DROP PROCEDURE IF EXISTS `sp_recalc_mold_progress`;
DELIMITER $$
CREATE PROCEDURE `sp_recalc_mold_progress`(IN p_mold_id BIGINT UNSIGNED)
BEGIN
  DECLARE v_pct DECIMAL(5,2) DEFAULT 0;

  SELECT ROUND(
           SUM(t.weight * CASE t.status WHEN 'done' THEN 1 WHEN 'running' THEN 0.5 ELSE 0 END)
           / NULLIF(SUM(t.weight), 0) * 100, 2)
    INTO v_pct
    FROM `task` t
   WHERE t.mold_id = p_mold_id;

  SET v_pct = IFNULL(v_pct, 0);

  UPDATE `mold`
     SET `progress_pct` = v_pct
   WHERE `id` = p_mold_id;

  -- 零件状态随工序自动汇总
  UPDATE `part` p
  JOIN (
    SELECT target_id,
           CASE
             WHEN SUM(status <> 'done') = 0                    THEN 'done'
             WHEN SUM(status IN ('running','done')) > 0        THEN 'running'
             ELSE 'pending'
           END AS calc_status
      FROM `task`
     WHERE mold_id = p_mold_id AND target_type = 'part'
     GROUP BY target_id
  ) calc ON calc.target_id = p.id
     SET p.`status` = calc.calc_status
   WHERE p.`mold_id` = p_mold_id;
END$$
DELIMITER ;

-- =============================================================================
-- 十、初始化数据
-- =============================================================================

SET FOREIGN_KEY_CHECKS = 1;

-- 10.1 角色
INSERT INTO `sys_role` (`role_code`,`role_name`,`data_scope`,`remark`) VALUES
('admin',    '系统管理员','all', '组织、人员、字典、模板配置；无业务数据修改权'),
('manager',  '部门主管',  'all', '全量数据；可改计划日期、审批、强制结案'),
('followup', '跟模工程师','mold','我负责的模具；可查看全环节、催办、代录'),
('designer', '设计员',    'self','我承接的设计任务'),
('buyer',    '采购员',    'dept','采购模块全字段'),
('teamlead', '班组长',    'dept','本班组工序；可批量报完工'),
('worker',   '班组成员',  'self','仅本人工序'),
('outsource','外协管理员','mold','外发工单、回厂验收'),
('qc',       '质检',      'dept','待检队列；返工判定'),
('viewer',   '只读',      'all', '老板/业务，仅看板与报表');

-- 10.2 部门
INSERT INTO `sys_dept` (`parent_id`,`dept_name`,`dept_type`,`sort_no`) VALUES
(0,'模具部','dept',1),
(1,'设计组','team',1),
(1,'CNC组','team',2),
(1,'火花机组','team',3),
(1,'线割组','team',4),
(1,'磨床组','team',5),
(1,'装配组','team',6),
(1,'采购组','team',7),
(0,'注塑车间','dept',2);

-- 10.3 工序字典（设计 / 模胚 / 零件）
INSERT INTO `dict_process`
(`process_code`,`process_name`,`process_group`,`default_assign_type`,`default_weight`,`need_photo`,`need_qc`,`sort_no`) VALUES
-- 设计
('DES_3D',      '3D分模',   'design', 'dept',       8, 0, 0, 10),
('DES_2D',      '2D出图',   'design', 'dept',       8, 0, 1, 20),
('DES_REVIEW',  '审图',     'design', 'dept',       4, 0, 0, 30),
('DES_RELEASE', '下发加工', 'design', 'dept',       2, 0, 0, 40),
-- 模胚（全部外发）
('MB_CUT',      '开料',     'moldbase','outsource', 1, 0, 0, 10),
('MB_ROUGH',    '粗加工',   'moldbase','outsource', 2, 0, 0, 20),
('MB_FINISH',   '精加工',   'moldbase','outsource', 3, 0, 0, 30),
('MB_DRILL',    '钻孔攻牙', 'moldbase','outsource', 3, 0, 0, 40),
('MB_HT',       '热处理',   'moldbase','outsource', 2, 0, 0, 50),
('MB_FIT',      '合模飞模', 'moldbase','outsource', 2, 1, 1, 60),
-- 零件
('PR_CNC_ROUGH','CNC粗加工','part',    'dept',       3, 1, 0, 10),
('PR_CNC_FINISH','CNC精加工','part',   'dept',       5, 1, 1, 20),
('PR_GRIND',    '平面磨',   'part',    'dept',       2, 0, 1, 30),
('PR_WIRE',     '线切割',   'part',    'dept',       3, 1, 1, 40),
('PR_EDM',      '火花机',   'part',    'dept',       8, 1, 1, 50),
('PR_DEEP',     '深孔钻',   'part',    'other_dept', 3, 0, 0, 60),
('PR_LATHE',    '车床',     'part',    'other_dept', 2, 0, 0, 70),
('PR_HT',       '热处理',   'part',    'outsource',  2, 0, 0, 80),
('PR_TEXTURE',  '蚀纹',     'part',    'outsource',  3, 0, 0, 90),
('PR_POLISH',   '省模抛光', 'part',    'dept',       4, 1, 0, 100),
('PR_FIT',      '配模装配', 'part',    'dept',       4, 0, 1, 110),
('PR_QC',       '检测',     'part',    'dept',       2, 0, 0, 120);

-- 10.4 工艺模板
INSERT INTO `process_template` (`template_name`,`part_type`,`process_list`,`is_default`) VALUES
('型腔标准工艺','cavity','[{"code":"PR_CNC_ROUGH","assign":"dept","weight":3},{"code":"PR_CNC_FINISH","assign":"dept","weight":5},{"code":"PR_WIRE","assign":"dept","weight":3},{"code":"PR_EDM","assign":"dept","weight":8},{"code":"PR_POLISH","assign":"dept","weight":4},{"code":"PR_FIT","assign":"dept","weight":4},{"code":"PR_QC","assign":"dept","weight":2}]',1),
('型芯标准工艺','core','[{"code":"PR_CNC_ROUGH","assign":"dept","weight":3},{"code":"PR_CNC_FINISH","assign":"dept","weight":5},{"code":"PR_GRIND","assign":"dept","weight":2},{"code":"PR_EDM","assign":"dept","weight":6},{"code":"PR_POLISH","assign":"dept","weight":4},{"code":"PR_FIT","assign":"dept","weight":4}]',1),
('镶件标准工艺','insert','[{"code":"PR_CNC_ROUGH","assign":"dept","weight":3},{"code":"PR_GRIND","assign":"dept","weight":2},{"code":"PR_WIRE","assign":"dept","weight":3},{"code":"PR_EDM","assign":"dept","weight":3}]',1),
('行位标准工艺','slider','[{"code":"PR_CNC_ROUGH","assign":"dept","weight":3},{"code":"PR_CNC_FINISH","assign":"dept","weight":4},{"code":"PR_EDM","assign":"dept","weight":6},{"code":"PR_POLISH","assign":"dept","weight":3},{"code":"PR_FIT","assign":"dept","weight":3}]',1),
('模胚外发工艺','模胚','[{"code":"MB_CUT","assign":"outsource","weight":1},{"code":"MB_ROUGH","assign":"outsource","weight":2},{"code":"MB_FINISH","assign":"outsource","weight":3},{"code":"MB_DRILL","assign":"outsource","weight":3},{"code":"MB_HT","assign":"outsource","weight":2},{"code":"MB_FIT","assign":"outsource","weight":2}]',1),
('设计自主流程','设计自主','[{"code":"DES_3D","assign":"dept","weight":8},{"code":"DES_2D","assign":"dept","weight":8},{"code":"DES_REVIEW","assign":"dept","weight":4},{"code":"DES_RELEASE","assign":"dept","weight":2}]',1),
('设计外发流程','设计外发','[{"code":"DES_3D","assign":"outsource","weight":8},{"code":"DES_2D","assign":"outsource","weight":8},{"code":"DES_REVIEW","assign":"dept","weight":4},{"code":"DES_RELEASE","assign":"dept","weight":2}]',1);

-- =============================================================================
-- 十一、典型查询示例
-- =============================================================================

-- ① 我的待办（分组）
-- SELECT * FROM v_my_todo WHERE owner_id = 3
--  ORDER BY FIELD(src_type,'task','purchase'), due_date;

-- ② 一套模具的四条线进度
-- SELECT '设计' AS line, SUM(status='done')/COUNT(*) FROM task WHERE mold_id=1 AND target_type='design'
-- UNION ALL SELECT '模胚', SUM(status='done')/COUNT(*) FROM task WHERE mold_id=1 AND target_type='moldbase'
-- UNION ALL SELECT '零件', SUM(step_done)/SUM(step_total) FROM v_part_progress WHERE mold_id=1;

-- ③ 外发在途清单
-- SELECT m.mold_no, t.process_name, s.supplier_name, t.plan_end
--   FROM task t JOIN mold m ON m.id=t.mold_id JOIN supplier s ON s.id=t.supplier_id
--  WHERE t.is_outsourced=1 AND t.status IN ('pending','ready','running');

-- ④ 逾期工序（按承接人）
-- SELECT u.real_name, COUNT(*) AS overdue_cnt
--   FROM task t JOIN sys_user u ON u.id=t.assignee_id
--  WHERE t.status NOT IN ('done','skipped') AND t.plan_end < CURDATE()
--  GROUP BY u.id ORDER BY overdue_cnt DESC;

-- ⑤ 保存工序变更（事务模板，应用层照此实现）
-- START TRANSACTION;
--   UPDATE task
--      SET status='done', actual_end=NOW(), version=version+1,
--          last_operator_id=?, last_updated_at=NOW()
--    WHERE id=? AND version=?;              -- affected_rows=0 → ROLLBACK，返回409
--   INSERT INTO progress_log
--     (mold_id,target_type,target_id,action,field_diff,from_status,to_status,
--      operator_id,operator_name,operator_role,source,client_request_id,occurred_at)
--    VALUES (?,?,?,'update_status',?,?,?,?,?,?,'miniprogram',?,NOW());
--   INSERT INTO notification (user_id,mold_id,notify_type,title) VALUES (?,?,'done',?);
-- COMMIT;
-- 随后调用 CALL sp_recalc_mold_progress(?);

-- =============================================================================
-- END OF FILE
-- =============================================================================
