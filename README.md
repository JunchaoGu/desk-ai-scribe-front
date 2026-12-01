# 墙记 · 前端（desk-ai-scribe-front）

「墙记」单用户个人习惯复盘系统前端。Vue 3 + TypeScript + Vite + Tailwind CSS v4 + Naive UI + Pinia。
数据接口抽象为 `src/api` 统一入口：**mock 模式开箱即用**，联调时切换 `VITE_API_MODE=http`。

## 5 分钟跑起来

```bash
npm install
npm run dev        # 默认 mock 模式（VITE_API_MODE=mock），打开 http://localhost:5173
npm run test       # 单元测试（vitest）
npm run build      # 类型检查 + 生产构建（含 PWA：sw.js / manifest）
npm run preview    # 本地预览生产构建（PWA 安装入口只在构建产物上生效）
```

环境变量（项目根 `.env`，或构建时传入）：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `VITE_API_MODE` | `mock` | `mock` = 内置模拟后端（种子数据 2026 全年）；`http` = 真实后端（见下） |
| `VITE_API_BASE` | — | http 模式下的后端基础地址，如 `http://127.0.0.1:8000` |

调试钩子（仅 dev）：控制台 `window.api`（全部接口）、`window.pinia`。

## 目录结构

```
src/
  api/                  # 数据层唯一入口（组件只允许经 src/api 访问数据）
    index.ts            # VITE_API_MODE 切换 mock/http
    types.ts            # 全部数据结构（与后端契约一致）
    schema.ts           # zod 运行时校验（mock/http 共用，单题降级 unsupported）
    errors.ts           # ApiError
    mock/               # 模拟后端（评分、种子数据、提案 apply/revert、流式聊天）
    http/index.ts       # 真实后端空壳（联调时实现）
  stores/               # Pinia：checkin / wall / habits / goals / coach
  composables/          # useCheckinDraft（草稿） / useChartTheme（图表主题） / useDataStatus（状态轮询）
  components/
    common/             # 统一状态组件：ErrorBlock / EmptyBlock
    wall/               # 打卡墙 ContributionWall（53×7 热力格、键盘导航）
    checkin/            # AchievementBoard / CheckinPanel / DayDrawer / QuestionRenderer / SaveResultModal
    plans/              # PlansView 的今日便签编辑区 + 历史便签列表（点击回看）
    goals/  insights/  coach/   # 目标页、洞察页（ECharts + InsightPreview）、教练对话页
  views/                # HomeView / PlansView / GoalsView / InsightsView / CoachView / SettingsView
  router/index.ts       # 路由（/plans /goals /insights /coach /settings 懒加载）
  lib/                  # date(dayjs 约定) / error / markdown / echarts / lucideMap / draftCleanup
  styles/               # tokens.css（设计令牌，深浅主题）+ main.css
tests/                  # vitest 单测
public/                 # PWA 图标（scripts/gen-pwa-icons.mjs 生成，无第三方依赖）
```

## 开发硬规则

- 组件**绝不计算官方分数/统计/预测**，只做格式化与排序；评分只在 `src/api/mock/`（即「后端」侧）实现。
- 数据一律经 `src/api` 的 `LifelogApi` 获取，组件不得直连 localStorage/网络。
- 日期一律 dayjs 的 `'YYYY-MM-DD'` 字符串（`src/lib/date.ts`），周一起始；业务逻辑禁用 `new Date(string)`。
- **未记录(null) ≠ 0 分**：图表折线断开、文案显示「未记录」，视觉上区分。
- 颜色/圆角/间距/字体一律用 `src/styles/tokens.css` 的 CSS 变量，禁止硬编码。
- 每个数据视图三态齐全：加载骨架（`.skeleton-pulse` 全局类）/ 错误重试（`ErrorBlock`）/ 空状态（`EmptyBlock`）。
- 所有交互元素可键盘操作、有 aria 描述；选项组用 `role=radiogroup`/`role=group`。

## 接入真实后端（当前进度）

`src/api/http/index.ts` 已打通打卡核心链路，其余能力暂由 mock 兜底：

