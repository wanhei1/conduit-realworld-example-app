# Code Review — Conduit Diff

**审查范围**: 工作区未提交改动（`git diff HEAD`）
**时间**: 2026-06-05
**方法**: 7 角度并行扫描 → 逐项验证

---

## 严重性说明

| 级别 | 含义 |
|------|------|
| 🔴 Critical | 主功能完全不可用 |
| 🟠 High | 功能静默失效或生产不可部署 |
| 🟡 Medium | 逻辑错误 / 安全边界缺失 |
| 🟢 Low | 工程质量问题 |

---

## 发现列表

### 1. 🔴 Migration 未执行时所有文章接口全部 500

**文件**: `backend/models/Article.js:50`

**问题**: `Article.init` 中新增 `viewsCount: DataTypes.INTEGER`，Sequelize 会将其纳入所有自动生成的 SQL（SELECT / INSERT / UPDATE）。若数据库尚未运行迁移，列不存在，PostgreSQL 抛出 `column "viewsCount" does not exist`，所有文章端点均 500。

**复现路径**:
```
已有数据库未跑迁移 →
GET /api/articles | GET /api/articles/:slug | POST /api/articles
→ Sequelize 生成含 viewsCount 的 SQL → DB 报错 → 500
```

**修复建议**: 先部署并执行迁移，再发布包含模型变更的代码；或在 CI 中强制迁移检查。

---

### 2. 🟠 AI_SERVER 硬编码为 localhost，生产环境 AI 功能完全失效

**文件**: `frontend/src/routes/AIAssistant/AIAssistant.jsx:3`

```js
const AI_SERVER = "http://localhost:8000";
```

**问题**: Vite 构建时将该字符串原样打包，非本地环境（staging / production / Docker）中所有 `fetch` 请求指向不存在的主机，静默失败，phase 跳 `error`，无有效提示。

**修复建议**:
```js
const AI_SERVER = import.meta.env.VITE_AI_SERVER ?? "http://localhost:8000";
```
在 `.env.production` 中配置 `VITE_AI_SERVER=https://your-ai-host`。

---

### 3. 🟠 viewsCount 从未被递增，永远为 0

**文件**: `backend/controllers/articles.js:154`

**问题**: `singleArticle`、`allArticles`、`articlesFeed` 均不调用 `article.increment('viewsCount')` 或任何等价操作。迁移跑通、列存在、前端展示 `阅读量：{article.viewsCount ?? 0}`，但无论访问多少次，值始终为 0。迁移、模型变更、前端渲染三部分均为无效代码。

**修复建议**: 在 `singleArticle` 中添加：
```js
await article.increment("viewsCount");
```

---

### 4. 🟡 `allReviewsDone()` 对空对象返回 true，错误展示"已审查"提示

**文件**: `frontend/src/routes/AIAssistant/AIAssistant.jsx:125`

```js
function allReviewsDone() {
  return Object.values(reviewing).every(Boolean);
}
```

**问题**: `Object.values({}).every(Boolean)` 在 JavaScript 中为 vacuous truth，结果为 `true`。当 `change_plan` 中所有条目均为 `autonomy: "auto"` 时，`reviewing` 保持 `{}`，`decompose-done` 触发后立即渲染绿色"✅ 所有改动项已审查通过"，无需用户任何操作。

**修复建议**:
```js
function allReviewsDone() {
  const keys = Object.keys(reviewing);
  return keys.length > 0 && keys.every((k) => reviewing[k]);
}
```

---

### 5. 🟡 AI 助手入口不在 isAuth 守卫内，匿名用户可访问

**文件**: `frontend/src/components/Navbar/Navbar.jsx:21`

```jsx
<NavItem text="AI 助手" icon="ion-android-star" url="/ai-assistant" />
```

**问题**: 该 NavItem 位于 `{isAuth && ...}` 块之外，所有用户（含未登录）均可见并可导航至 `/ai-assistant`。`AIAssistant.jsx` 内部无任何鉴权检查，组件完整渲染并向 `:8000` 发起请求。

**修复建议**: 将该 NavItem 移入 `{isAuth && <> ... </>}` 块，或在 `AIAssistant` 组件内部添加跳转到登录页的守卫。

---

### 6. 🟡 SSE 流结束时 buf 中残留数据被静默丢弃

**文件**: `frontend/src/routes/AIAssistant/AIAssistant.jsx:54`

```js
while (true) {
  const { done, value } = await reader.read();
  if (done) break;          // ← 直接退出，不处理 buf 剩余内容
  buf += decoder.decode(value, { stream: true });
  const lines = buf.split("\n\n");
  buf = lines.pop();
  // ...
}
// buf 中可能仍有未处理的完整事件帧
```

