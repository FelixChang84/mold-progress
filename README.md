# 松宝工模部 · 模号进度协同

面向注塑模具部的模号全流程协同工具：主管建号、设计判定承接方式、采购与文员登记模胚与热流道外发、钳工按工序更新进度，自动汇总每套模具的完成率。

## 目录结构

| 目录 | 说明 |
|---|---|
| `miniprogram/` | 微信小程序（原生，10 页 4 Tab），本机 localStorage 持久化 + 8 人协作名额（可改） |
| `site/` | 网页落地页（静态单页，观感与小程序一致），部署于 Cloudflare Pages |
| `db/` | PostgreSQL 建表脚本（21 表 4 视图 1 存储过程）+ 热流道外发补丁 |
| `docs/` | 方案设计、原型说明、职责分工、小程序整合说明、上线发布指南 |
| `prototype/` | 单文件交互原型（`index.html`） |
| `tracking/` | 模号进度跟踪台账（单文件，带 localStorage） |

## 核心模型

- **工序级台账**：进度 = Σ(权重 × 完成系数) / Σ权重（done=1，doing=0.5）
- **模胚单列** `moldbase_order`；改模用 `mold_revision(mold_id, revision_no)`，模号全局唯一
- **零件 7 道工序**：钻孔 → 车床 → CNC → 铜公放电 → 慢走丝 → 快走丝 → 钳工装配
- **六段主流程** S1~S6：建档开工 → 设计图纸 → 报价定外发 → 加工执行 → 钳工装配 → 试模交付
- **角色权限**：主管/设计（建号·进度·承接）、文员/采购（录入·加工商·供应商）、钳工（工序步骤·流转）

## 落地页

`site/index.html` 为自包含静态页（logo 内嵌于 `site/assets/`），无外部依赖，可直接部署到任意静态托管（Cloudflare Pages / GitHub Pages / Netlify）。

## 自动部署（GitHub ↔ Cloudflare 永久自动同步）

> 规则：本仓库任何提交（`git push`）都会自动触发 Cloudflare Pages 重新构建部署，线上版本始终与仓库最新内容一致，无需手动发布。

| 项 | 值 |
|---|---|
| GitHub 仓库 | `FelixChang84/mold-progress` |
| 生产分支 | `main` |
| 构建输出目录 | `site` |
| Cloudflare Pages 项目 | `mold-progress` |
| 线上地址 | `https://jofuki.ccwu.cc`（别名 `https://mold-progress-12f.pages.dev`） |
| Cloudflare Worker（API） | `mold-progress-api`（绑定 D1 `mold-progress-db`） |

### 触发方式
Cloudflare Pages「Settings → Builds & deployments」已绑定本 GitHub 仓库（source.type=github），监听 `main` 分支，输出目录为 `site`。**只需 push，构建与发布自动完成。**

### 更新路径
| 改动 | 操作 |
|---|---|
| 改前端页面/交互 | 改 `site/js/app.js` 或 `site/index.html` → push |
| 改业务逻辑 | 改 `site/js/store.js` → 重跑 esbuild 打包 `site/js/bundle.js` → push |
| 改后端 API | 改 `worker/` → `wrangler deploy` |
| 改 D1 表结构/数据 | `wrangler d1 execute --remote` 或 D1 REST API |

> 成本原则：全程使用免费额度（Cloudflare Pages / Workers / D1 免费档 + GitHub 免费仓库），不引入收费云服务。
