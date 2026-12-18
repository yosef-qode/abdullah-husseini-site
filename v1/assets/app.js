(function () {
  "use strict";

  var KEY = "abdullah-husseini-site-v1";
  var STYLES = ["formal", "modern", "heritage"];
  var NAMES = { formal: "رسمي", modern: "حديث", heritage: "تراثي" };
  var FIELDS = {
    name: "الاسم",
    role: "الصفة",
    bio1: "النبذة، السطر 1",
    bio2: "النبذة، السطر 2",
    bio3: "النبذة، السطر 3",
    bio4: "النبذة، السطر 4",
    phone1: "الهاتف الأول",
    phone2: "الهاتف الثاني",
    phone3: "الهاتف الثالث",
    email: "البريد الإلكتروني",
    address: "العنوان"
  };

  var html = document.documentElement;
  var variants = Array.prototype.slice.call(document.querySelectorAll("[data-variant]"));
  var picks = Array.prototype.slice.call(document.querySelectorAll("[data-pick]"));
  var editToggle = document.getElementById("editToggle");
  var panel = document.getElementById("editPanel");
  var countEl = document.getElementById("editCount");
  var listEl = document.getElementById("editList");
  var warnEl = document.getElementById("editWarn");
  var resetEl = document.getElementById("reset");
  var shareEl = document.getElementById("share");
  var downloadEl = document.getElementById("download");
  var liveEl = document.getElementById("live");

  var original = {};
  var edits = {};
  var style = "formal";
  var editing = false;
  var storageOk = true;

  Array.prototype.forEach.call(document.querySelectorAll("[data-f]"), function (el) {
    var f = el.getAttribute("data-f");
    if (!(f in original)) original[f] = el.textContent.trim();
  });

  function fields() {
    return Object.keys(FIELDS);
  }

  function changed() {
    return fields().filter(function (f) {
      return Object.prototype.hasOwnProperty.call(edits, f) && edits[f] !== original[f];
    });
  }

  function announce(text) {
    liveEl.textContent = "";
    window.setTimeout(function () { liveEl.textContent = text; }, 60);
  }

  function persist() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ style: style, edits: edits }));
      storageOk = true;
    } catch (err) {
      storageOk = false;
    }
    warnEl.hidden = storageOk;
  }

  function load() {
    var stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(KEY) || "null");
    } catch (err) {
      storageOk = false;
      warnEl.hidden = false;
    }
    if (stored && typeof stored === "object") {
      if (stored.edits && typeof stored.edits === "object") {
        fields().forEach(function (f) {
          if (typeof stored.edits[f] === "string") edits[f] = stored.edits[f];
        });
      }
      if (STYLES.indexOf(stored.style) !== -1) style = stored.style;
    }
    var asked = new URLSearchParams(window.location.search).get("style");
    if (STYLES.indexOf(asked) !== -1) style = asked;
  }

  function applyEdits() {
    fields().forEach(function (f) {
      if (!Object.prototype.hasOwnProperty.call(edits, f)) return;
      Array.prototype.forEach.call(document.querySelectorAll('[data-f="' + f + '"]'), function (el) {
        if (el.textContent !== edits[f]) el.textContent = edits[f];
      });
    });
  }

  function setStyle(next, opts) {
    if (STYLES.indexOf(next) === -1) return;
    style = next;
    html.setAttribute("data-style", next);
    variants.forEach(function (v) {
      v.hidden = v.getAttribute("data-variant") !== next;
    });
    picks.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-pick") === next ? "true" : "false");
    });
    if (!opts || opts.url !== false) {
      try {
        var url = new URL(window.location.href);
        url.searchParams.set("style", next);
        window.history.replaceState(null, "", url.toString());
      } catch (err) { /* file:// and old browsers keep the current URL */ }
    }
    persist();
    refreshShare();
    if (opts && opts.say) announce("تم اختيار الشكل: " + NAMES[next]);
  }

  function siteUrl() {
    if (window.location.protocol === "file:") return window.location.href.split("?")[0];
    return window.location.origin + window.location.pathname;
  }

  function payload() {
    var keys = changed();
    var out = [];
    out.push("طلب نسخة موقع د/ عبدالله الحسيني");
    out.push("الشكل المختار: " + NAMES[style]);
    out.push("الرابط بنفس الشكل: " + siteUrl() + "?style=" + style);
    if (!keys.length) {
      out.push("التعديلات: لا توجد تعديلات على النص.");
    } else {
      out.push("التعديلات (" + keys.length + "):");
      keys.forEach(function (f, i) {
        out.push((i + 1) + ") " + FIELDS[f]);
        out.push("   الأصلي: " + original[f]);
        out.push("   بعد التعديل: " + edits[f]);
      });
    }
    return out.join("\n") + "\n";
  }

  function refreshShare() {
    shareEl.setAttribute("href", "https://wa.me/201132694653?text=" + encodeURIComponent(payload()));
  }

  function refreshPanel() {
    var keys = changed();
    if (!keys.length) {
      countEl.textContent = "لا توجد تعديلات بعد.";
    } else {
      countEl.textContent = "عدد التعديلات: " + keys.length;
    }
    listEl.textContent = "";
    keys.forEach(function (f) {
      var li = document.createElement("li");
      var b = document.createElement("b");
      b.textContent = FIELDS[f] + ": ";
      li.appendChild(b);
      li.appendChild(document.createTextNode(edits[f]));
      listEl.appendChild(li);
    });
    resetEl.hidden = keys.length === 0;
  }

  function saveField(f, value) {
    if (!f) return;
    if (value === original[f]) {
      delete edits[f];
    } else {
      edits[f] = value;
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-f="' + f + '"]'), function (el) {
      if (el !== document.activeElement && el.textContent !== value) el.textContent = value;
    });
    persist();
    refreshPanel();
    refreshShare();
  }

  function normalize(value) {
    return value.replace(/\s+/g, " ").trim();
  }

  function setEditing(next) {
    editing = next;
    html.setAttribute("data-editing", next ? "true" : "false");
    editToggle.setAttribute("aria-pressed", next ? "true" : "false");
    panel.hidden = !next;
    Array.prototype.forEach.call(document.querySelectorAll("[data-f]"), function (el) {
      if (next) {
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "false");
        el.setAttribute("aria-label", "حقل نصي: " + FIELDS[el.getAttribute("data-f")]);
      } else {
        el.removeAttribute("contenteditable");
        el.removeAttribute("aria-label");
        el.textContent = normalize(el.textContent);
      }
    });
    if (next) {
      refreshPanel();
      var first = document.querySelector('.v:not([hidden]) [data-f]');
      if (first) first.focus();
      announce("التعديل مفتوح. اضغط على أي نص وعدّله.");
    } else {
      announce("التعديل مقفول.");
    }
  }

  document.addEventListener("input", function (e) {
    if (!editing) return;
    var el = e.target.closest ? e.target.closest("[data-f]") : null;
    if (!el) return;
    saveField(el.getAttribute("data-f"), el.textContent.replace(/\s+/g, " "));
  });

  document.addEventListener("blur", function (e) {
    if (!editing) return;
    var el = e.target.closest ? e.target.closest("[data-f]") : null;
    if (!el) return;
    var clean = normalize(el.textContent);
    if (el.textContent !== clean) el.textContent = clean;
    saveField(el.getAttribute("data-f"), clean);
  }, true);

  document.addEventListener("keydown", function (e) {
    if (!editing) return;
    if (e.key === "Enter") {
      var el = e.target.closest ? e.target.closest("[data-f]") : null;
      if (el) { e.preventDefault(); el.blur(); }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
      editToggle.focus();
    }
  });

  document.addEventListener("paste", function (e) {
    if (!editing) return;
    var el = e.target.closest ? e.target.closest("[data-f]") : null;
    if (!el) return;
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData).getData("text");
    document.execCommand("insertText", false, text.replace(/\s+/g, " "));
  });

  document.addEventListener("click", function (e) {
    if (!editing) return;
    var link = e.target.closest ? e.target.closest("a") : null;
    if (link && link.closest("[data-f], .m-contact, .f-contact, .h-contact")) e.preventDefault();
  });

  picks.forEach(function (b) {
    b.addEventListener("click", function () {
      setStyle(b.getAttribute("data-pick"), { say: true });
    });
  });

  editToggle.addEventListener("click", function () {
    setEditing(!editing);
  });

  resetEl.addEventListener("click", function () {
    edits = {};
    fields().forEach(function (f) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-f="' + f + '"]'), function (el) {
        el.textContent = original[f];
      });
    });
    persist();
    refreshPanel();
    refreshShare();
    announce("تم الرجوع إلى النص الأصلي.");
  });

  downloadEl.addEventListener("click", function () {
    var stamp = new Date().toISOString().slice(0, 10);
    var blob = new Blob(["\ufeff" + payload()], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "abdullah-husseini-" + style + "-" + stamp + ".txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    announce("تم تنزيل الملف: " + a.download);
  });

  load();
  applyEdits();
  setStyle(style, { url: false });
  refreshPanel();
})();
