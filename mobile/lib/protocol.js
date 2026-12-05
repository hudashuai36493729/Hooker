/* =========================================================================
 * 获客软件 手机端 —— 配对协议客户端（照 docs/API.md 的协议）
 *
 * 负责：激活绑定 / 校验 / 拉配置 / 回传统计 / 心跳。
 * token 与 deviceId 持久化到本地 Storage，重启不丢。
 * ========================================================================= */
"use strict";
require("./engine.js");   // 需要 Storage / Device / Log 全局

/* ★ 改成你电脑的局域网 IP（手机和电脑要在同一 WiFi 下）。
   当前已按 192.168.31.251 填好；若电脑 IP 变了（ipconfig 查 WLAN 的 IPv4），改这里再跑 */
var HOST = "http://192.168.31.251:8080";

var TOKEN_KEY = "token";
var DEVICE_KEY = "deviceId";

/* 生成/读取稳定设备标识 */
function getDeviceId() {
  var id = Storage.get(DEVICE_KEY, null);
  if (!id) {
    id = "android-" + Math.random().toString(16).slice(2, 10) + Date.now().toString(16);
    Storage.put(DEVICE_KEY, id);
  }
  return id;
}

function today() {
  var d = new Date();
  var p = function (n) { return (n < 10 ? "0" : "") + n; };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function post(path, data) {
  try {
    var r = http.postJson(HOST + path, data, { timeout: 10000 });
    return r.body.json();
  } catch (e) {
    return { code: -1, message: "网络错误：" + e.message };
  }
}
function get(path) {
  try {
    var r = http.get(HOST + path, { timeout: 10000 });
    return r.body.json();
  } catch (e) {
    return { code: -1, message: "网络错误：" + e.message };
  }
}

var Protocol = {
  HOST: HOST,
  token: function () { return Storage.get(TOKEN_KEY, null); },
  deviceId: function () { return getDeviceId(); },
  isBound: function () { return !!Storage.get(TOKEN_KEY, null); },

  /* 设备激活 / 绑定（原版 apis: type=bind → /dke/login） */
  bind: function (code) {
    var info = {
      code: (code + "").trim().toUpperCase(),
      deviceId: getDeviceId(),
      model: Device.model,
      brand: Device.brand,
      androidVersion: String(device.sdkInt || ""),
      package: "com.ss.android.ugc.aweme",
    };
    var r = post("/dke/login", info);
    if (r.code === 0) Storage.put(TOKEN_KEY, r.data.token);
    return r;
  },

  /* 校验绑定状态（/dke/checkBind） */
  checkBind: function () {
    return post("/dke/checkBind", { token: Storage.get(TOKEN_KEY), deviceId: getDeviceId() });
  },

  /* 拉取配置：话术库 + 版本（/dkee/config） */
  fetchConfig: function () {
    return get("/dkee/config?token=" + Storage.get(TOKEN_KEY));
  },

  /* 回传统计（/dke/reportStats，8 字段对齐原版 statistics.js） */
  reportStats: function (counters) {
    var body = { token: Storage.get(TOKEN_KEY), date: today() };
    for (var k in counters) { if (counters.hasOwnProperty(k)) body[k] = counters[k]; }
    return post("/dke/reportStats", body);
  },

  /* 回传采集到的目标用户（/dke/reportLeads，供网页端「采集」页展示） */
  reportLeads: function (leads) {
    return post("/dke/reportLeads", { token: Storage.get(TOKEN_KEY), leads: leads });
  },

  /* 心跳（/dke/heartbeat，用于网页端在线状态） */
  heartbeat: function () {
    return post("/dke/heartbeat", { token: Storage.get(TOKEN_KEY) });
  },

  /* AI 话术（/dke/aiText，type 0=私信 1=评论，由后端按配置调用大模型生成） */
  generateAI: function (type, msg, platform) {
    return post("/dke/aiText", { token: Storage.get(TOKEN_KEY), type: type, msg: msg, platform: platform });
  },
};

module.exports = Protocol;
