/* تغيير الشكل: يحفظ الاختيار في المتصفح ويكتبه في الرابط، ويعمل بدون الصفحة لو الجافاسكربت متوقف. */
(function () {
  var root = document.documentElement;
  var bar = document.getElementById("themeBar");
  if (!bar) return;
  var key = "ah-theme";
  var buttons = bar.querySelectorAll("button[data-set]");

  function save(name) {
    try { window.localStorage.setItem(key, name); } catch (e) {}
    try {
      var u = new URL(window.location.href);
      if (name === "formal") { u.searchParams.delete("theme"); }
      else { u.searchParams.set("theme", name); }
      window.history.replaceState(null, "", u.href);
    } catch (e) {}
  }

  function paint(name) {
    root.setAttribute("data-theme", name);
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-set") === name ? "true" : "false");
    }
  }

  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", function () {
      var name = this.getAttribute("data-set");
      paint(name);
      save(name);
    });
  }

  paint(root.getAttribute("data-theme") || "formal");
  bar.removeAttribute("hidden");
})();
