# 获客软件 · 后端配对协议文档

本服务是「网页管理端 ↔ 后端 ↔ 手机端」三端中的**后端**，负责设备激活、配置下发（含任务参数下发）、统计回传、AI 话术生成、激活码充值（支付宝），并把数据暴露给网页管理端展示。

- 零依赖（仅 Node 内置模块），数据持久化到 `server/data.json`。
- 启动：`node server.js`（默认端口 `8080`，可用环境变量 `PORT` 覆盖）。
- 启动后网页管理端 = `http://localhost:8080/`（本服务直接托管静态文件，无需另起 web 服务）。

## 架构

```
网页管理端(浏览器) ──/api/*──▶ 后端(Node) ──/dke/* /dkee/*──▶ 手机端(App)
     │ 设备列表/激活码/统计                    │ 激活/配置下发/统计回传
     └────────────── 同一台机器上的浏览器访问 ──┘
```

## 通用约定

- 所有接口返回 JSON，统一格式：`{ "code": 0, "message": "ok", "data": {...} }`
- `code === 0` 表示成功；非 0 为业务错误。
- 跨域已开启（`Access-Control-Allow-Origin: *`），网页端用 `file://` 直接双击打开也能连上后端。

### 错误码

| code | 含义 |
|------|------|
| 0 | 成功 |
| 1001 | 激活码无效 / 不存在 |
| 1002 | 激活码已被其他设备使用 |
| 1003 | 激活码/授权已过期 |
| 1004 | 设备未授权或 token 无效 |
| 1005 | 缺少必要参数 |
| 2001 | 支付接口未配置 |
| 3001 | AI 话术生成失败 / 未配置 API Key |
| 403 / 404 / 500 | HTTP 层错误 |

---

## 一、手机端配对协议（照原版 deekeScript.json 的 apis）

手机端与后端交互的核心流程：`login`（激活绑定）→ `checkBind`（校验）→ `config`（拉配置）→ `reportStats`（回传统计）+ `heartbeat`（心跳）。

### 1. 设备激活 / 绑定

- `POST /dke/login`
- 请求体：

```json
{
  "code": "DKE-XXXX-XXXX-XXXX",
  "deviceId": "设备唯一标识(如 androidId)",
  "model": "Pixel 6",
  "brand": "Google",
  "androidVersion": "14",
  "package": "com.ss.android.ugc.aweme"
}
```

- 成功响应：`data = { token, expireAt, serverTime }`（`token` 后续所有请求都要带上）

### 2. 校验绑定状态

- `POST /dke/checkBind`
- 请求体：`{ "token": "...", "deviceId": "..." }`
- 成功响应：`data = { valid: true, expireAt, serverTime }`

### 3. 拉取配置（话术库 / 版本）

- `GET /dkee/config?token=...`
- 成功响应：

```json
{
  "speechLists": [{ "type": 0, "content": "评论话术", "enabled": true }],
  "tasks": [{ "id": "dy-推荐营销", "platform": "dy", "title": "推荐营销", "enabled": true, "params": { "watchSeconds": 8, "likeRate": 60 } }],
  "version": { "latest": "1.0.0", "url": "", "note": "" },
  "features": { "aiComment": true, "voiceComment": false, "platforms": ["douyin","xiaohongshu","kuaishou","weixin"] },
  "ai": { "enabled": false, "provider": "deepseek", "model": "deepseek-chat" }
}
```

`tasks` 是网页端「首页」点「启动」后下发的任务清单（`platform` 取 dy/xhs/ks/wx，`params` 为归一化参数，见「任务下发」一节）。手机端 `main.js` 拉到此清单后按平台逐个执行。

### 4. AI 话术状态

- `POST /dke/getBaiduToken`，请求体 `{ "token": "..." }`
- 成功响应：`data = { provider, domain, token, model }`（`token` 为 `"configured"` 或空串，代表是否已配置 API Key；真实生成走 §4a）

### 4a. AI 话术生成（手机端）

手机端任务在评论/私信前调用，由后端持 Key 调大模型生成，手机端不接触 API Key。

- `POST /dke/aiText`，请求体 `{ "token": "...", "type": 0|1, "msg": "对方资料/原文", "platform": "dy" }`
  - `type`：`0` = 私信（scene `dm`），`1` = 评论（scene `comment`）。