**问题**: 若服务端最后一帧末尾缺少 `\n\n`（协议不规范但现实存在），`done=true` 时 `buf` 中持有完整 JSON 但不会被解析。若该帧为 `decompose-done`，phase 将永久卡在 `decomposing`。

**修复建议**: 循环结束后补充处理：
```js
if (buf.trim()) {
  try { handleEvent(JSON.parse(buf.replace(/^data: /, "").trim())); } catch (_) {}
}
```

---

### 7. 🟡 `sqlite3` 作为生产依赖，允许意外切换 dialect 绕过 PG 约束

**文件**: `backend/package.json:19`

**问题**: `sqlite3` 被添加至 `dependencies`（非 `devDependencies`），而 `config.js` 中 dialect 直接读取环境变量无白名单校验。任何将 `DEV_DB_DIALECT=sqlite` 写入环境的操作均可将 Sequelize 切换到 SQLite，跳过所有 PostgreSQL 特定约束与迁移逻辑。

**修复建议**: 移至 `devDependencies`，或在 config 中添加 dialect 白名单：
```js
const ALLOWED_DIALECTS = ["postgres"];
if (!ALLOWED_DIALECTS.includes(process.env.DEV_DB_DIALECT)) throw new Error("Invalid dialect");
```

---

### 8. 🟢 `jsdom` 已安装但未配置 vitest 测试环境，DOM 测试无效

**文件**: `frontend/package.json:27`

**问题**: `jsdom` 被加入 `devDependencies`，但 `vite.config.js` 中无 `test.environment: 'jsdom'` 配置，vitest 默认以 `node` 环境运行。任何依赖 `window` / `document` 的测试均会抛出 `document is not defined`，jsdom 实际处于未激活状态。

**修复建议**: 在 `vite.config.js` 中添加：
```js
test: { environment: "jsdom" }
```

---

### 9. 🟢 `handleStart` 与 `handleAnswer` 重复 fetch+SSE 模式

**文件**: `frontend/src/routes/AIAssistant/AIAssistant.jsx:84`

**问题**: 两个函数结构完全相同——POST JSON → `readSSEStream` → catch 写入 error 事件——仅 URL 和请求体不同。任何对错误处理或请求选项的修改都需同步修改两处。

**修复建议**:
```js
async function callSSE(url, body) {
  const resp = await fetch(`${AI_SERVER}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await readSSEStream(resp);
}
// handleStart: await callSSE("/ai/start", { requirement });
// handleAnswer: await callSSE("/ai/answer", { thread_id: threadId, answer: sent });
```

---

### 10. 🟢 Spinner `setInterval` 每 120ms 触发整个组件重渲染

**文件**: `frontend/src/routes/AIAssistant/AIAssistant.jsx:26`

**问题**: `setSpinTick` 是顶层组件的 `useState` setter，每次调用均重渲染整个 `AIAssistant`（10 个状态变量 + 完整 JSX 树）。15 秒的 decompose 过程会触发约 125 次无意义的完整重渲染，仅为切换一个 braille 字符。

**修复建议**: 将 spinner 提取为独立子组件（拥有自己的 state），或改用 CSS `@keyframes` 动画完全消除 JS 开销。

---

## 总结

| # | 严重性 | 文件 | 简述 |
|---|--------|------|------|
| 1 | 🔴 Critical | `backend/models/Article.js:50` | 未跑迁移时全部文章接口 500 |
| 2 | 🟠 High | `AIAssistant.jsx:3` | localhost 硬编码，生产 AI 功能失效 |
| 3 | 🟠 High | `backend/controllers/articles.js:154` | viewsCount 从未递增，永远为 0 |
| 4 | 🟡 Medium | `AIAssistant.jsx:125` | allReviewsDone() 空对象返回 true |
| 5 | 🟡 Medium | `Navbar/Navbar.jsx:21` | AI 入口无鉴权，匿名可访问 |
| 6 | 🟡 Medium | `AIAssistant.jsx:54` | SSE 末尾帧可能丢失 |
| 7 | 🟡 Medium | `backend/package.json:19` | sqlite3 生产依赖允许绕过 PG |
| 8 | 🟢 Low | `frontend/package.json:27` | jsdom 未配置测试环境 |
| 9 | 🟢 Low | `AIAssistant.jsx:84` | fetch+SSE 模式重复两次 |
| 10 | 🟢 Low | `AIAssistant.jsx:26` | Spinner 每 120ms 全量重渲染 |
