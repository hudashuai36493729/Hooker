/* =========================================================================
 * 获客软件 —— 后端服务（设备激活 + 配置下发 + 统计回传 + 网页管理端）
 *
 * 零依赖，只用 Node 内置模块（http/fs/path/crypto/url）。
 * 启动：node server.js            （默认端口 8080，可用 PORT 环境变量覆盖）
 *
 * 两套接口：
 *  A. 手机端配对协议（照原版 deekeScript.json 的 apis 字段）：/dke/*  /dkee/*  /alipay/*
 *  B. 网页管理端接口：/api/*
 *  C. 静态托管：直接在本服务上打开 http://localhost:8080 就是网页端
 *
 * 数据持久化到 server/data.json（JSON 文件，无数据库）。
 * 完整协议说明见 docs/API.md。
 * ========================================================================= */
"use strict";

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = parseInt(process.env.PORT || "8080", 10);
const ROOT = __dirname;                          // 项目根目录（server.js 所在处）
const DATA_DIR = path.join(ROOT, "server");
const DATA_FILE = path.join(DATA_DIR, "data.json");
const LOG_DIR = path.join(DATA_DIR, "logs");
const AI_FILE = path.join(DATA_DIR, "ai.config.json");

// AI 大模型默认域名（OpenAI 兼容 /chat/completions）
const AI_DEFAULT_DOMAIN = {
  deepseek: "https://api.deepseek.com",
  doubao: "https://ark.cn-beijing.volces.com/api/v3",
  zhipu: "https://open.bigmodel.cn/api/paas/v4",
  openai: "https://api.openai.com/v1",
};

/* =========================================================================
 * 数据层
 * ========================================================================= */
let db = null;

function seedData() {
  const codes = [];
  for (let i = 0; i < 5; i++) {
    codes.push({
      code: genCode(),
      durationDays: 30,
      usedBy: null,
      createdAt: now(),
      usedAt: null,
    });
  }
  return {
    codes,
    devices: [],                       // [{ deviceId, token, model, brand, androidVersion, package, boundAt, expireAt, lastSeenAt }]
    stats: {},                         // { [deviceId]: { [date]: { viewVideo, viewTargetVideo, zan, comment, zanComment, privateMsg, focus, viewUser } } }
    speech: [                          // 话术库（下发到手机端，type: 0=评论 1=私信）
      { type: 0, content: "学到了，讲得太好了，已关注！", enabled: true },
      { type: 0, content: "这个思路很赞，方便交流一下吗？", enabled: true },
      { type: 1, content: "你好，看到你的留言，我们这边有相关方案，方便聊聊吗？", enabled: true },
      { type: 1, content: "感谢点赞，有什么问题随时找我～", enabled: true },
    ],
    tasks: [],                         // 网页端下发的获客任务（平台/方法/参数/启停）
    orders: [],                        // 充值订单（支付宝）
    leads: [],                         // 手机端采集回传的目标用户（评论区截流等）
    version: { latest: "1.0.0", url: "", note: "首个版本" },
  };
}

function load() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    db = JSON.parse(raw);
    if (!db.codes) db.codes = [];
    if (!db.devices) db.devices = [];
    if (!db.stats) db.stats = {};
    if (!db.speech) db.speech = [];
    if (!db.version) db.version = { latest: "1.0.0", url: "", note: "" };
    if (!db.tasks) db.tasks = [];
    if (!db.orders) db.orders = [];
    if (!db.leads) db.leads = [];
  } catch (e) {
    db = seedData();
    save();
    console.log("[server] 首次启动，已生成 5 个演示激活码：");
    db.codes.forEach((c) => console.log("        " + c.code + "（" + c.durationDays + " 天）"));
  }
}

function save() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
}

/* =========================================================================
 * 工具
 * ========================================================================= */
function now() {
  return Date.now();
}

function todayStr(offsetDays) {
  const d = new Date();
  if (offsetDays) d.setDate(d.getDate() + offsetDays);
  const p = (n) => (n < 10 ? "0" : "") + n;
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function genToken() {
  return crypto.randomBytes(24).toString("hex");
}

function genCode() {
  // 卡密格式：DKE-XXXX-XXXX-XXXX（大写十六进制）
  const part = () => crypto.randomBytes(2).toString("hex").toUpperCase();
  return "DKE-" + part() + "-" + part() + "-" + part();
}

function daysToMs(days) {
  return (days || 0) * 86400000;
}

function isOnline(device) {
  return device.lastSeenAt && now() - device.lastSeenAt < 5 * 60 * 1000; // 5 分钟内视为在线
}

/* ---------- HTTP 响应 ---------- */
function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

function ok(res, data) {
  send(res, 200, { code: 0, message: "ok", data: data === undefined ? null : data });
}

function fail(res, code, message, status) {
  send(res, status || 200, { code: code, message: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error("请求体不是合法 JSON"));
      }
    });
    req.on("error", reject);
  });
}