- 成功响应：`data = { text, provider, model }`；未配置 Key 或生成失败返回错误码 `3001`。
- AI 配置存 `server/ai.config.json`，由网页端「智能话术」设置页读写。

### 5. 上传日志

- `POST /dke/uploadLog`，请求体 `{ "token": "...", "content": "日志内容" }`
- 日志写入 `server/logs/<deviceId>-<日期>.log`

### 6. 检查更新

- `GET /dke/updateApp?token=...`
- 成功响应：`data = { latest, url, note }`

### 7. 心跳（新增）

- `POST /dke/heartbeat`，请求体 `{ "token": "..." }`
- 5 分钟内有心跳的设备在网页端显示「在线」。

### 8. 统计回传（新增）

- `POST /dke/reportStats`，请求体：

```json
{
  "token": "...",
  "date": "2026-12-02",
  "viewVideo": 120, "viewTargetVideo": 30, "zan": 80, "comment": 40,
  "zanComment": 15, "privateMsg": 20, "focus": 25, "viewUser": 90
}
```

- 8 个计数字段与原版 `statistics/statistics.js` 完全对齐。

### 9. 采集回传（新增）

评论区截流等任务会把采集到的目标用户回传，供网页端「采集」页展示。

- `POST /dke/reportLeads`，请求体：

```json
{
  "token": "...",
  "leads": [
    { "platform": "dy", "nickname": "小明爱分享", "content": "评论内容", "source": "评论区截流" }
  ]
}
```

- 成功响应：`data = { added: 2 }`（`added` = 实际新增条数）。
- 服务端按 `platform+uid`（无 uid 则 `platform+nickname`）去重。
- 每条落库：`{ id, platform, uid, nickname, content, source, deviceId, at }`。

### 10. 支付接口（支付宝）

支付走「预下单 → 支付 → 异步通知」三步，支持 `mock`（本地模拟）与 `real`（真实支付宝）两种模式，由 `server/pay.config.json` 的 `mode` 决定（缺省 `mock`；真实接入填 `appId/privateKey/alipayPublicKey` 并置 `mode:"real"`）。

- `POST /alipay/getToken` → `data = { token }`（支付 token 占位）。
- `POST /alipay/createOrder`，请求体 `{ amount, codeCount, durationDays }`：
  - `mock`：直接返回 `data = { orderNo, amount, payUrl }`，`payUrl` 指向 `/api/orders/mock-pay?orderNo=xx`。
  - `real`：调用支付宝 `alipay.trade.precreate`（RSA2 签名），返回 `data = { orderNo, amount, qrCode }`。
- `POST /alipay/notify`（支付宝异步回调，表单体 `out_trade_no` + `trade_status`）→ 验签后 `TRADE_SUCCESS` 触发发码，返回纯文本 `success`。

---

## 二、网页管理端接口

### 概览

- `GET /api/overview`
- 返回：`{ deviceCount, onlineCount, today: {8项统计}, codesTotal, codesUnused, speechCount }`

### 激活码

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/codes` | 列出全部激活码 |
| POST | `/api/codes` | 批量生成，请求体 `{ count, durationDays }` |
| DELETE | `/api/codes?code=xxx` | 删除未使用的激活码 |

### 设备

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/devices` | 列出已绑定设备（含 `online` 字段） |
| DELETE | `/api/devices?deviceId=xxx` | 解绑设备（同时释放激活码、清除其统计） |

### 统计 / 话术库

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/stats?date=YYYY-MM-DD` | 某日全设备聚合统计（缺省今日） |
| GET | `/api/speech` | 读取话术库 |
| POST | `/api/speech` | 保存话术库，请求体 `{ speeches: [{type,content,enabled}] }` |
| GET | `/api/leads` | 列出采集到的目标用户（评论区截流等回传，倒序） |

### 任务下发（新增）

网页端「首页」点「启动」会把任务参数下发到后端，手机端 `main.js` 拉 `/dkee/config` 时取 `tasks` 字段执行。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tasks` | 列出全部下发任务 |
| POST | `/api/tasks` | 保存/覆盖任务（按 `id` 幂等 upsert） |
| DELETE | `/api/tasks?id=xxx` | 删除任务 |

任务请求体：