| 方法 | 当前数据来源 |
| --- | --- |
| `getWall(year)` | `GET /api/checkins?year=YYYY`（MySQL） |
| `getDay(date)` | `GET /api/checkins/{date}`（MySQL） |
| `getCheckinForm(date)` | 表单定义仍用 mock；`log` 改为 MySQL |
| `saveCheckin(date, submission)` | `POST /api/checkins/{date}`（写 MySQL + Excel） |
| `getTodaySummary()` | `GET /api/checkins` 的 `summary`（MySQL） |
| `getHabits` / goals / plans / report / chat / proposals | mock 兜底 |

启动联调：

```bash
# 1) 后端
cd ../desk-ai-scribe-backend
docker compose up -d
./start.sh                     # http://127.0.0.1:8000

# 2) 前端
cd ../desk-ai-scribe-front
# .env：VITE_API_MODE=http、VITE_API_BASE=http://127.0.0.1:8000
npm run dev
```

当前限制：

- 后端 CORS 仅放行 `localhost` / `127.0.0.1` 的任意端口；用局域网 IP 访问时需要后端同步放开。
- 评分与表单快照尚未接入：打卡墙按「当天非空答案数」着色（1→1 档 … ≥4→4 档），不是官方分；
  `getDay` 的 `score` 为 `null`，表单快照用 mock 的 v1/v2 兜底。
- 休假、目标、洞察、教练、便签仍走 mock；切回 `VITE_API_MODE=mock` 可恢复纯前端演示。

### 接口清单（LifelogApi）

| 方法 | 说明 |
| --- | --- |
| `getHabits()` | 习惯定义列表（含打分维度 habitId） |
| `getWall(year)` | 全年 logs + scores（打卡墙热力） |
| `getCheckinForm(date)` | 表单 + 当日日志 + 模式（today/makeup/readonly） |
| `saveCheckin(date, submission)` | 保存打卡 → SaveResult |
| `getDay(date)` | 单日记忆卡：log/score/feedback/form 快照 |
| `getTodaySummary()` | 连续天数 / 最长连续 / 今年累计 / 近30天完成 / 周均分 / 完整度 / 今日总分 |
| `setVacation(date, on)` | 休假开关（不计入断档） |
| `getGoals(period)` / `saveGoal` / `deleteGoal` | 目标 CRUD + 进度 |
| `getPlan(date)` / `savePlan` / `getPlanHistory()` | 今日规划便签：读取 / 覆盖保存 / 历史（倒序，含今天） |
| `getReportStats(range)` | 洞察页图表数据（7d/4w/1m/12w） |
| `streamChat(sessionDate, text, signal)` | 教练对话流（ChatStreamEvent） |
| `applyFormChange` / `rejectFormChange` / `revertFormChange` | 改题提案三态动作 |
| `getFormHistory()` | 题目版本记录（设置页） |
| `getDataStatus()` | 数据状态：ok / retrying / file_locked |

### CheckinForm 下发契约（重点）

- `CheckinForm.version` 是**表单版本号**，任何题目增删改都必须递增；`updatedAt` 随版本更新。
- 客户端按 `version` 判断草稿迁移（见 `useCheckinDraft`）：按**题目 id** 保留已有答案，消失的题目标记清除。
- `getDay(date)` 返回的 `form` 是**该日期保存时的表单快照**，不得替换为当前表单——日记忆卡回看历史日期必须展示当时的题目。
- 提案流程：`streamChat` 里带 `proposal` 的助手消息 → 用户点「应用修改」才调用 `applyFormChange`；
  未应用前**表单不得变化**；`revertFormChange` 撤销后版本号继续递增。
- 所有字段类型以 `src/api/types.ts` 为准（TS 类型即契约）。

## PWA

`vite-plugin-pwa`（`registerType: autoUpdate`）：`npm run build` 后产物含 `sw.js` 与 `manifest.webmanifest`。
用 `npm run preview`（或任意静态托管）打开后，Edge/Chrome 地址栏出现「安装应用」，安装后以独立窗口运行。
开发模式不注册 Service Worker（`devOptions.enabled: false`），避免干扰热更新。