/* ---------- 鉴权：根据 token + deviceId 找设备并校验有效期 ---------- */
function authDevice(token, deviceId) {
  const d = db.devices.find((x) => x.token === token && (!deviceId || x.deviceId === deviceId));
  if (!d) return { error: 1004, message: "设备未授权或 token 无效" };
  if (d.expireAt && now() > d.expireAt) return { error: 1003, message: "授权已过期" };
  return { device: d };
}

/* =========================================================================
 * 手机端配对协议（A）
 * ========================================================================= */

// 设备激活 / 绑定（原版 apis: type=bind, url=/dke/login）
async function dkeLogin(req, res) {
  const b = await readBody(req);
  const { code, deviceId, model, brand, androidVersion, package: pkg } = b;
  if (!code || !deviceId) return fail(res, 1005, "缺少激活码 code 或设备标识 deviceId");

  const cd = db.codes.find((c) => c.code === (code + "").trim().toUpperCase());
  if (!cd) return fail(res, 1001, "激活码无效");
  if (cd.usedBy && cd.usedBy !== deviceId) return fail(res, 1002, "激活码已被其他设备使用");
  if (cd.usedAt && cd.usedAt + daysToMs(cd.durationDays) < now()) return fail(res, 1003, "激活码已过期");

  // 复用或新发 token
  let device = db.devices.find((x) => x.deviceId === deviceId);
  const token = device && device.token ? device.token : genToken();
  const expireAt = now() + daysToMs(cd.durationDays);

  if (device) {
    Object.assign(device, { token, model, brand, androidVersion, package: pkg, expireAt, lastSeenAt: now() });
  } else {
    device = { deviceId, token, model, brand, androidVersion, package: pkg, boundAt: now(), expireAt, lastSeenAt: now() };
    db.devices.push(device);
  }

  cd.usedBy = deviceId;
  cd.usedAt = now();
  save();
  return ok(res, { token, expireAt, serverTime: now() });
}

// 校验绑定状态（原版 apis: type=checkBind, url=/dke/checkBind）
async function dkeCheckBind(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token, b.deviceId);
  if (r.error) return fail(res, r.error, r.message);
  r.device.lastSeenAt = now();
  save();
  return ok(res, { valid: true, expireAt: r.device.expireAt, serverTime: now() });
}

// 配置下发（原版 apis: type=config, url=/dkee/config）
function dkeeConfig(req, res, query) {
  const r = authDevice(query.token);
  if (r.error) return fail(res, r.error, r.message);
  return ok(res, {
    speechLists: db.speech.filter((s) => s.enabled !== false).map((s) => ({ type: s.type, content: s.content, enabled: s.enabled !== false })),
    version: db.version,
    features: {
      aiComment: true,
      voiceComment: false,
      platforms: ["douyin", "xiaohongshu", "kuaishou", "weixin"],
    },
    ai: (function () { const c = loadAIConfig(); return { enabled: !!c.enabled && !!c.apiKey, provider: c.provider, model: c.model }; })(),
    tasks: db.tasks.filter((t) => t.enabled !== false),   // 下发启用的获客任务
  });
}

// =========================================================================
// AI 话术（DeepSeek / 豆包 / 智谱，OpenAI 兼容 /chat/completions）
// =========================================================================
function loadAIConfig() {
  const d = {
    provider: "deepseek", model: "deepseek-chat", apiKey: "", baseUrl: "", enabled: false,
    genSettings: { role: "", industry: "通用百搭", tone: "活泼幽默", length: "中等（10-30字）",
      direction: "", goal: "提升互动", requiredWords: "", forbiddenWords: "" },
  };
  try {
    if (fs.existsSync(AI_FILE)) Object.assign(d, JSON.parse(fs.readFileSync(AI_FILE, "utf8")));
  } catch (e) { console.error("[ai] 读取配置失败：", e.message); }
  return d;
}
function saveAIConfig(cfg) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AI_FILE, JSON.stringify(cfg, null, 2), "utf8");
}

// 只保留能直接发出去的一条话术（照原版 baiduWenxin.cleanContent）
function cleanAIContent(content) {
  if (!content) return "";
  let text = String(content).trim();
  text = text.replace(/^["“「『]+|["”」』]+$/g, "");
  text = text.replace(/^(回复|评论|私信)\s*[:：]\s*/, "");
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) if (lines[i].trim()) return lines[i].trim();
  return "";
}

