/* =========================================================================
 * 获客软件 手机端 —— 自动化引擎兼容层（照原版 DeekeScript 的全局 API 命名）
 *
 * 把原版脚本引擎的全局对象（App / Device / UiSelector / UiObject / Gesture /
 * System / Storage / Log / Engines）映射到 AutoJS / AutoX.js 原生能力，
 * 让任务脚本用原版风格书写即可在 AutoJS 里运行。
 *
 * 用法：
 *   require("./lib/engine.js");     // 同时把 App/Device/... 挂到全局
 *   或  var E = require("./lib/engine.js");  // 也可用模块对象调用 E.App.xxx
 * ========================================================================= */
"use strict";

/* ---------- 无障碍服务 ---------- */
function ensureAccessibility() {
  var waited = 0;
  // AutoX.js 的 auto.waitFor() 无超时会永久阻塞，这里改为轮询 + 30 秒超时，避免用户没开无障碍时脚本卡死无提示
  while (!auto.service && waited < 30) {
    if (waited === 0) Log.i("等待无障碍服务开启…（若未开：设置 → 更多设置 → 无障碍 → 已下载的应用 → AutoX.js 开启）");
    sleep(1000); waited++;
  }
  if (!auto.service) {
    Log.e("✗ 无障碍服务未开启，请到 设置→更多设置→无障碍→已下载的应用→AutoX.js 开启后重跑本脚本");
    toast("无障碍未开启，请开启后重跑");
    throw new Error("无障碍服务未开启");
  }
  Log.i("无障碍服务已开启 ✓");
  try { auto.setMode("fast"); } catch (e) {}   // fast 模式查找更快，适合长列表
}

/* ---------- App（应用控制） ---------- */
var App = {
  launch: function (pkg) { app.launch(pkg); sleep(2500); },
  backApp: function () { back(); sleep(600); },
  // 打开 deep link（如 snssdk1128://user/profile/<uid> 直达用户主页）
  gotoIntent: function (url) {
    try { app.openUrl(url); return true; }
    catch (e) {
      try { shell("am start -a android.intent.action.VIEW -d '" + url + "'", false); return true; }
      catch (e2) { return false; }
    }
  },
  // 打开 URL（视频/短链接等），可指定包名强制在目标 App 内打开（照原版 App.openUrl）
  openUrl: function (url, pkg) {
    try {
      if (pkg) {
        shell("am start -a android.intent.action.VIEW -d '" + url + "' " + pkg, false);
      } else {
        app.openUrl(url);
      }
      return true;
    } catch (e) {
      try { app.openUrl(url); return true; }
      catch (e2) { return false; }
    }
  },
  getAppVersionName: function (pkg) {
    try { return app.getPackageInfo(pkg).versionName; } catch (e) { return ""; }
  },
};

/* ---------- Device（设备信息） ---------- */
var Device = {
  get brand() { return device.brand || ""; },
  get model() { return device.model || ""; },
  get width() { return device.width; },
  get height() { return device.height; },
};

/* ---------- UiSelector / UiObject（控件查找，复刻原版链式 API） ---------- */
function UiSelector() {
  this._id = null; this._idContains = null;
  this._text = null; this._textContains = null; this._textMatches = null;
  this._desc = null; this._descContains = null; this._descMatches = null;
  this._cls = null;
  this._scrollable = null; this._clickable = null; this._isEditable = null;
  this._boundsArr = null;
  this._filterFn = null;
}
UiSelector.prototype.id = function (v) { this._id = v; return this; };
UiSelector.prototype.idContains = function (v) { this._idContains = v; return this; };
UiSelector.prototype.text = function (v) { this._text = v; return this; };
UiSelector.prototype.textContains = function (v) { this._textContains = v; return this; };
UiSelector.prototype.textMatches = function (v) { this._textMatches = v; return this; };
UiSelector.prototype.desc = function (v) { this._desc = v; return this; };
UiSelector.prototype.descContains = function (v) { this._descContains = v; return this; };
UiSelector.prototype.descMatches = function (v) { this._descMatches = v; return this; };
UiSelector.prototype.className = function (v) { this._cls = v; return this; };
UiSelector.prototype.scrollable = function (v) { this._scrollable = v; return this; };
UiSelector.prototype.clickable = function (v) { this._clickable = v; return this; };
UiSelector.prototype.isEditable = function (v) { this._isEditable = v; return this; };
UiSelector.prototype.bounds = function (l, t, r, b) { this._boundsArr = [l, t, r, b]; return this; };
UiSelector.prototype.filter = function (fn) { this._filterFn = fn; return this; };

