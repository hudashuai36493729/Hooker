/* =========================================================================
 * 环境自检脚本 —— 装好 AutoX.js 后、跑 main.js 之前，先跑本脚本。
 *
 * 一键检查：无障碍 / 设备信息 / 本地存储 / 后端连通性，逐项 PASS/FAIL，
 * 把日志截图发回来即可快速定位问题。
 * ========================================================================= */
"use strict";
require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");

function report(name, ok, detail) {
  Log.i((ok ? "[PASS] " : "[FAIL] ") + name + (detail ? "  ——  " + detail : ""));
}

function main() {
  Log.i("=== 获客软件 环境自检 ===");

  /* 1. 无障碍服务（最关键） */
  try {
    var svc = auto.service;
    report("无障碍服务", !!svc, svc ? "已开启" : "未开启");
  } catch (e) { report("无障碍服务", false, e.message); }

  /* 2. 基础设备信息 */
  try {
    report("设备信息", true,
      Device.brand + " " + Device.model +
      "（Android " + device.sdkInt + "）屏 " + Device.width + "x" + Device.height);
  } catch (e) { report("设备信息", false, e.message); }

  /* 3. 本地存储读写 */
  try {
    Storage.put("__selftest__", "ok");
    var v = Storage.get("__selftest__", null);
    report("本地存储", v === "ok", v === "ok" ? "读写正常" : "读回值异常：" + v);
  } catch (e) { report("本地存储", false, e.message); }

  /* 4. 后端连通性 */
  try {
    var r = http.get(Protocol.HOST + "/health", { timeout: 5000 });
    var j = r.body.json();
    report("后端 " + Protocol.HOST, !!(j && j.code === 0),
      j ? ("health=" + JSON.stringify(j.data)) : "响应异常");
  } catch (e) {
    report("后端 " + Protocol.HOST, false, e.message + "（确认 HOST 正确且手机与电脑同一 WiFi）");
  }

  /* 5. 结论 */
  Log.i("=== 自检完成 ===");
  if (auto.service) {
    Log.i("环境 OK，可运行 main.js 开始联调");
    toast("环境自检通过，可跑 main.js");
  } else {
    Log.i("无障碍未开启：设置 → 更多设置 → 无障碍 → AutoX.js → 开启");
    toast("无障碍未开启，看日志");
  }
}

main();