// 组装提示词（照原版 baiduWenxin.getSystemPrompt + getSceneTask）
function buildAIPrompt(scene, material, g) {
  const scenes = {
    "comment": "任务：根据下面的原文写一条公开评论。原文是视频文案时，评论这条视频；原文是别人的评论时，回复这条评论。不要写成私信。",
    "dm": "任务：给对方写一条主动私信开场。对方还没说话，这不是在回复某句话。不要评论年龄和性别。没有资料时，只写一句普通打招呼。",
    "reply-comment": "任务：回复下面这条评论。先接住这条评论在说的内容，写成一条能直接发出去的评论回复。",
    "reply-dm": "任务：回复下面这条私信。先接住对方刚刚说的那件事，再考虑引导目标。",
  };
  let p = "";
  if (g.role) p += "角色：" + g.role + "。话术要符合这个身份，不要自报身份。\n";
  if (g.industry && g.industry !== "通用百搭") p += "行业：" + g.industry + "。用这个行业里真人会说的话，不要写行业介绍。\n";
  if (g.tone) p += "语言风格：" + g.tone + "\n";
  if (g.direction) p += "内容倾向：" + g.direction + "。这只决定语气，原文情绪不同时以原文为准。\n";
  if (g.goal) p += "引导目标：" + g.goal + "。只能在贴合原文之后轻轻带一下，不能脱离原文硬广。\n";
  if (g.length) p += (scene === "dm" || scene === "reply-dm" ? "私信字数" : "评论字数") + "：" + g.length + "\n";
  if (g.requiredWords) p += "必带词：" + g.requiredWords + "。整句里自然带上其中至少一个，不要单独罗列。\n";
  if (g.forbiddenWords) p += "禁用词：" + g.forbiddenWords + "。绝对不能出现。\n";
  p += "\n" + (scenes[scene] || scenes.comment) + "\n";
  p += "内容规则：\n1. 只根据下面给出的原文来写，不编造原文里没有的价格、功效、地址、库存和承诺\n2. 对方没问的事情不要主动答复\n3. 不要复述“原文为空、资料为空”这类提示\n";
  p += "输出规则：\n1. 只输出一条可以直接发出去的话\n2. 不要选项、解释、分点、换行\n3. 不要出现“比如、例如、可以这样、回复：、评论：”\n4. 像真人随手打的字，简短自然";
  p += "\n\n" + (material || "原文：（空）。写一条简短自然的公开评论，不要提及原文是空的。");
  return p;
}

// 调用大模型生成话术，返回 Promise<{ok, text|message}>
function generateAIText(scene, material, cfg) {
  return new Promise((resolve) => {
    if (!cfg || !cfg.apiKey) return resolve({ ok: false, message: "未配置 AI API Key（server/ai.config.json）" });
    if (!cfg.model) return resolve({ ok: false, message: "未配置 AI 模型" });
    const domain = (cfg.baseUrl || AI_DEFAULT_DOMAIN[cfg.provider] || AI_DEFAULT_DOMAIN.deepseek).replace(/\/+$/, "");
    const url = domain + "/chat/completions";
    const body = JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: "你是获客软件的话术助手，只输出一条能直接发送的话。" },
        { role: "user", content: buildAIPrompt(scene, material, cfg.genSettings || {}) },
      ],
      stream: false,
      temperature: 0.8,
    });
    let u;
    try { u = new URL(url); } catch (e) { return resolve({ ok: false, message: "AI 域名无效：" + url }); }
    const req = https.request({
      hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cfg.apiKey, "Content-Length": Buffer.byteLength(body) },
    }, (res) => {
      let chunks = "";
      res.on("data", (c) => chunks += c);
      res.on("end", () => {
        try {
          const data = JSON.parse(chunks);
          if (data.error) return resolve({ ok: false, message: "大模型错误：" + (data.error.message || JSON.stringify(data.error)) });
          const choice = data.choices && data.choices[0];
          let content = choice && choice.message && choice.message.content;
          if (!content && choice && choice.text) content = choice.text;
          if (Array.isArray(content)) content = content.map((x) => (typeof x === "string" ? x : (x && x.text))).filter(Boolean).join("\n");
          const text = cleanAIContent(typeof content === "string" ? content : "");
          resolve(text ? { ok: true, text } : { ok: false, message: "大模型返回为空" });
        } catch (e) {
          resolve({ ok: false, message: "响应解析失败：" + e.message + "（原始：" + chunks.slice(0, 200) + "）" });
        }
      });
    });
    req.on("error", (e) => resolve({ ok: false, message: "请求失败：" + e.message }));
    req.setTimeout(20000, () => { req.destroy(); resolve({ ok: false, message: "请求超时" }); });
    req.write(body);
    req.end();
  });
}

