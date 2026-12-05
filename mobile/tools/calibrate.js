/* =========================================================================
 * 获客软件 手机端 —— 控件校准工具（真机运行）
 *
 * 用途：在真机上运行时，把当前屏幕「可点击控件」的 className/desc/text/bounds
 * 全部打印到日志，方便你把这些真实属性回填到各任务的 SELECTOR 配置块，
 * 适配你手机上的抖音/小红书/快手/视频号版本（控件属性会随 App 版本变化）。
 *
 * 用法（AutoJs6 / AutoX.js）：
 *   1) 打开抖音，停在你想要校准的界面（如评论区）；
 *   2) 在 AutoJS 里新建脚本，粘贴本文件内容（或 require 本文件）运行；
 *   3) 看日志里 [CAL] 开头的行，把对应的 desc/text 填进 SELECTOR 配置块。
 *
 * 输出示例：
 *   [CAL] android.widget.LinearLayout  desc="评论 123"  text=""  bounds=(0,1200,1080,1320)
 * ========================================================================= */
"use strict";
require("../lib/engine.js");

function dump() {
  ensureAccessibility();
  // AutoX.js 点运行后前台是编辑器，需先把抖音拉回前台，才能 dump 抖音界面
  try { App.launch("com.ss.android.ugc.aweme"); } catch (e) { Log.e("启动抖音失败：" + e); }
  System.sleep(2500);
  toast("开始分析当前屏幕控件…");
  System.sleep(1500);

  // 先取所有可点击的（够定位按钮）；再补一份带 desc/text 的可见文本节点
  var clickable = new UiSelector().clickable(true).find();
  Log.i("==== 屏幕可点击控件 " + clickable.length + " 个 ====");
  for (var i = 0; i < clickable.length; i++) {
    var n = clickable[i];
    try {
      var b = n.bounds();
      Log.i("[CAL] " + n.className() +
            "  desc=\"" + n.desc() + "\"  text=\"" + n.text() + "\"" +
            "  bounds=(" + b.left + "," + b.top + "," + b.right + "," + b.bottom + ")");
    } catch (e) {}
  }

  // 可见文本节点（desc 或 text 非空的），用于校准昵称/内容等定位
  var descNodes = new UiSelector().descMatches(/.+/).find();
  var textNodes = new UiSelector().textMatches(/.+/).find();
  Log.i("==== 可见 desc 节点 " + descNodes.length + " 个 / text 节点 " + textNodes.length + " 个 ====");
  var seen = {};
  var dumpOne = function (n, tag) {
    try {
      var v = tag === "desc" ? n.desc() : n.text();
      var key = tag + ":" + v;
      if (!v || seen[key]) return;
      seen[key] = true;
      var b = n.bounds();
      Log.i("[CAL-" + tag + "] \"" + v + "\"  class=" + n.className() +
            "  bounds=(" + b.left + "," + b.top + "," + b.right + "," + b.bottom + ")");
    } catch (e) {}
  };
  for (var j = 0; j < descNodes.length; j++) dumpOne(descNodes[j], "desc");
  for (var k = 0; k < textNodes.length; k++) dumpOne(textNodes[k], "text");

  Log.i("==== 分析结束：把上面的 desc/text 填进各任务的 SELECTOR 配置块 ====");
}

dump();
