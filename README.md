# Hooker · 自动获客软件

> 短视频平台（抖音 / 小红书 / 快手 / 视频号）自动获客工具——**网页管理端 + 后端服务 + 手机端自动化** 三端打通。
>
> 📖 完整项目介绍见 **[docs/项目介绍.md](docs/项目介绍.md)**（功能、架构、真机部署、能力边界）。

🖥️ **在线演示**：[https://hudashuai36493729.github.io/Hooker/](https://hudashuai36493729.github.io/Hooker/)（网页管理端展示版）

📦 **下载**：[GitHub Release 下载](https://github.com/hudashuai36493729/Hooker/releases/latest)

## 🖼️ 界面预览

<div align="center">
  <img src="docs/screenshots/01-home.jpg" width="48%" alt="首页（四平台任务）" />
  <img src="docs/screenshots/02-scripts.jpg" width="48%" alt="话术库" />
  <img src="docs/screenshots/03-collect.jpg" width="48%" alt="采集列表" />
  <img src="docs/screenshots/04-settings.jpg" width="48%" alt="设置" />
</div>

## 这是什么

Hooker 照着 [DeekeScript/ad-deeke](https://github.com/DeekeScript/ad-deeke) 的功能与配置结构**原创重写**（原仓库 license 为 null，不复制其代码），实现：

- **网页管理端**：浏览器打开即用，任务配置 / 话术库 / 采集列表 / 设备管理 / 数据统计 / 充值。
- **后端服务**：零依赖 Node.js，负责激活码、任务下发、统计落库、AI 话术、支付订单。
- **手机端**：AutoX.js 自动化脚本，真机执行「搜索账号 → 进主页 → 遍历作品 → 看评论 → 点赞/评论/关注/私信 → 采集回传」。

## 本地运行

> 💡 只想看看界面、不想装环境？直接点顶部的 **[在线演示](https://hudashuai36493729.github.io/Hooker/)**（GitHub Pages 静态展示版，打开即看）。
> 以下步骤是**在本地运行完整版**（需要 Node.js，含后端服务与手机端脚本），`localhost` 只对运行它的本机有效，别人打不开。

```bash
node server.js
# 启动后在本地浏览器打开 http://localhost:8080/
```

首次启动自动生成 5 个演示激活码并打印在终端。无手机时可跑模拟器：

```bash
node tools/phone_sim.js
```

## 功能结构

底部五栏，与原版 `deekeScript.json` 的菜单一致，`设备` 为本版新增的通道管理台：

| 栏目 | 说明 |
|---|---|
| **首页** | 四平台切换，41 个任务卡 → 参数表单 → 保存并运行（下发手机） |
| **话术库** | 评论 / 私信 / 回复 / 弹幕话术的增删改 |
| **采集** | 自动采集到的目标用户（昵称 / UID / 平台 / 跟进状态） |
| **设备** | 今日统计 + 在线设备 + 激活码管理 + 充值（支付宝 mock/real） |
| **设置** | 联系客服、功能说明、智能话术（DeepSeek/豆包/智谱）、数据统计等 |

首页任务：抖音 25 项、小红书 8 项、快手 5 项、视频号 3 项，共 **41 个任务、274 个表单参数**，字段名/默认值/提示文案与原版对齐。

### 真机验证状态

| 能力 | 状态 |
|---|---|
| 评论区截流 / 视频截流 / UID 私信 / 直播间弹幕（抖音） | ✅ 真机验证通过 |
| 评论截流 II 等其余脚本化任务 | 🔶 脚本已实现，待按机型校准 |
| 小红书 / 快手 / 视频号任务 | 🔶 通用框架，控件需校准 |
| 一键取赞 / 一键取关 / 粉丝回访等 | ○ 仅表单，未接执行脚本 |

## 后端接口

- 手机配对：`/dke/login`、`/dke/checkBind`、`/dkee/config`、`/dke/getBaiduToken`、`/dke/heartbeat`、`/dke/reportStats`、`/dke/reportLeads`、`/alipay/*`
- 网页管理：`/api/overview`、`/api/codes`、`/api/devices`、`/api/stats`、`/api/speech`、`/api/tasks`、`/api/orders`
- 完整协议见 **[docs/API.md](docs/API.md)**

## 真机部署（安卓）

1. 手机安装 **AutoX.js** 并开启无障碍（<https://github.com/kkevsekk1/AutoX/releases>）。
2. 把 `mobile/` 整个传到手机 `Scripts/`（保持 `lib/`、`tasks/`、`tools/` 结构）。
3. 改 `mobile/lib/protocol.js` 的 `HOST` 为电脑局域网 IP，`mobile/main.js` 的 `CODE` 为激活码。
4. 先跑 `mobile/tools/selftest.js` 自检，全 PASS 后跑 `mobile/main.js`。
5. 网页端选任务参数 → 保存并运行 → 重启 `main.js` 拉任务。

详见 **[docs/DEVICE.md](docs/DEVICE.md)**。

## 目录结构

```
index.html            应用外壳
css/style.css         样式（粉白柔光风 UI）
js/config.js          任务配置数据（41 任务 / 274 参数）
js/engine.js          渲染引擎（config 驱动）
js/app.js             业务逻辑（localStorage 持久化）
js/backend.js         后端客户端 + 设备页渲染
server.js             后端服务（零依赖 Node http）
server/data.json      运行时数据（自动生成，不入库）
docs/API.md           配对协议
docs/DEVICE.md        真机部署与控件校准
docs/抖音控件校准表.md  抖音控件坐标校准表
docs/项目介绍.md        完整项目介绍
mobile/               手机端 AutoX.js 脚本包
tools/phone_sim.js    手机模拟器（端到端测试）
```

## 能力边界

本项目是「抖音 4 个核心获客流程真机验证通过」的**可运行原型**，不是全部 41 个任务都已真机适配。详情与免责声明见 [docs/项目介绍.md](docs/项目介绍.md)。

## 免责声明

仅供个人学习与技术研究。使用自动化工具操作短视频平台可能违反平台用户协议，存在账号限流/封禁风险；请在合规前提下谨慎使用，后果由使用者自行承担。