// 网页端 AI 配置：GET/POST /api/ai/config（不下发 apiKey，只返回 hasKey）
async function apiAiConfigGet(req, res) {
  const c = loadAIConfig();
  return ok(res, { provider: c.provider, model: c.model, baseUrl: c.baseUrl || AI_DEFAULT_DOMAIN[c.provider], hasKey: !!c.apiKey, genSettings: c.genSettings });
}
async function apiAiConfigSave(req, res) {
  const b = await readBody(req);
  const c = loadAIConfig();
  if (b.provider && AI_DEFAULT_DOMAIN[b.provider]) c.provider = b.provider;
  if (typeof b.model === "string" && b.model) c.model = b.model;
  if (typeof b.apiKey === "string") c.apiKey = b.apiKey.trim();
  if (typeof b.baseUrl === "string") c.baseUrl = b.baseUrl.trim();
  if (typeof b.enabled === "boolean") c.enabled = b.enabled;
  if (b.genSettings && typeof b.genSettings === "object") c.genSettings = Object.assign(c.genSettings, b.genSettings);
  saveAIConfig(c);
  return ok(res, { provider: c.provider, model: c.model, hasKey: !!c.apiKey });
}

// 网页端生成测试：POST /api/ai/generate { scene, material }
async function apiAiGenerate(req, res) {
  const b = await readBody(req);
  const c = loadAIConfig();
  const r = await generateAIText(b.scene || "comment", b.material || "", c);
  if (!r.ok) return fail(res, 3001, r.message);
  return ok(res, { text: r.text, provider: c.provider, model: c.model });
}

// 手机端 AI 话术：POST /dke/aiText { token, type, msg, platform }  type 0=私信 1=评论
async function dkeAiText(req, res) {
  const b = await readBody(req);
  const a = authDevice(b.token);
  if (a.error) return fail(res, a.error, a.message);
  const c = loadAIConfig();
  const platforms = ["抖音", "小红书", "快手", "视频号"];
  const type = b.type === 0 || b.type === "0" ? 0 : 1;
  const scene = type === 0 ? "dm" : "comment";
  let material;
  if (b.msg) material = (type === 0 ? "对方资料：" : "原文：") + b.msg;
  else material = type === 0 ? "对方资料：（空）。写一条自然的打招呼，不要提及资料是空的。" : "原文：（空）。写一条自然的公开评论，不要提及原文是空的。";
  const r = await generateAIText(scene, material + "\n当前平台：" + (platforms[b.platform] || "抖音"), c);
  if (!r.ok) return fail(res, 3001, r.message);
  return ok(res, { text: r.text });
}

// AI 话术状态（原版 apis: type=aiSpeechToken, url=/dke/getBaiduToken）
// 返回 AI 配置状态（不下发 apiKey），真实生成走 /dke/aiText
async function dkeGetBaiduToken(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token);
  if (r.error) return fail(res, r.error, r.message);
  const c = loadAIConfig();
  return ok(res, {
    provider: c.provider,
    domain: c.baseUrl || AI_DEFAULT_DOMAIN[c.provider],
    token: c.apiKey ? "configured" : "",   // 空=未配置 API Key
    model: c.model,
  });
}

// 上传日志（原版 apis: type=uploadLog, url=/dke/uploadLog）
async function dkeUploadLog(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token);
  if (r.error) return fail(res, r.error, r.message);
  const file = path.join(LOG_DIR, r.device.deviceId + "-" + todayStr() + ".log");
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(file, "[" + new Date().toISOString() + "] " + (b.content || "") + "\n", "utf8");
  return ok(res, { ok: true });
}

// 检查更新（原版 apis: type=updateApp, url=/dke/updateApp）
function dkeUpdateApp(req, res, query) {
  const r = authDevice(query.token);
  if (r.error) return fail(res, r.error, r.message);
  return ok(res, db.version);
}

// 心跳（新增，用于网页端显示「在线」状态）
async function dkeHeartbeat(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token);
  if (r.error) return fail(res, r.error, r.message);
  r.device.lastSeenAt = now();
  save();
  return ok(res, { expireAt: r.device.expireAt, serverTime: now() });
}

// 统计回传（新增，把手机端当日计数上报，供网页端数据统计展示）
const STAT_KEYS = ["viewVideo", "viewTargetVideo", "zan", "comment", "zanComment", "privateMsg", "focus", "viewUser"];
async function dkeReportStats(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token);
  if (r.error) return fail(res, r.error, r.message);

  const date = b.date || todayStr();
  if (!db.stats[r.device.deviceId]) db.stats[r.device.deviceId] = {};
  const bucket = db.stats[r.device.deviceId][date] || {};
  STAT_KEYS.forEach((k) => {
    const v = parseInt(b[k], 10);
    if (!isNaN(v)) bucket[k] = v;
  });
  db.stats[r.device.deviceId][date] = bucket;
  r.device.lastSeenAt = now();
  save();
  return ok(res, { ok: true });
}

