# 部署指南

## 一、本地运行（开发/演示）

```bash
# 1. 启动后端（零依赖，仅需 Node.js ≥ 14）
node server.js
# 监听 http://localhost:8080

# 2. 打开网页端
#    方式 A：双击 index.html（本地文件，走 http://127.0.0.1:8080 调后端）
#    方式 B：浏览器直接访问 http://localhost:8080/
```

首次启动自动在 `server/data.json` 生成 5 个演示激活码（`DKE-XXXX-XXXX-XXXX`）。

---

## 二、公网部署（支付宝真实模式必需）

支付宝异步通知回调 URL 必须**公网可达 + HTTPS**，所以真实收款需部署到服务器。

### 1. 服务器准备

- 任意有公网 IP 的 Linux/Windows 服务器，Node.js ≥ 14。
- 一个已备案的域名 + SSL 证书（阿里云/腾讯云免费证书即可）。

### 2. 部署代码

```bash
# 上传整个 Hooker 目录到服务器，例如 /opt/hooker
cd /opt/hooker
node server.js          # 直接跑
# 或用 pm2 常驻：
#   npm i -g pm2 && pm2 start server.js --name hooker && pm2 save && pm2 startup
```

### 3. HTTPS 反向代理（Nginx 示例）

```nginx
server {
    listen 443 ssl;
    server_name huoke.example.com;

    ssl_certificate     /etc/ssl/huoke.pem;
    ssl_certificate_key /etc/ssl/huoke.key;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        # 支付宝异步通知可能带较大 body
        client_max_body_size 1m;
    }
}
server {
    listen 80;
    server_name huoke.example.com;
    return 301 https://$host$request_uri;
}
```

---

## 三、支付宝真实模式配置

### 1. 申请支付宝应用

1. 登录 [支付宝开放平台](https://open.alipay.com/)（需企业/个体工商户主体）。
2. 创建应用 → 绑定「**手机网站支付 / 当面付**」能力 → 提交审核。
3. 在「开发设置」里配置：
   - **应用网关地址**：`https://huoke.example.com/`
   - **授权回调地址**：`https://huoke.example.com/`
   - **RSA2 密钥**：下载「支付宝密钥生成器」，生成**应用私钥** + **应用公钥**，把应用公钥上传到支付宝，得到**支付宝公钥**。

### 2. 填写 server/pay.config.json

```json
{
  "mode": "real",
  "appId": "2021xxxxxxxxxxxx",
  "privateKey": "MIIEvQIBADANBg...（应用私钥，单行）",
  "alipayPublicKey": "MIIBIjANBg...（支付宝公钥，单行）",
  "gateway": "https://openapi.alipay.com/gateway.do"
}
```

> 改完重启 `node server.js` 生效。`mode:"mock"` 时走本地模拟支付，用于联调。

### 3. 支付链路验证

1. 网页端「设备」页 → 充值 → 选档 → 支付。
2. 后端调 `alipay.trade.precreate` 生成二维码 → 用户扫码付款。
3. 支付宝异步 POST `/alipay/notify`（验签通过后）→ 订单置 `paid` → 按数量发放激活码。
4. 网页端「设备」页刷新可见新增激活码。

**安全要点**：
- `privateKey` 切勿提交到公开仓库。
- 回调验签已实现（RSA2），验签失败一律拒绝。
- 生产环境建议把 `pay.config.json` 权限设为仅当前用户可读。

---

## 四、数据备份

所有数据在 `server/data.json`（激活码/设备/统计/话术/任务/订单/采集线索）。

```bash
# 定时备份（Linux crontab 示例，每天 3 点）
0 3 * * * cp /opt/hooker/server/data.json /backup/data-$(date +\%F).json
```

恢复 = 停服务 → 覆盖 `server/data.json` → 启服务。

---

## 五、配置文件一览

| 文件 | 作用 |
|------|------|
| `server/data.json` | 主数据库（激活码/设备/统计/订单/线索） |
| `server/ai.config.json` | AI 话术（服务商/Key/模型/角色），网页端「智能话术」保存 |
| `server/pay.config.json` | 支付宝（mode/appId/私钥/公钥/网关） |

---

## 六、常见问题

- **后端 404 / 网页端数据加载失败**：确认后端已启动，且从 `server.js` 所在目录启动（项目根 = `__dirname`）。
- **支付宝下单返回 2001**：`pay.config.json` 未填完整（appId/privateKey/alipayPublicKey）或 `mode` 不是 `real`。
- **手机端连不上**：手机与服务器同网络，`mobile/lib/protocol.js` 的 `HOST` 指向服务器局域网 IP 或公网域名。
