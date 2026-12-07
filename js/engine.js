/* =========================================================================
 * 获客引擎 —— 渲染引擎（config 驱动，照 deekeScript.json 结构）
 * 职责：把 window.DEEKE_CONFIG 渲染成界面；不写业务数据，业务在 app.js。
 * ========================================================================= */
(function () {
  "use strict";

  var CONFIG = window.DEEKE_CONFIG || {};
  var state = {
    tab: "home",            // 当前底部标签
    platform: "dy",         // 首页当前平台
    detailStack: [],        // 详情页栈（task / setting 等）
  };

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /* ---------- 图标 ---------- */
  var SVG = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
    speech: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    grab: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    setting: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    device: '<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
  };
  function icon(name, cls) {
    var p = SVG[name] || SVG.home;
    return '<svg class="' + (cls || "ico") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>";
  }

  /* ---------- 顶栏 & 底栏 ---------- */
  function renderTopbar(title, showBack, rightHtml) {
    var tb = $("#topbar");
    clear(tb);
    var back = el("div", "back", icon("back"));
    back.title = "返回";
    if (showBack) back.style.display = "flex";
    back.addEventListener("click", closeDetail);
    var t = el("div", "tb-title", esc(title || CONFIG.name));
    var r = el("div", "tb-right", rightHtml || "");
    tb.appendChild(back); tb.appendChild(t); tb.appendChild(r);
  }

  function renderBottomBar() {
    var bb = $("#bottomBar");
    clear(bb);
    var brand = el("div", "nav-brand");
    brand.innerHTML = '<img src="assets/Hooker logo.svg" alt="' + esc(CONFIG.name) + '"><span>' + esc(CONFIG.name) + '</span>';
    bb.appendChild(brand);
    (CONFIG.bottomMenus || []).forEach(function (m) {
      var tab = el("div", "tab" + (state.tab === m.type ? " active" : ""));
      tab.innerHTML = icon(m.icon) + "<span>" + esc(m.title) + "</span>";
      tab.addEventListener("click", function () { showTab(m.type); });
      bb.appendChild(tab);
    });
  }

  /* ---------- 导航 ---------- */
  function showTab(type) {
    state.tab = type;
    state.detailStack = [];
    var detail = $("#view-detail");
    detail.classList.remove("active");
    detail.innerHTML = "";
    renderTopbar(CONFIG.name, false);
    renderBottomBar();
    var views = { home: "#view-home", speech: "#view-speech", grab: "#view-grab", device: "#view-device", setting: "#view-setting" };
    Object.keys(views).forEach(function (k) {
      $(views[k]).classList.toggle("hidden", k !== type);
    });
    if (type === "home") renderHome();
    if (type === "speech") Engine.emitSpeech();
    if (type === "grab") Engine.emitGrab();
    if (type === "device") Engine.emit("renderDevice");
    if (type === "setting") renderSetting();
  }

  function openDetail(title, buildFn) {
    var detail = $("#view-detail");
    clear(detail);
    state.detailStack.push(buildFn);
    detail.appendChild(buildFn());
    detail.classList.add("active");
    renderTopbar(title, true);
    detail.scrollTop = 0;
  }
  function closeDetail() {
    state.detailStack.pop();
    var detail = $("#view-detail");
    if (state.detailStack.length) {
      clear(detail);
      detail.appendChild(state.detailStack[state.detailStack.length - 1]());
      renderTopbar(state.lastDetailTitle || CONFIG.name, true);
    } else {
      detail.classList.remove("active");
      detail.innerHTML = "";
      renderTopbar(CONFIG.name, false);
    }
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    var host = $("#view-home");
    clear(host);

    // banner
    var banner = el("div", "banner",
      "<h2>" + esc(CONFIG.name) + "</h2><p>" + esc(CONFIG.slogan) + " · v" + esc(CONFIG.version) + "</p>");
    host.appendChild(banner);

    // 平台切换
    var pt = el("div", "platform-tabs");
    (CONFIG.platforms || []).forEach(function (p) {
      var b = el("div", "ptab" + (state.platform === p.key ? " active" : ""), esc(p.name));
      b.addEventListener("click", function () { state.platform = p.key; renderHome(); });
      pt.appendChild(b);
    });
    host.appendChild(pt);

    // 平台分组 & 任务
    var platformDef = (CONFIG.platforms || []).filter(function (p) { return p.key === state.platform; })[0] || {};
    var groups = (CONFIG.homeGroups || []).filter(function (g) { return g.platform === state.platform; })[0];
    groups = groups ? groups.groups : [];

    groups.forEach(function (group) {
      var visible = (group.methods || []).filter(function (t) { return !t.hidden; });
      if (!visible.length) return;
      host.appendChild(el("div", "group-title", esc(group.title)));
      var grid = el("div", "task-grid");
      visible.forEach(function (task) {
        grid.appendChild(taskCard(task, platformDef));
      });
      host.appendChild(grid);
    });
  }

  function taskCard(task, platformDef) {
    var c = el("div", "task-card" + (task.hot ? " hot" : ""));
    c.innerHTML = '<div class="tc-tag">' + esc(platformDef.name || "") + '</div>' +
      '<div class="tc-name">' + esc(task.title) + '</div>' +
      '<div class="tc-desc">' + esc(task.desc || "") + '</div>';
    c.addEventListener("click", function () { openTask(task, platformDef); });
    return c;
  }

  /* ---------- 任务表单 ---------- */
  function openTask(task, platformDef) {
    state.lastDetailTitle = task.title;
    openDetail(task.title, function () { return buildTaskForm(task, platformDef); });
  }

  function buildTaskForm(task, platformDef) {
    var wrap = el("div", "task-form");
    var head = el("div", "form-head",
      '<div class="fh-title">' + esc(task.title) + '</div>' +
      '<div class="fh-desc">' + esc(platformDef.name || "") + " · " + esc(task.desc || "") + '</div>');
    wrap.appendChild(head);

    var paramsBox = el("div", "params");
    (task.params || []).forEach(function (p) {
      var f = renderParam(p);
      if (f) paramsBox.appendChild(f);
    });
    wrap.appendChild(paramsBox);

    // 底部操作
    var foot = el("div", "foot-actions");
    var run = el("button", "btn primary", "保存并运行 ▸");
    run.addEventListener("click", function () { Engine.onRunTask(task, platformDef, collectParams(task.params)); });
    var save = el("button", "btn ghost", "仅保存");
    save.addEventListener("click", function () { Engine.onSaveTask(task, platformDef, collectParams(task.params)); });
    foot.appendChild(save); foot.appendChild(run);
    wrap.appendChild(foot);
    return wrap;
  }

  /* ---------- 参数渲染 ---------- */
  function renderParam(p) {
    if (!p) return null;
    var type = p.type || "text";
    var label = p.label || "";
    var name = p.name || "";
    var field = el("div", "field field-" + type);

    // 纯提示文字
    if (type === "notice") {
      field.innerHTML = '<div class="notice">' + esc(p.title || "") + "</div>";
      return field;
    }

    if (label) {
      field.appendChild(el("label", "flabel", esc(label) + (p.required ? '<span class="req">*</span>' : "")));
    }

    var ctrl = el("div", "control");
    var input;

    switch (type) {
      case "switch": {
        var row = el("div", "switch-row");
        row.innerHTML = '<span style="font-size:13px">' + esc(p.onText || "开启") + '</span>';
        var sw = el("label", "switch");
        input = document.createElement("input");
        input.type = "checkbox"; input.name = name; input.checked = !!p.value;
        sw.appendChild(input); sw.appendChild(el("span", "slider"));
        row.appendChild(sw);
        ctrl = row;
        break;
      }
      case "text": {
        input = document.createElement("input");
        input.type = "text"; input.name = name; input.value = p.value == null ? "" : p.value;
        input.placeholder = p.placeholder || "";
        ctrl.appendChild(input);
        break;
      }
      case "textArea": {
        input = document.createElement("textarea");
        input.name = name; input.value = p.value == null ? "" : p.value;
        input.placeholder = p.placeholder || "";
        ctrl.appendChild(input);
        break;
      }
      case "number":
      case "digit": {
        input = document.createElement("input");
        input.type = "number"; input.name = name; input.value = p.value == null ? "" : p.value;
        if (p.min != null) input.min = p.min;
        if (p.max != null) input.max = p.max;
        if (p.step != null) input.step = p.step;
        ctrl.appendChild(input);
        break;
      }
      case "numberRange": {
        var rw = el("div", "range-wrap");
        input = document.createElement("input");
        input.type = "range"; input.name = name;
        input.min = p.min != null ? p.min : 0;
        input.max = p.max != null ? p.max : 100;
        input.step = p.step != null ? p.step : 1;
        input.value = p.value != null ? p.value : input.min;
        var val = el("span", "range-val", String(input.value));
        input.addEventListener("input", function () { val.textContent = input.value; });
        rw.appendChild(input); rw.appendChild(val);
        ctrl.appendChild(rw);
        break;
      }
      case "checkboxGroup": {
        var labels = p.children || [];
        var defs = p.values || [];
        var og = el("div", "opt-group");
        input = []; // 多值：收集为数组
        labels.forEach(function (lb, i) {
          var lbel = el("label");
          var cb = document.createElement("input");
          cb.type = "checkbox"; cb.name = name; cb.value = String(i);
          // values = 默认选中的下标（照 deekeScript.json 语义）
          if (defs.some(function (v) { return String(v) === String(i); })) cb.checked = true;
          lbel.appendChild(cb); lbel.appendChild(document.createTextNode(lb));
          og.appendChild(lbel);
        });
        ctrl.appendChild(og);
        break;
      }
      case "radio": {
        var opts = p.options || [];
        if (opts.length > 3) {
          // 下拉
          input = document.createElement("select");
          input.name = name;
          opts.forEach(function (o) {
            var op = document.createElement("option");
            op.value = o.value; op.textContent = o.label;
            if (String(o.value) === String(p.value)) op.selected = true;
            input.appendChild(op);
          });
          ctrl.appendChild(input);
        } else {
          // 分段按钮
          var seg = el("div", "seg-radio");
          input = [];
          opts.forEach(function (o, i) {
            var lbel = el("label", String(o.value) === String(p.value) ? "on" : "");
            var rb = document.createElement("input");
            rb.type = "radio"; rb.name = name; rb.value = o.value;
            if (String(o.value) === String(p.value)) rb.checked = true;
            lbel.appendChild(rb);
            lbel.appendChild(document.createTextNode(o.label));
            lbel.addEventListener("click", function () {
              Array.prototype.forEach.call(seg.querySelectorAll("label"), function (l) { l.classList.remove("on"); });
              lbel.classList.add("on");
            });
            seg.appendChild(lbel);
          });
          ctrl.appendChild(seg);
        }
        break;
      }
      case "select": {
        input = document.createElement("select");
        input.name = name;
        (p.options || []).forEach(function (o) {
          var op = document.createElement("option");
          op.value = o.value; op.textContent = o.label;
          if (String(o.value) === String(p.value)) op.selected = true;
          input.appendChild(op);
        });
        ctrl.appendChild(input);
        break;
      }
      default: {
        input = document.createElement("input");
        input.type = "text"; input.name = name; input.value = p.value == null ? "" : p.value;
        ctrl.appendChild(input);
      }
    }

    field.appendChild(ctrl);
    if (p.notice) field.appendChild(el("div", "fhint", esc(p.notice)));
    return field;
  }

  /* 收集表单值（供 app.js 保存/运行）*/
  function collectParams(params) {
    var out = {};
    (params || []).forEach(function (p) {
      if (!p || !p.name || p.type === "notice") return;
      var name = p.name;
      if (p.type === "checkboxGroup") {
        var vals = [];
        document.querySelectorAll('input[name="' + name + '"]:checked').forEach(function (cb) { vals.push(cb.value); });
        out[name] = vals;
      } else {
        // 先取选中态（radio/checkbox），取不到再退回第一个（select/text/number）
        var elt = document.querySelector('[name="' + name + '"]:checked') || document.querySelector('[name="' + name + '"]');
        if (elt) {
          if (elt.type === "checkbox") out[name] = elt.checked;
          else out[name] = elt.value;
        }
      }
    });
    return out;
  }

  /* ---------- 话术 / 采集 / 设置 ---------- */
  function renderSpeech(list) {
    var host = $("#view-speech");
    clear(host);
    var add = el("button", "btn primary block", "+ 新建话术");
    add.style.marginBottom = "12px";
    add.addEventListener("click", function () { Engine.onNewSpeech(); });
    host.appendChild(add);
    if (!list || !list.length) {
      host.appendChild(el("div", "empty", '<div class="e-ico">💬</div>暂无话术，点击上方新建'));
      return;
    }
    list.forEach(function (s, i) {
      var item = el("div", "speech-item");
      item.innerHTML = '<div class="sp-top"><span class="sp-cat">' + esc(s.cat || "通用") + '</span>' +
        '<span class="sp-cat" style="background:#eef0f4;color:#4b5563">' + esc(s.scene || "评论/私信") + '</span></div>' +
        '<div class="sp-text">' + esc(s.text) + '</div>' +
        '<div class="sp-actions"><button class="mini-btn" data-edit="' + i + '">编辑</button>' +
        '<button class="mini-btn danger" data-del="' + i + '">删除</button></div>';
      item.querySelector('[data-edit]').addEventListener("click", function () { Engine.onEditSpeech(i); });
      item.querySelector('[data-del]').addEventListener("click", function () { Engine.onDeleteSpeech(i); });
      host.appendChild(item);
    });
  }

  function renderGrab(list) {
    var host = $("#view-grab");
    clear(host);
    if (!list || !list.length) {
      host.appendChild(el("div", "empty", '<div class="e-ico">📇</div>暂无采集记录，运行任务后会自动采集目标用户'));
      return;
    }
    list.forEach(function (g) {
      var item = el("div", "grab-item");
      item.innerHTML = '<div class="avatar">' + esc((g.name || "?").charAt(0)) + '</div>' +
        '<div class="gi-main"><div class="gi-name">' + esc(g.name) + '</div>' +
        '<div class="gi-meta">' + esc(g.platform + " · " + g.uid + " · " + g.time) + '</div></div>' +
        '<span class="gi-status ' + (g.status === "已跟进" ? "followed" : "new") + '">' + esc(g.status) + '</span>';
      host.appendChild(item);
    });
  }

  function renderSetting() {
    var host = $("#view-setting");
    clear(host);
    var card = el("div", "setting-list");
    (CONFIG.settingLists || []).forEach(function (s) {
      if (s.hidden) return;
      var item = el("div", "setting-item");
      item.innerHTML = '<div class="si-ico">' + esc(s.icon || "⚙️") + '</div>' +
        '<div class="si-main"><div class="si-title">' + esc(s.title) + '</div>' +
        (s.description ? '<div class="si-desc">' + esc(s.description) + '</div>' : "") + '</div>' +
        '<div class="si-arrow">›</div>';
      item.addEventListener("click", function () { Engine.onOpenSetting(s); });
      card.appendChild(item);
    });
    host.appendChild(card);

    var about = el("div", "empty", '<div class="e-ico">🚀</div>' + esc(CONFIG.name) + " v" + esc(CONFIG.version) +
      "<br>自动获客管理端（网页演示版）");
    host.appendChild(about);
  }

  function openSettingPage(s) {
    state.lastDetailTitle = s.title;
    openDetail(s.title, function () {
      var wrap = el("div", "setting-page");
      if (s.doc) {
        // 帮助文档：按章节渲染
        s.doc.forEach(function (sec) {
          if (sec.h) wrap.appendChild(el("div", "group-title", esc(sec.h)));
          if (sec.items && sec.items.length) {
            var list = el("div", "doc-list");
            sec.items.forEach(function (it) {
              list.appendChild(el("div", "doc-item", esc(it)));
            });
            wrap.appendChild(list);
          }
        });
      } else if (s.params && s.params.length) {
        var paramsBox = el("div", "params");
        s.params.forEach(function (p) { var f = renderParam(p); if (f) paramsBox.appendChild(f); });
        wrap.appendChild(paramsBox);
        var save = el("button", "btn primary block", "保存设置");
        save.addEventListener("click", function () { Engine.onSaveSetting(s, collectParams(s.params)); });
        wrap.appendChild(save);
        if (s.test) {
          var test = el("button", "btn block", "测试AI生成");
          test.addEventListener("click", function () { Engine.onTestSetting(s, collectParams(s.params)); });
          wrap.appendChild(test);
        }
      } else {
        wrap.appendChild(el("div", "notice", esc(s.description || "该功能为" + s.title + "占位，可在后续接入真实服务。")));
      }
      return wrap;
    });
  }

  /* ---------- 对外接口（app.js 注入回调）---------- */
  var Engine = {
    _callbacks: {},
    on: function (evt, fn) { this._callbacks[evt] = fn; return this; },
    emit: function (evt) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (this._callbacks[evt]) return this._callbacks[evt].apply(null, args);
    },
    emitSpeech: function () { this.emit("speech"); },
    emitGrab: function () { this.emit("grab"); },
    onNewSpeech: function () { this.emit("newSpeech"); },
    onEditSpeech: function (i) { this.emit("editSpeech", i); },
    onDeleteSpeech: function (i) { this.emit("deleteSpeech", i); },
    onOpenSetting: function (s) { this.emit("openSetting", s); },
    onRunTask: function (task, platform, values) { this.emit("runTask", task, platform, values); },
    onSaveTask: function (task, platform, values) { this.emit("saveTask", task, platform, values); },
    onSaveSetting: function (s, values) { this.emit("saveSetting", s, values); },
    onTestSetting: function (s, values) { this.emit("testSetting", s, values); },
    openSettingPage: openSettingPage,
    openTask: openTask,
    renderHome: renderHome,
    renderSpeech: renderSpeech,
    renderGrab: renderGrab,
    renderSetting: renderSetting,
    showTab: showTab,
    init: function () {
      renderTopbar(CONFIG.name, false);
      renderBottomBar();
      renderHome();
    }
  };

  window.Engine = Engine;
})();