// AutoJS 选择器工厂（供 buildSelector 用）
function _factory(m, v) {
  switch (m) {
    case "id": return id(v);
    case "idContains": return idContains(v);
    case "text": return text(v);
    case "textContains": return textContains(v);
    case "textMatches": return textMatches(v);
    case "desc": return desc(v);
    case "descContains": return descContains(v);
    case "descMatches": return descMatches(v);
    case "className": return className(v);
  }
  return null;
}

// 组合成 AutoJS 选择器（各条件按 AND 叠加）
function buildSelector(sel) {
  var defs = [
    [sel._id, "id"], [sel._idContains, "idContains"],
    [sel._text, "text"], [sel._textContains, "textContains"], [sel._textMatches, "textMatches"],
    [sel._desc, "desc"], [sel._descContains, "descContains"], [sel._descMatches, "descMatches"],
    [sel._cls, "className"],
  ];
  var c = null;
  for (var i = 0; i < defs.length; i++) {
    var v = defs[i][0], m = defs[i][1];
    if (v === null || v === undefined) continue;
    c = c ? c[m](v) : _factory(m, v);
  }
  if (!c) return null;
  if (sel._scrollable !== null && sel._scrollable !== undefined) c = c.scrollable(sel._scrollable);
  if (sel._clickable !== null && sel._clickable !== undefined) c = c.clickable(sel._clickable);
  if (sel._isEditable !== null && sel._isEditable !== undefined) c = c.editable(sel._isEditable);
  if (sel._boundsArr) c = c.bounds(sel._boundsArr[0], sel._boundsArr[1], sel._boundsArr[2], sel._boundsArr[3]);
  return c;
}

function UiObject(node) { this._node = node; }
UiObject.prototype.exists = function () { return !!this._node; };
UiObject.prototype.bounds = function () { return this._node.bounds(); };
UiObject.prototype.centerX = function () { return this._node.bounds().centerX(); };
UiObject.prototype.centerY = function () { return this._node.bounds().centerY(); };
UiObject.prototype.text = function () { return this._node.text(); };
UiObject.prototype.desc = function () { return this._node.desc(); };
UiObject.prototype.click = function () { return this._node.click(); };
UiObject.prototype.setText = function (text) { return this._node.setText(text); };
UiObject.prototype.className = function () { return this._node.className(); };
UiObject.prototype.scrollForward = function () { return this._node.scrollForward(); };
UiObject.prototype.parent = function () { return new UiObject(this._node.parent()); };
UiObject.prototype.find = function (sel) {
  var s = buildSelector(sel);
  if (!s) return [];
  var list = null;
  try { list = this._node.find(s); }
  catch (e) {
    // AutoX.js 在页面刷新/控件树变动时可能抛 ConcurrentModificationException
    try { sleep(300); list = this._node.find(s); } catch (e2) { return []; }
  }
  if (!list) return [];
  var out = [];
  for (var i = 0; i < list.size(); i++) out.push(new UiObject(list.get(i)));
  return out;
};
UiObject.prototype.findOne = function (sel) {
  var s = buildSelector(sel);
  if (!s) return null;
  var n = this._node.findOne(s);
  return n ? new UiObject(n) : null;
};