```json
{
  "id": "dy-推荐营销", "platform": "dy", "method": "推荐营销", "title": "推荐营销",
  "enabled": true,
  "params": {
    "watchSeconds": 8, "keyword": "创业,赚钱", "likeRate": 60, "commentRate": 30,
    "focusRate": 10, "privateRate": 5, "commentAreaZanRate": 0,
    "sex": [], "minAge": 0, "maxAge": 60, "hours": ["10", "11", "12"]
  }
}
```

`params` 已由网页端 `js/backend.js` 的 `normalizeTaskParams()` 归一化为手机端可直接消费的字段：`watchSeconds`(观看秒数) / `keyword`(关键词,逗号分隔) / `likeRate` `commentRate` `focusRate` `privateRate` `commentAreaZanRate`(百分比) / `sex` `minAge` `maxAge` `hours`(筛选) ；原始表单值保留在 `_raw`。

### 订单 / 充值（新增）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/orders` | 列出全部订单 |
| POST | `/api/orders/mock-pay?orderNo=xxx` | mock 模式下模拟支付成功并发码 |

### AI 话术配置 / 生成（新增）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/ai/config` | 读 AI 配置（`apiKey` 不下发，只回 `hasKey`） |
| POST | `/api/ai/config` | 保存 AI 配置 `{ provider, model, apiKey, baseUrl, enabled, genSettings }` |
| POST | `/api/ai/generate` | 测试生成，请求体 `{ scene, material }` → `{ text, provider, model }` |

- 支持 `deepseek` / `doubao`(豆包) / `zhipu`(智谱) / `openai` 四家，`baseUrl` 缺省按 provider 自动取域名。
- `genSettings` 里的 `role/industry/tone/length/direction/goal/requiredWords/forbiddenWords` 用于组装提示词（照原版 `service/baiduWenxin.js`）。
- 未配置 Key 时生成类接口统一返回错误码 `3001`。

### 健康检查

- `GET /health` → `{ status: "up" }`

---

## 三、数据模型（server/data.json）

```json
{
  "codes":  [{ "code":"DKE-...", "durationDays":30, "usedBy":null, "createdAt":0, "usedAt":null }],
  "devices":[{ "deviceId":"...", "token":"...", "model":"...", "brand":"...", "androidVersion":"...",
               "package":"...", "boundAt":0, "expireAt":0, "lastSeenAt":0 }],
  "stats":  { "<deviceId>": { "<date>": { "viewVideo":0, "...":0 } } },
  "speech": [{ "type":0, "content":"...", "enabled":true }],
  "tasks":  [{ "id":"dy-推荐营销", "platform":"dy", "method":"推荐营销", "title":"推荐营销", "enabled":true, "params":{...}, "updatedAt":0 }],
  "orders": [{ "orderNo":"HUO...", "amount":99, "codeCount":1, "durationDays":30, "status":"paid|pending", "createdAt":0, "paidAt":0 }],
  "leads":  [{ "id":"...", "platform":"dy", "uid":null, "nickname":"...", "content":"...", "source":"评论区截流", "deviceId":"...", "at":0 }],
  "version":{ "latest":"1.0.0", "url":"", "note":"" }
}
```

- `type`：`0` = 评论话术，`1` = 私信话术。
- `online`：`now - lastSeenAt < 5 分钟` 视为在线（运行时计算，不落盘）。
- AI 话术配置独立存 `server/ai.config.json`：`{ provider, model, apiKey, baseUrl, enabled, genSettings }`（`apiKey` 明文仅存服务端，任何接口都不下发）。

---

## 四、端到端测试

手机端尚未开发，用内置模拟器验证整条链路：

```bash
node tools/phone_sim.js              # 自动取一个未用激活码跑完整流程
node tools/phone_sim.js DKE-XXXX-XXXX-XXXX  # 指定激活码
```

模拟器会依次执行：激活 → 校验 → 拉配置 → 回传统计 → 心跳，并在网页端「设备」页看到这台设备与今日统计。

### 充值链路测试（mock 模式）

```bash
curl -X POST http://localhost:8080/alipay/createOrder \
  -H "Content-Type: application/json" \
  -d "{\"amount\":99,\"codeCount\":1,\"durationDays\":30}"
# 取返回的 payUrl，访问 /api/orders/mock-pay?orderNo=... 模拟支付成功；
# 随后 GET /api/orders 里该单 status 变 paid，且 /api/codes 新增对应激活码。
```

网页端「设备」页「充值」面板已内置三档（99/199/499 元），mock 模式点「模拟支付」即可走完整发码流程。
