# 松宝模具部 · 模号进度协同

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
- **角色权限**：主管/设计（建号·进度·承接）、文员/采购（录入·加工商）、主管/设计/采购（供应商名录）、钳工（工序步骤·流转）

## 删除模号 / 零件与工序：本人密码二次验证

- **删除模号**：主管 / 设计才有入口，且每次删除都必须再输入 **操作人本人的登录密码**。
  服务端 `POST /api/mold/del` 依次判 会话 → 操作人 → 角色 → 模号存在 → 版本 → 密码非空 → 未锁定 → 密码正确，
  验过才删并签发 `moldStamp`；绕过界面直接 `POST /api/commit` 改数据会被 403 拒绝（所有岗位一致，主管也不例外）。
- **零件与工序**：所有岗位都能新建零件；**改名 / 删除要输入一次本人登录密码**。
  新模号默认只有一件「模仁」，名称随时可改；改名会带着 `模号|P:零件:Z1..Z7` 的进度一起搬，不丢工序记录。
- 判定顺序、全部失败文案、以及"为什么以前点一下就删了"的排查结论，见
  [`docs/删除模号与零件权限.md`](docs/删除模号与零件权限.md)。

## 供应商名录：权限 + 密码 = 改删门槛

- 仅 **主管 / 设计 / 采购** 可新增、编辑、删除供应商，其余岗位只读；默认名录与自建供应商一视同仁，都能删。
- 编辑 / 删除 / 启停必须再输入 **操作人本人的登录密码**，服务端按 PBKDF2 校验，连错 5 次锁 15 分钟。
- 判定顺序、全部失败文案、Git 仓库同步的触发时机与失败处理，见 [`docs/供应商权限与仓库同步.md`](docs/供应商权限与仓库同步.md)。
- 每次改删成功都会把**全量名录快照**提交到本仓库 `data/suppliers.json`（提交信息含操作人与改动对象），
  失败不阻断业务、可点页面状态条「重试」。
- 工作台左上角品牌区可点，点一下回到首页重新选身份；首页左上角有「← 返回工作台」。

### 小程序端同步了同一套规则

- 小程序（`miniprogram/`）不再自己维护第二份名录：读 `GET /api/state`、改删走 `POST /api/supplier/op`，
  与网页共用同一套角色判定、本人密码校验和 Git 仓库同步。
- 凭证形式不同：小程序登录 `POST /api/mp/login` 拿 `sid`，之后用 `Authorization: Bearer <sid>`；
  写请求不再需要 CSRF 头（Bearer 不会被浏览器自动附带），但角色 / 密码 / 版本校验一个不少。
- 页面：供应 · 供应商名录（无权限只读、点编辑弹「无维护权限」）、我的 · 协同账号（登录 / 换号 / 退出）。
- 部署前置：小程序后台需把 `https://mold-progress-12f.pages.dev` 与 `https://jofuki.ccwu.cc` 都加入 **request 合法域名**，真机才可用；`utils/api.js` 默认走前者，连不上自动回退后者。
- 细节见 [`docs/供应商权限与仓库同步.md`](docs/供应商权限与仓库同步.md) 的「小程序端」一节。

## 落地页

`site/index.html` 为自包含静态页（logo 内嵌于 `site/assets/`），无外部依赖，可直接部署到任意静态托管（Cloudflare Pages / GitHub Pages / Netlify）。

## 两端一致性与手机端显示

- 网页端与小程序用同一套设计量（卡片 14px / 标签胶囊 / 按钮 38px·30px / 章节头 / 空状态），品牌名统一为「松宝模具部」。
- 手机端网页新增**底部标签栏**（工作台 / 模具 / 供应 / 我的，与小程序 tabBar 同序），窄屏隐藏顶栏标签；工作台补云端状态条与四宫格指标，供应三类、七道工序、在制模具的排布照小程序对齐。
- **切换身份两端都要验本人密码**：小程序点角色卡 / 身份下拉 → 登录页预选该账号；登录成功即把「正在看的人」切成登录人，`guard.js` 不再提供无密码的一键换人。
- **手机浏览器晃动专项**：窄屏表格转卡片消除横向滚动、`overscroll-behavior` 去回弹、输入框 16px 防空聚焦缩放、弹层锁背景滚动并在关闭时还原、去掉顶栏毛玻璃、`100dvh` + `safe-area` 处理地址栏与刘海、`touch-action: manipulation` 去双击缩放。
- 成因、对策与验证数据见 [`docs/两端一致性与移动端稳定性.md`](docs/两端一致性与移动端稳定性.md)。

## 自动部署（GitHub ↔ Cloudflare 永久自动同步）

> 规则：本仓库任何提交（`git push`）都会自动触发 Cloudflare Pages 重新构建部署，线上版本始终与仓库最新内容一致，无需手动发布。

| 项 | 值 |
|---|---|
| GitHub 仓库 | `FelixChang84/mold-progress` |
| 生产分支 | `main` |
| 构建输出目录 | `site` |
| Cloudflare Pages 项目 | `mold-progress` |
| 线上地址（对外主用） | `https://mold-progress-12f.pages.dev`（Cloudflare 官方域，各地运营商可达性最好） |
| 线上地址（自有域名） | `https://jofuki.ccwu.cc`（`ccwu.cc` 为免费共享后缀，个别运营商如江西移动会整段重置，仅作备用） |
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
