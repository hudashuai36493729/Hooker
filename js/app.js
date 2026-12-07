/* =========================================================================
 * 获客引擎 —— 业务逻辑（话术库 / 采集 / 任务保存运行 / 设置）
 * 依赖 engine.js 暴露的 Engine 事件回调；数据用 localStorage 持久化。
 * ========================================================================= */
(function () {
  "use strict";

  /* ---------- 数据 ---------- */
  var LS_KEY = "huoke_data_v1";
  function loadData() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }
  function saveData() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch (e) {}
  }

  var seed = {
    speeches: [
      { cat: "评论话术", scene: "通用", text: "学到了，讲得太好了，已关注！" },
      { cat: "评论话术", scene: "同行截流", text: "这个思路很赞，方便交流一下吗？" },
      { cat: "私信话术", scene: "获客", text: "你好，看到你的留言，我们这边有相关方案，方便聊聊吗？" },
      { cat: "私信话术", scene: "回访", text: "感谢点赞，有什么问题随时找我～" },
    ],
    grabs: [
      { name: "用户_8721", platform: "抖音", uid: "dy_8f3a2c", status: "未跟进", time: "10:24" },
      { name: "小林爱穿搭", platform: "小红书", uid: "xhs_77b91", status: "已跟进", time: "09:58" },
      { name: "老张说车", platform: "快手", uid: "ks_2e5d0", status: "未跟进", time: "09:31" },
      { name: "创业笔记", platform: "视频号", uid: "wx_a11c4", status: "已跟进", time: "08:47" },
    ],
    tasks: [],   // 已保存/运行的任务实例
    settings: {}, // 已保存的设置
  };

  var data = loadData() || JSON.parse(JSON.stringify(seed));
  saveData();

  /* ---------- 工具 ---------- */
  function toast(msg) {
    var t = document.querySelector(".toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 1800);
  }

  /* ---------- 话术编辑弹窗 ---------- */
  function openSpeechModal(index) {
    var editing = index != null ? data.speeches[index] : null;
    var overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:100;display:flex;align-items:center;justify-content:center;padding:20px;";
    var box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:14px;padding:18px;width:100%;max-width:360px;box-shadow:0 10px 40px rgba(0,0,0,.2);";
    box.innerHTML =
      '<h3 style="margin-bottom:12px;font-size:16px">' + (editing ? "编辑话术" : "新建话术") + '</h3>' +
      '<label style="font-size:12.5px;color:#4b5563">分类</label>' +
      '<select id="sp-cat" style="margin:4px 0 10px;width:100%;border:1px solid #eef0f3;border-radius:8px;padding:8px 10px">' +
        '<option>评论话术</option><option>私信话术</option><option>回复话术</option><option>直播间弹幕</option>' +
      '</select>' +
      '<label style="font-size:12.5px;color:#4b5563">适用场景</label>' +
      '<input id="sp-scene" style="margin:4px 0 10px;width:100%;border:1px solid #eef0f3;border-radius:8px;padding:8px 10px" placeholder="如：同行截流 / 获客 / 回访">' +
      '<label style="font-size:12.5px;color:#4b5563">话术内容</label>' +
      '<textarea id="sp-text" style="margin:4px 0 14px;width:100%;border:1px solid #eef0f3;border-radius:8px;padding:8px 10px;min-height:90px" placeholder="输入话术内容"></textarea>' +
      '<div style="display:flex;gap:10px">' +
        '<button id="sp-cancel" style="flex:1;border:1px solid #eef0f3;background:#fff;border-radius:9px;padding:10px;cursor:pointer">取消</button>' +
        '<button id="sp-save" style="flex:1;border:none;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;border-radius:9px;padding:10px;cursor:pointer;font-weight:600">保存</button>' +
      '</div>';

    var catSel = box.querySelector("#sp-cat");
    var sceneInput = box.querySelector("#sp-scene");
    var textArea = box.querySelector("#sp-text");
    if (editing) {
      catSel.value = editing.cat;
      sceneInput.value = editing.scene || "";
      textArea.value = editing.text;
    }

    box.querySelector("#sp-cancel").addEventListener("click", function () { overlay.remove(); });
    box.querySelector("#sp-save").addEventListener("click", function () {
      var text = textArea.value.trim();
      if (!text) { toast("话术内容不能为空"); return; }
      var obj = { cat: catSel.value, scene: sceneInput.value.trim() || "通用", text: text };
      if (editing) data.speeches[index] = obj; else data.speeches.unshift(obj);
      saveData(); Engine.emitSpeech(); overlay.remove(); toast("已保存");
    });

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.remove(); });
  }

  /* ---------- 采集筛选 ---------- */
  var grabFilter = "全部";
  function filteredGrabs() {
    if (grabFilter === "全部") return data.grabs;
    return data.grabs.filter(function (g) { return g.status === grabFilter; });
  }

  /* ---------- 真实采集（从后端拉取手机端回传的目标用户）---------- */
  var PLATFORM_NAME = { dy: "抖音", xhs: "小红书", ks: "快手", wx: "视频号" };
  function fmtMs(ms) {
    if (!ms) return "";
    var d = new Date(ms);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function mapLead(l) {
    return {
      name: l.nickname || "未知用户",
      platform: PLATFORM_NAME[l.platform] || l.platform || "未知",
      uid: l.uid || (l.source || "采集"),
      status: "未跟进",
      time: fmtMs(l.at),
    };
  }
  function loadRealLeads() {
    if (!window.Backend || !window.Backend.listLeads) return;
    window.Backend.listLeads().then(function (r) {
      if (r && r.code === 0 && Array.isArray(r.data) && r.data.length) {
        var real = r.data.map(mapLead);
        Engine.renderGrab(real.concat(filteredGrabs()));
      }
    }).catch(function () { /* 后端未启动，保持本地数据 */ });
  }

  /* ---------- 事件绑定 ---------- */
  Engine.on("speech", function () { Engine.renderSpeech(data.speeches); });
  Engine.on("grab", function () {
    Engine.renderGrab(filteredGrabs());
    loadRealLeads();
  });
  Engine.on("newSpeech", function () { openSpeechModal(null); });
  Engine.on("editSpeech", function (i) { openSpeechModal(i); });
  Engine.on("deleteSpeech", function (i) {
    if (confirm("确定删除这条话术吗？")) {
      data.speeches.splice(i, 1); saveData(); Engine.emitSpeech(); toast("已删除");
    }
  });

  Engine.on("openSetting", function (s) {
    if (s.doc || (s.params && s.params.length)) {
      Engine.openSettingPage(s);
    } else {
      // 无表单的设置项：占位提示
      toast(s.title + "：已就绪（可后续接入真实服务）");
    }
  });

  Engine.on("runTask", function (task, platform, values) {
    var rec = {
      title: task.title, platform: platform.name, time: nowStr(), values: values
    };
    data.tasks.unshift(rec);
    saveData();
    toast("任务已启动：" + task.title + "）" + platform.name + "）");
    // 模拟运行：采集到新用户
    mockGrab(task, platform);

    // 真正下发到后端 → 手机端（后端未启动时静默，不打断本地流程）
    if (window.Backend && window.Backend.saveTask) {
      var payload = {
        id: platform.key + "-" + task.title,
        platform: platform.key,
        method: task.title,
        title: task.title,
        params: window.Backend.normalizeTaskParams(values),
        enabled: true,
      };
      window.Backend.saveTask(payload).then(function (r) {
        if (r && r.code === 0) toast("已下发到手机端");
        else if (r && r.code !== 0) toast("下发失败：" + (r.message || "后端未启动"));
      }).catch(function () { /* 后端未启动，静默 */ });
    }
  });
  Engine.on("saveTask", function (task, platform, values) {
    data.tasks.unshift({ title: task.title, platform: platform.name, time: nowStr(), values: values, saved: true });
    saveData();
    toast("已保存任务：" + task.title);
  });
  Engine.on("saveSetting", function (s, values) {
    data.settings[s.title] = values; saveData(); toast("设置已保存");
    if (s.ai && window.Backend && window.Backend.saveAIConfig) {
      window.Backend.saveAIConfig({
        provider: values.setting_ai_provider || "deepseek",
        model: values.setting_ai_model || "",
        apiKey: values.setting_ai_api_key || "",
        enabled: !!values.setting_ai_switch,
        genSettings: { role: values.setting_ai_role || "" },
      }).then(function (r) {
        toast(r && r.code === 0 ? "AI 配置已同步到后端" : "AI 配置同步失败：" + (r && r.message));
      }).catch(function () { toast("后端未启动，AI 配置仅保存在本地"); });
    }
  });
  Engine.on("testSetting", function (s, values) {
    if (!window.Backend || !window.Backend.generateAI) { toast("后端未启动，无法测试生成"); return; }
    toast("正在生成话术...");
    window.Backend.generateAI("comment", "这是一条教你低成本获客的创业短视频，讲怎么用评论区引流").then(function (r) {
      if (r && r.code === 0) {
        alert("AI 生成结果（" + r.data.provider + " / " + r.data.model + "）：\n\n" + r.data.text);
      } else {
        toast("生成失败：" + (r && r.message));
      }
    }).catch(function () { toast("生成失败：后端未启动"); });
  });

  function nowStr() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function mockGrab(task, platform) {
    var names = ["小美爱分享", "创业笔记", "行业观察者", "用户_" + Math.floor(Math.random() * 9000 + 1000), "老王聊运营"];
    var g = {
      name: names[Math.floor(Math.random() * names.length)],
      platform: platform.name,
      uid: (platform.key || "x") + "_" + Math.random().toString(16).slice(2, 7),
      status: "未跟进",
      time: nowStr(),
    };
    data.grabs.unshift(g); saveData();
  }

  /* ---------- 启动 ---------- */
  Engine.init();
})();
