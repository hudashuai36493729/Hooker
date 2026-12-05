# 获客引擎 · 自动获客软件（网页管理端 + 后端配对服务）

一款模仿 [DeekeScript/ad-deeke](https://github.com/DeekeScript/ad-deeke) 自动获客软件、**照着它的功能与配置重新实现**的获客软件。已从「纯前端演示」升级为「**网页管理端 + 后端服务 + 手机端配对协议**」三端打通的可运行版本。

> ⚠️ 代码均为自己重写（原仓库 license 为 null，不复制其代码）。真正的「自动评论 / 私信 / 点赞」仍需手机端自动化引擎（无障碍 / HID / 无线 ADB），本仓库已把**后端配对协议 + 管理端**全部打通，手机端照协议对接即可。

## 怎么运行

### 方式一：完整版（推荐，带后端）

```bash
node server.js          # 启动后端（默认端口 8080）
```

然后浏览器打开 **http://localhost:8080/** 即进入网页管理端（后端同源托管，无跨域问题）。

### 方式二：纯前端（不看后端）

直接双击 `index.html`（任务配置 / 话术库 / 采集仍可用；「设备」页会自动尝试连接 `http://127.0.0.1:8080`，未启动后端则提示未连接）。

## 三端架构

```
网页管理端(浏览器) ──/api/*──▶ 后端 server.js ──/dke/* /dkee/*──▶ 手机端(App)
   首页/话术/采集/设备/设置        设备激活/配置下发/统计落库        自动评论/私信/点赞
   └────────────────── 同源，node server.js 直接托管静态文件 ──┘
```

## 功能结构（复刻原版）

底部五栏，前四栏与 `deekeScript.json` 定义的菜单一致，`设备` 为本版新增的通道管理台：

| 栏目 | 说明 |
|------|------|
| **首页** | 按平台（抖音 / 小红书 / 快手 / 视频号）切换，展示功能分组与任务卡；点任务卡进入参数表单 |
| **话术库** | 评论 / 私信 / 回复 / 直播间弹幕话术的增删改（localStorage 持久化） |
| **采集** | 展示自动采集到的目标用户（昵称 / UID / 平台 / 跟进状态） |
| **设备** | 通道管理台：今日实时统计 + 在线设备列表 + 激活码管理（生成 / 删除 / 解绑）+ 充值（支付宝） |
| **设置** | 联系客服、功能说明、智能话术、远程控制、数据统计、上传日志等设置项 |

首页功能分组（照 `deekeScript.json` 的 `methods` 结构）：抖音 25 项、小红书 8 项、快手 5 项、视频号 3 项，共 **41 个任务**（工具箱展开为 一键取赞 / 一键取关 / 粉丝回访），**274 个表单参数**逐项复刻，字段名、默认值、提示文案保持一致。

## 后端接口

- 手机端配对协议：`/dke/login`、`/dke/checkBind`、`/dkee/config`、`/dke/getBaiduToken`、`/dke/uploadLog`、`/dke/updateApp`、`/dke/heartbeat`、`/dke/reportStats`、`/alipay/*`
- 网页管理端：`/api/overview`、`/api/codes`、`/api/devices`、`/api/stats`、`/api/speech`、`/api/tasks`（任务下发）、`/api/orders`（充值订单）
- 完整协议（请求/响应/错误码）见 **[docs/API.md](docs/API.md)**

## 端到端测试（无需手机）

```bash
node tools/phone_sim.js              # 自动取一个未用激活码跑完整流程
node tools/phone_sim.js DKE-XXXX-XXXX-XXXX
```

模拟器会依次执行 激活 → 校验 → 拉配置 → 回传统计 → 心跳，跑完后网页端「设备」页即可看到这台设备与今日统计。首次启动后端会自动生成 5 个演示激活码（打印在终端）。

## 目录结构

```
index.html         应用外壳（顶栏 + 五栏视图 + 底部菜单）
css/style.css      样式（复刻 Deeke 移动端蓝色主题）
js/config.js       任务配置数据（镜像 deekeScript.json 的任务/参数结构）
js/engine.js       渲染引擎（config 驱动：菜单/首页/任务表单/设置）
js/app.js          业务逻辑（话术库 CRUD、采集、任务保存运行、设置，localStorage 持久化）
js/backend.js      后端客户端 + 「设备」页渲染（打通 /api/*，含任务下发与充值）
server.js          后端服务（激活/配置下发/统计回传/管理接口/静态托管，零依赖）
server/data.json   后端数据（激活码/设备/统计/话术库，自动生成）
docs/API.md        配对协议文档
mobile/            手机端脚本包（AutoJS/AutoX.js：配对 + 四平台推荐流任务执行）
tools/phone_sim.js 手机模拟器（端到端测试）
_reference/        ad-deeke 源码参考 + 测试脚本（仅对照，未纳入运行）
```

## 后续可接入

- 真实 AI 话术（DeepSeek / 豆包 / 智谱）——`/dke/getBaiduToken` 已留占位
- 支付宝支付——`/alipay/*` 已实现（mock 模拟支付 + real 真实 RSA2 签名，改 `server/pay.config.json` 的 `mode` 切换）
- 手机端自动化引擎（无障碍 / HID / 无线 ADB）——`mobile/` 已提供四平台推荐流任务脚本（推荐营销 / 同城营销 / 垂直养号 / 快速涨粉 / 喜欢截流 / 赞回访），照 docs/API.md 的配对协议对接即可