// 采集回传（新增：手机端评论区截流等采集到的目标用户，供网页端「采集」页展示）
async function dkeReportLeads(req, res) {
  const b = await readBody(req);
  const r = authDevice(b.token);
  if (r.error) return fail(res, r.error, r.message);

  const arr = Array.isArray(b.leads) ? b.leads : [];
  let added = 0;
  arr.forEach((lead) => {
    if (!lead || !lead.nickname) return;
    const nickname = String(lead.nickname).trim();
    const uid = String(lead.uid || "").trim();
    // 去重：优先 platform+uid，其次 platform+nickname（仅当无 uid）
    const exists = db.leads.some((x) => {
      if (uid && x.uid === uid && x.platform === lead.platform) return true;
      return (!uid && !x.uid && x.nickname === nickname && x.platform === lead.platform);
    });
    if (exists) return;
    db.leads.push({
      id: crypto.randomBytes(6).toString("hex"),
      platform: String(lead.platform || ""),
      uid: uid || null,
      nickname: nickname,
      content: String(lead.content || "").slice(0, 500),
      source: String(lead.source || "采集"),
      deviceId: r.device.deviceId,
      at: now(),
    });
    added++;
  });
  r.device.lastSeenAt = now();
  if (added) save();
  return ok(res, { added });
}

/* =========================================================================
 * 支付宝充值（原版 createOrder 链路）
 *  mock 模式：可完整跑通（下单 → 模拟支付 → 发放激活码）
 *  real 模式：真实支付宝当面付，需在 server/pay.config.json 配置应用密钥
 * ========================================================================= */
const PAY_CONFIG = {
  mode: "mock",              // mock=模拟支付；real=真实支付宝
  appId: "",                 // 支付宝开放平台 appId
  privateKey: "",            // 应用私钥（PKCS8，RSA2）
  alipayPublicKey: "",       // 支付宝公钥
  gateway: "https://openapi.alipay.com/gateway.do",
};
function loadPayConfig() {
  try {
    const f = path.join(DATA_DIR, "pay.config.json");
    if (fs.existsSync(f)) Object.assign(PAY_CONFIG, JSON.parse(fs.readFileSync(f, "utf8")));
  } catch (e) { console.error("[server] 读取 pay.config.json 失败：", e.message); }
}
loadPayConfig();

function genOrderNo() {
  return "HUO" + now().toString() + crypto.randomBytes(3).toString("hex").toUpperCase();
}

// RSA2 签名 / 验签（支付宝统一用 RSA-SHA256）
function rsaSign(content, privateKeyPem) {
  const s = crypto.createSign("RSA-SHA256");
  s.update(content, "utf8"); s.end();
  return s.sign(privateKeyPem, "base64");
}
function rsaVerify(content, signature, publicKeyPem) {
  const v = crypto.createVerify("RSA-SHA256");
  v.update(content, "utf8"); v.end();
  return v.verify(publicKeyPem, signature, "base64");
}

// 构造并签名支付宝请求参数（参数按 key 排序 + URL 编码 + RSA2 签名）
function buildAlipayRequest(method, bizContent) {
  const common = {
    app_id: PAY_CONFIG.appId, method, format: "JSON", charset: "utf-8",
    sign_type: "RSA2", version: "1.0",
    timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "+08:00"),
    biz_content: JSON.stringify(bizContent),
  };
  const keys = Object.keys(common).sort();
  const unsigned = keys.map((k) => k + "=" + encodeURIComponent(common[k])).join("&");
  return { params: Object.assign({}, common, { sign: rsaSign(unsigned, PAY_CONFIG.privateKey) }), unsigned };
}

// POST 到支付宝网关（真实模式用）
function alipayPost(params) {
  return new Promise((resolve, reject) => {
    const https = require("https");
    const body = Object.keys(params).map((k) => k + "=" + encodeURIComponent(params[k])).join("&");
    const req = https.request({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8", "Content-Length": Buffer.byteLength(body) } }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve(data));
    });
    req.on("error", reject);
    req.write(body); req.end();
  });
}

// 支付 token（原版 apis: type=getToken, url=/alipay/getToken）
async function alipayGetToken(req, res) {
  const b = await readBody(req);
  if (PAY_CONFIG.mode === "real" && !PAY_CONFIG.appId) return fail(res, 2001, "支付宝未配置，请在 server/pay.config.json 填入 appId/privateKey");
  return ok(res, { token: genToken(), expireAt: now() + 5 * 60 * 1000, mode: PAY_CONFIG.mode });
}