UiSelector.prototype.findOne = function (timeout) {
  var s = buildSelector(this);
  if (!s) return null;
  var ms = (timeout === undefined || timeout === null) ? 5000 : timeout;   // 默认 5 秒超时
  var n = null;
  try { n = s.findOne(ms); }
  catch (e) {
    // AutoX.js 在页面刷新/控件树变动时可能抛 ConcurrentModificationException
    try { sleep(300); n = s.findOne(ms); } catch (e2) { return null; }
  }
  if (!n) return null;
  if (this._filterFn && !this._filterFn(new UiObject(n))) return null;
  return new UiObject(n);
};
UiSelector.prototype.find = function () {
  var s = buildSelector(this);
  if (!s) return [];
  var list = null;
  try { list = s.find(); }
  catch (e) {
    // AutoX.js 在页面刷新/控件树变动时可能抛 ConcurrentModificationException
    try { sleep(300); list = s.find(); } catch (e2) { return []; }
  }
  if (!list) return [];
  var out = [];
  for (var i = 0; i < list.size(); i++) out.push(new UiObject(list.get(i)));
  return out;
};

/* ---------- 随机数工具 ---------- */
function _rand(min, max) { return min + Math.random() * (max - min); }
function _randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

/* ---------- Human（拟人化，防检测核心） ---------- */
var Human = {
  // 随机延迟（ms）
  delay: function (min, max) { sleep(_randInt(min, max)); },
  // 带抖动的点击：在控件中心 ±rate 范围内随机偏移（模拟手指点不准）
  click: function (o, rate) {
    if (!o || !o.exists()) return false;
    var b = o.bounds();
    if (!b) return false;
    var w = Device.width, h = Device.height;
    var cx = b.centerX(), cy = b.centerY();
    var bw = b.width(), bh = b.height();
    // bounds 无效（中心为负 / 宽高为负）时回退到控件节点直接点击，避免坐标越界崩溃
    if (!(cx > 0 && cy > 0 && bw > 0 && bh > 0)) {
      try { return o.click(); } catch (e) { return false; }
    }
    var jx = _rand(-1, 1) * bw * (rate || 0.12);
    var jy = _rand(-1, 1) * bh * (rate || 0.12);
    var x = Math.round(cx + jx), y = Math.round(cy + jy);
    if (x < 1) x = 1; else if (x > w - 2) x = w - 2;
    if (y < 1) y = 1; else if (y > h - 2) y = h - 2;
    return click(x, y);
  },
  // 拟人上滑：三段折线模拟手指曲线 + 随机起点/时长（防检测关键）
  swipeUp: function (opts) {
    opts = opts || {};
    var w = Device.width, h = Device.height;
    var x = _rand(w * (opts.xMin || 0.42), w * (opts.xMax || 0.58));
    var y1 = _rand(h * (opts.fromMin || 0.78), h * (opts.fromMax || 0.86));
    var y2 = _rand(h * (opts.toMin || 0.18), h * (opts.toMax || 0.26));
    var dur = _randInt(opts.durMin || 280, opts.durMax || 480);
    var midY = (y1 + y2) / 2;
    try { gesture(dur, [x, y1], [x + _rand(-30, 30), midY], [x + _rand(-20, 20), y2]); }
    catch (e) { try { swipe(x, y1, x, y2, dur); } catch (e2) {} }
    return true;
  },
  // 观看停留（模拟人看视频/评论的随机时长，秒）
  watch: function (minSec, maxSec) { sleep(_randInt(minSec * 1000, maxSec * 1000)); },
  // 随机长休息：模拟人长时间操作后的间歇（防检测关键）
  rest: function (minSec, maxSec) {
    var s = _randInt(minSec, maxSec);
    Log.i("随机休息 " + s + " 秒（防检测）");
    sleep(s * 1000);
  },
  // 概率抖动：基准百分比 ±spread 随机偏移（0-100 截断），避免操作频率形成固定规律
  jitter: function (base, spread) {
    var v = (base || 0) + _rand(-1, 1) * (spread || 15);
    if (v < 0) v = 0;
    if (v > 100) v = 100;
    return v;
  },
};

