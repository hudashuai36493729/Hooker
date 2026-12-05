/* =========================================================================
 * 手机模拟器 —— 模拟一台手机走完整配对链路，验证后端协议
 *
 * 用法：
 *   node tools/phone_sim.js                       # 自动取一个未用激活码
 *   node tools/phone_sim.js DKE-XXXX-XXXX-XXXX   # 指定激活码
 *   node tools/phone_sim.js --host http://1.2.3.4:8080 [激活码]
 *
 * 流程：激活 → 校验 → 拉配置 → 回传统计 → 心跳
 * ========================================================================= */
"use strict";

const http = require("http");
const crypto = require("crypto");

const HOST = process.argv.includes("--host")
  ? process.argv[process.argv.indexOf("--host") + 1]
  : (process.env.HOST || "http://localhost:8080");
const ARG_CODE = process.argv.filter((a) => /^DKE-|^[A-F0-9-]{8,}$/i.test(a)).pop();

/* ---------- HTTP 请求工具 ---------- */
function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(path, HOST);
    const data = body ? JSON.stringify(body) : null;
    const r = http.request(
      {
        method,
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        headers: data
          ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          let parsed = {};
          try { parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) {}
          resolve({ status: res.statusCode, body: parsed });
        });
      }
    );
    r.on("error", reject);
    if (data) r.write(data);
    r.end();
  });
}

function line(label, obj) {
  console.log("  " + label + "：");
  console.log("    " + JSON.stringify(obj, null, 2).replace(/\n/g, "\n    "));
}

/* ---------- 主流程 ---------- */
async function main() {
  const deviceId = "sim-" + crypto.randomBytes(4).toString("hex");
  const rand = (n) => Math.floor(Math.random() * n);
  let code = ARG_CODE;

  console.log("======================================================");
  console.log("  手机模拟器  deviceId=" + deviceId);
  console.log("  后端地址：" + HOST);
  console.log("======================================================");

  // 0. 未指定激活码时，从管理接口取一个未用激活码
  if (!code) {
    const r = await req("GET", "/api/codes");
    const unused = (r.body.data || []).filter((c) => !c.usedBy);
    if (!unused.length) {
      console.log("✗ 没有未使用的激活码。请先在后端生成：POST /api/codes {count:5, durationDays:30}");
      process.exit(1);
    }
    code = unused[0].code;
  }
  console.log("\n[1] 使用激活码：" + code);

  // 1. 激活 / 绑定
  const login = await req("POST", "/dke/login", {
    code,
    deviceId,
    model: "Pixel 6",
    brand: "Google",
    androidVersion: "14",
    package: "com.ss.android.ugc.aweme",
  });
  if (login.body.code !== 0) {
    console.log("✗ 激活失败：" + login.body.message);
    process.exit(1);
  }
  const token = login.body.data.token;
  line("激活成功，拿到 token", login.body.data);

  // 2. 校验绑定
  const check = await req("POST", "/dke/checkBind", { token, deviceId });
  line("校验绑定", check.body.data);

  // 3. 拉配置
  const cfg = await req("GET", "/dkee/config?token=" + token);
  line("拉取配置（话术库 " + (cfg.body.data.speechLists || []).length + " 条）", cfg.body.data);

  // 4. 回传统计
  const stats = await req("POST", "/dke/reportStats", {
    token,
    date: new Date().toISOString().slice(0, 10),
    viewVideo: 80 + rand(80),
    viewTargetVideo: 20 + rand(20),
    zan: 50 + rand(50),
    comment: 20 + rand(30),
    zanComment: 10 + rand(15),
    privateMsg: 5 + rand(15),
    focus: 15 + rand(20),
    viewUser: 40 + rand(60),
  });
  line("回传统计", stats.body.data);

  // 5. 心跳
  const hb = await req("POST", "/dke/heartbeat", { token });
  line("心跳", hb.body.data);

  console.log("\n✅ 完整链路跑通！现在打开 http://localhost:8080/ 的「设备」页即可看到这台设备与今日统计。");
}

main().catch((e) => {
  console.error("✗ 运行出错：" + e.message);
  console.error("  请确认后端已启动：node server.js");
  process.exit(1);
});