// 创建订单（原版 apis: type=createOrder, url=/alipay/createOrder）
async function alipayCreateOrder(req, res) {
  const b = await readBody(req);
  const amount = parseFloat(b.amount) || 0;
  const codeCount = Math.min(Math.max(parseInt(b.codeCount, 10) || 1, 1), 100);
  const durationDays = Math.max(parseInt(b.durationDays, 10) || 30, 1);
  if (amount <= 0) return fail(res, 1005, "缺少订单金额 amount");

  const orderNo = genOrderNo();
  db.orders.push({ orderNo, amount, codeCount, durationDays, status: "pending", createdAt: now(), paidAt: null, codes: [] });
  save();

  if (PAY_CONFIG.mode === "real") {
    if (!PAY_CONFIG.appId || !PAY_CONFIG.privateKey || !PAY_CONFIG.alipayPublicKey) {
      db.orders[db.orders.length - 1].status = "failed";   // 配置缺失，订单标记失败
      save();
      return fail(res, 2001, "支付宝未完整配置：需在 server/pay.config.json 填入 appId/privateKey/alipayPublicKey 且 mode=real");
    }
    const biz = { out_trade_no: orderNo, total_amount: amount.toFixed(2), subject: "获客激活码 x" + codeCount + "（" + durationDays + " 天）" };
    const reqObj = buildAlipayRequest("alipay.trade.precreate", biz);
    let qrCode = null, raw = "";
    try {
      raw = await alipayPost(reqObj.params);
      const resp = JSON.parse(raw);
      qrCode = (resp.alipay_trade_precreate_response || {}).qr_code || null;
    } catch (e) { raw = "支付宝网关请求失败：" + e.message; }
    return ok(res, { orderNo, amount, mode: "real", qrCode, raw: raw.slice(0, 800) });
  }

  return ok(res, { orderNo, amount, mode: "mock", payUrl: "/api/orders/mock-pay?orderNo=" + orderNo });
}

// 支付宝异步通知（真实支付回调；支付宝要求返回纯文本 success）
async function alipayNotify(req, res) {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  await new Promise((r) => req.on("end", r));
  const raw = Buffer.concat(chunks).toString("utf8");

  // rawParams 保留原始（未解码）值用于验签；params 解码值用于业务
  const rawParams = {};
  const params = {};
  raw.split("&").forEach((kv) => {
    const i = kv.indexOf("=");
    if (i <= 0) return;
    const k = kv.slice(0, i);
    const v = kv.slice(i + 1);
    rawParams[k] = v;
    try { params[k] = decodeURIComponent(v); } catch (e) { params[k] = v; }
  });

  // 真实模式验签（RSA2）：剔除 sign/sign_type，key 排序拼原始编码值，用支付宝公钥验签
  if (PAY_CONFIG.mode === "real") {
    const sign = rawParams.sign;
    const unsigned = Object.keys(rawParams)
      .filter((k) => k !== "sign" && k !== "sign_type")
      .sort()
      .map((k) => k + "=" + rawParams[k])
      .join("&");
    const okSign = sign && PAY_CONFIG.alipayPublicKey && rsaVerify(unsigned, sign, PAY_CONFIG.alipayPublicKey);
    if (!okSign) {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("fail");
    }
  }

  if (params.out_trade_no && (params.trade_status === "TRADE_SUCCESS" || params.trade_status === "TRADE_FINISHED")) {
    completeOrder(params.out_trade_no);
  }
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  return res.end("success");
}

// 订单支付完成：标记已付 + 发放激活码
function completeOrder(orderNo) {
  const order = db.orders.find((o) => o.orderNo === orderNo);
  if (!order || order.status === "paid") return null;
  order.status = "paid";
  order.paidAt = now();
  for (let i = 0; i < order.codeCount; i++) {
    const c = { code: genCode(), durationDays: order.durationDays, usedBy: null, createdAt: now(), usedAt: null };
    db.codes.push(c);
    order.codes.push(c.code);
  }
  save();
  return order;
}

function apiOrdersList(req, res) {
  return ok(res, db.orders.slice().reverse());
}

async function apiOrdersMockPay(req, res, query) {
  let orderNo = query.orderNo || "";
  if (!orderNo) { try { orderNo = (await readBody(req)).orderNo || ""; } catch (e) {} }
  const order = completeOrder(orderNo);
  if (!order) return fail(res, 1005, "订单不存在或已支付");
  return ok(res, { orderNo: order.orderNo, status: order.status, amount: order.amount, codes: order.codes });
}

