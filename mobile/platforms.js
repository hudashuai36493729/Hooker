/* =========================================================================
 * 获客软件 手机端 —— 四平台配置（包名）
 * 包名会随 App 版本变化，真机可在 AutoJS 里用 app.getPackageName() 校准。
 * key 与网页端 js/config.js 的 platforms.key 一一对应（dy/xhs/ks/wx）。
 * ========================================================================= */
"use strict";
module.exports = {
  dy:  { key: "dy",  name: "抖音",   pkg: "com.ss.android.ugc.aweme" },
  xhs: { key: "xhs", name: "小红书", pkg: "com.xingin.xhs" },
  ks:  { key: "ks",  name: "快手",   pkg: "com.smile.gifmaker" },
  wx:  { key: "wx",  name: "视频号", pkg: "com.tencent.mm" },
};