/* 便捷：按多种 desc/text（含模糊匹配）依次尝试点击（带抖动），命中返回 true */
function clickByDescOrText(candidates) {
  for (var i = 0; i < candidates.length; i++) {
    var o = new UiSelector().desc(candidates[i]).findOne() ||
            new UiSelector().text(candidates[i]).findOne() ||
            new UiSelector().descContains(candidates[i]).findOne() ||
            new UiSelector().textContains(candidates[i]).findOne();
    if (o && o.exists()) { Human.click(o); return true; }
  }
  return false;
}

/* 便捷：多路兜底查找 —— 依次尝试多个 UiSelector（任一命中即返回），用于真机控件多版本兼容 */
function findFirst(selectors) {
  for (var i = 0; i < selectors.length; i++) {
    try {
      var o = selectors[i].findOne();
      if (o && o.exists()) return o;
    } catch (e) {}
  }
  return null;
}

/* ---------- Gesture（手势） ---------- */
var Gesture = {
  click: function (x, y) { return click(x, y); },
  swipe: function (x1, y1, x2, y2, ms) { return swipe(x1, y1, x2, y2, ms || 300); },
  back: function () { return back(); },
};

/* ---------- System（系统） ---------- */
var System = {
  sleep: function (ms) { sleep(ms); },
  toast: function (msg) { toast(msg); },
  setAccessibilityMode: function (m) { try { auto.setMode(m); } catch (e) {} },
};

/* ---------- Storage（键值持久化） ---------- */
var _stores = {};
function store(name) {
  if (!_stores[name]) _stores[name] = storages.create(name);
  return _stores[name];
}
var Storage = {
  get: function (key, def) { return store("deekeScript").get(key, def); },
  put: function (key, val) { store("deekeScript").put(key, val); },
  remove: function (key) { store("deekeScript").remove(key); },
};

/* ---------- Log ---------- */
var Log = {
  i: function (msg) { log("[INFO] " + msg); try { files.append("/storage/emulated/0/Scripts/hooker_log.txt", "[INFO] " + msg + "\n"); } catch (e) {} },
  e: function (msg) { console.error("[ERROR] " + msg); try { files.append("/storage/emulated/0/Scripts/hooker_log.txt", "[ERROR] " + msg + "\n"); } catch (e) {} try { toast("[ERROR] " + msg); } catch (e) {} },
};

/* ---------- Engines ---------- */
var Engines = {
  executeScript: function (name, script) { return engines.execScript(name, script); },
};

/* ---------- Access（媒体投影/截图权限） ---------- */
var Access = {
  isMediaProjectionEnable: function () {
    try { return !!requestScreenCapture(false); } catch (e) { return false; }
  },
  openMediaProjectionSetting: function () {
    try { requestScreenCapture(); } catch (e) { Log.e("申请屏幕捕获失败：" + e); }
  },
};

/* ---------- Images（截图 + 文字识别，用于蓝V卡片等图形化元素定位） ---------- */
var Images = {
  capture: function () {
    try { return captureScreen(); } catch (e) { Log.e("截图失败：" + e); return null; }
  },
  // 与原版 Images.findTextPosition 对齐，返回 [{left, top, width, height}]（width/height 可为方法或属性）
  // 真机需接入 OCR 识别库（百度文字识别/ocr 插件）定位文字坐标。
  findTextPosition: function (image, text) {
    Log.e("Images.findTextPosition 未实现（需真机接入 OCR 识别库），目标文字：" + text);
    return [];
  },
};

/* ---------- 导出（同时挂全局 + module.exports 两种方式） ---------- */
var API = {
  ensureAccessibility: ensureAccessibility,
  App: App, Device: Device,
  UiSelector: UiSelector, UiObject: UiObject,
  clickByDescOrText: clickByDescOrText,
  findFirst: findFirst, Human: Human,
  Gesture: Gesture, System: System,
  Storage: Storage, Log: Log, Engines: Engines,
  Access: Access, Images: Images,
};

var g = (typeof globalThis !== "undefined") ? globalThis
      : (typeof global !== "undefined" ? global : this);
try {
  for (var k in API) { if (API.hasOwnProperty(k)) g[k] = API[k]; }
} catch (e) {}

module.exports = API;