/* =========================================================================
 * 任务下发（网页端 → 服务端 → 手机端）
 * ========================================================================= */
function apiTasksList(req, res) {
  return ok(res, db.tasks);
}

async function apiTasksSave(req, res) {
  const b = await readBody(req);
  if (!b || !b.title) return fail(res, 1005, "缺少任务参数 title");
  const id = String(b.id || (b.platform || "") + "-" + (b.method || "") + "-" + (b.title || ""));
  const rec = {
    id, platform: b.platform || "", method: b.method || "", title: b.title,
    params: b.params || {}, enabled: b.enabled !== false, updatedAt: now(),
  };
  const idx = db.tasks.findIndex((t) => t.id === id);
  if (idx >= 0) db.tasks[idx] = rec; else db.tasks.push(rec);
  save();
  return ok(res, rec);
}

function apiTasksDelete(req, res, query) {
  const id = query.id || "";
  const before = db.tasks.length;
  db.tasks = db.tasks.filter((t) => t.id !== id);
  save();
  return ok(res, { removed: before - db.tasks.length });
}

/* =========================================================================
 * 网页管理端接口（B）
 * ========================================================================= */

function aggregateStats(date) {
  const out = {};
  STAT_KEYS.forEach((k) => (out[k] = 0));
  Object.keys(db.stats).forEach((did) => {
    const bucket = db.stats[did][date];
    if (!bucket) return;
    STAT_KEYS.forEach((k) => (out[k] += bucket[k] || 0));
  });
  return out;
}

function apiOverview(req, res) {
  const devices = db.devices.map((d) => ({ ...d, online: isOnline(d) }));
  const unused = db.codes.filter((c) => !c.usedBy).length;
  return ok(res, {
    deviceCount: db.devices.length,
    onlineCount: devices.filter((d) => d.online).length,
    today: aggregateStats(todayStr()),
    codesTotal: db.codes.length,
    codesUnused: unused,
    speechCount: db.speech.filter((s) => s.enabled !== false).length,
  });
}

function apiCodesList(req, res) {
  return ok(res, db.codes.map((c) => ({
    code: c.code,
    durationDays: c.durationDays,
    usedBy: c.usedBy,
    createdAt: c.createdAt,
    usedAt: c.usedAt,
  })));
}

async function apiCodesCreate(req, res) {
  const b = await readBody(req);
  const count = Math.min(Math.max(parseInt(b.count, 10) || 1, 1), 100);
  const durationDays = Math.max(parseInt(b.durationDays, 10) || 30, 1);
  const created = [];
  for (let i = 0; i < count; i++) {
    const c = { code: genCode(), durationDays, usedBy: null, createdAt: now(), usedAt: null };
    db.codes.push(c);
    created.push(c.code);
  }
  save();
  return ok(res, { created, count, durationDays });
}

function apiCodesDelete(req, res, query) {
  const code = (query.code || "").trim().toUpperCase();
  const idx = db.codes.findIndex((c) => c.code === code);
  if (idx < 0) return fail(res, 1001, "激活码不存在");
  if (db.codes[idx].usedBy) return fail(res, 1002, "激活码已使用，不能删除");
  db.codes.splice(idx, 1);
  save();
  return ok(res, { ok: true });
}

function apiDevicesList(req, res) {
  return ok(res, db.devices.map((d) => ({ ...d, online: isOnline(d) })));
}

function apiDevicesDelete(req, res, query) {
  const deviceId = query.deviceId || "";
  const idx = db.devices.findIndex((d) => d.deviceId === deviceId);
  if (idx < 0) return fail(res, 1004, "设备不存在");
  db.devices.splice(idx, 1);
  delete db.stats[deviceId];
  // 释放激活码，便于重新测试
  db.codes.forEach((c) => {
    if (c.usedBy === deviceId) { c.usedBy = null; c.usedAt = null; }
  });
  save();
  return ok(res, { ok: true });
}

function apiStats(req, res, query) {
  const date = query.date || todayStr();
  return ok(res, { date, stats: aggregateStats(date) });
}

function apiSpeechList(req, res) {
  return ok(res, db.speech);
}

async function apiSpeechSave(req, res) {
  const b = await readBody(req);
  if (!Array.isArray(b.speeches)) return fail(res, 1005, "缺少 speeches 数组");
  db.speech = b.speeches.map((s) => ({
    type: s.type === 1 ? 1 : 0,
    content: String(s.content || "").trim(),
    enabled: s.enabled !== false,
  })).filter((s) => s.content);
  save();
  return ok(res, { count: db.speech.length });
}

function apiLeads(req, res) {
  return ok(res, db.leads.slice().reverse());
}

/* =========================================================================
 * 静态托管（C）
 * ========================================================================= */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/") rel = "/index.html";
  const file = path.normalize(path.join(ROOT, rel));
  // 防目录穿越
  if (!file.startsWith(ROOT)) return send(res, 403, { code: 403, message: "禁止访问" });
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, { code: 404, message: "未找到 " + rel });
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

/* =========================================================================
 * 路由 & 启动
 * ========================================================================= */
async function handler(req, res) {
  const u = new URL(req.url, "http://localhost");
  const pathname = u.pathname;
  const query = Object.fromEntries(u.searchParams.entries());

  // CORS 预检
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  try {
    // A. 手机端配对协议
    if (pathname === "/dke/login" && req.method === "POST") return dkeLogin(req, res);
    if (pathname === "/dke/checkBind" && req.method === "POST") return dkeCheckBind(req, res);
    if (pathname === "/dkee/config" && req.method === "GET") return dkeeConfig(req, res, query);
    if (pathname === "/dke/getBaiduToken" && req.method === "POST") return dkeGetBaiduToken(req, res);
    if (pathname === "/dke/uploadLog" && req.method === "POST") return dkeUploadLog(req, res);
    if (pathname === "/dke/updateApp" && req.method === "GET") return dkeUpdateApp(req, res, query);
    if (pathname === "/dke/heartbeat" && req.method === "POST") return dkeHeartbeat(req, res);
    if (pathname === "/dke/reportStats" && req.method === "POST") return dkeReportStats(req, res);
    if (pathname === "/dke/reportLeads" && req.method === "POST") return dkeReportLeads(req, res);
    if (pathname === "/dke/aiText" && req.method === "POST") return dkeAiText(req, res);
    if (pathname === "/alipay/getToken" && req.method === "POST") return alipayGetToken(req, res);
    if (pathname === "/alipay/createOrder" && req.method === "POST") return alipayCreateOrder(req, res);
    if (pathname === "/alipay/notify" && req.method === "POST") return alipayNotify(req, res);

    // B. 网页管理端接口
    if (pathname === "/api/overview" && req.method === "GET") return apiOverview(req, res);
    if (pathname === "/api/codes" && req.method === "GET") return apiCodesList(req, res);
    if (pathname === "/api/codes" && req.method === "POST") return apiCodesCreate(req, res);
    if (pathname === "/api/codes" && req.method === "DELETE") return apiCodesDelete(req, res, query);
    if (pathname === "/api/devices" && req.method === "GET") return apiDevicesList(req, res);
    if (pathname === "/api/devices" && req.method === "DELETE") return apiDevicesDelete(req, res, query);
    if (pathname === "/api/stats" && req.method === "GET") return apiStats(req, res, query);
    if (pathname === "/api/speech" && req.method === "GET") return apiSpeechList(req, res);
    if (pathname === "/api/speech" && req.method === "POST") return apiSpeechSave(req, res);
    if (pathname === "/api/tasks" && req.method === "GET") return apiTasksList(req, res);
    if (pathname === "/api/tasks" && req.method === "POST") return apiTasksSave(req, res);
    if (pathname === "/api/tasks" && req.method === "DELETE") return apiTasksDelete(req, res, query);
    if (pathname === "/api/orders" && req.method === "GET") return apiOrdersList(req, res);
    if (pathname === "/api/leads" && req.method === "GET") return apiLeads(req, res);
    if (pathname === "/api/orders/mock-pay" && req.method === "POST") return apiOrdersMockPay(req, res, query);
    if (pathname === "/api/ai/config" && req.method === "GET") return apiAiConfigGet(req, res);
    if (pathname === "/api/ai/config" && req.method === "POST") return apiAiConfigSave(req, res);
    if (pathname === "/api/ai/generate" && req.method === "POST") return apiAiGenerate(req, res);

    // 健康检查
    if (pathname === "/health") return ok(res, { status: "up", time: now() });

    // C. 静态托管
    if (req.method === "GET") return serveStatic(req, res, pathname);

    return send(res, 404, { code: 404, message: "接口不存在：" + pathname });
  } catch (e) {
    console.error("[server] 处理 " + pathname + " 出错：", e);
    return send(res, 500, { code: 500, message: "服务器内部错误：" + e.message });
  }
}

load();
http.createServer(handler).listen(PORT, () => {
  console.log("======================================================");
  console.log("  获客软件后端已启动");
  console.log("  网页管理端：http://localhost:" + PORT + "/");
  console.log("  接口文档：  http://localhost:" + PORT + "/docs/API.md");
  console.log("  手机模拟器：node tools/phone_sim.js");
  console.log("======================================================");
});
