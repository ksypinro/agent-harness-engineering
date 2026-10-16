/* Agent Harness Engineering — The Book. Progressive enhancement only: every page reads fine without this file. */
(function () {
  "use strict";

  // Theme: auto (follow OS) -> light -> dark. Stored per viewer; storage may be unavailable.
  var KEY = "ahe-book-theme";
  var root = document.documentElement;
  function readTheme() { try { return localStorage.getItem(KEY) || "auto"; } catch (e) { return "auto"; } }
  function writeTheme(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function apply(v) {
    if (v === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", v);
    var b = document.querySelector(".theme-btn");
    if (b) b.textContent = "Theme: " + v;
  }
  apply(readTheme());

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.querySelector(".theme-btn");
    if (btn) {
      apply(readTheme());
      btn.addEventListener("click", function () {
        var order = ["auto", "light", "dark"];
        var next = order[(order.indexOf(readTheme()) + 1) % order.length];
        writeTheme(next); apply(next);
      });
    }

    // Scroll-spy for the in-page table of contents.
    var links = Array.prototype.slice.call(document.querySelectorAll("#toc a[href^='#']"));
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    if (links.length) {
      var ticking = false;
      var spy = function () {
        ticking = false;
        var current = targets[0] ? targets[0].id : null;
        for (var i = 0; i < targets.length; i++) {
          var t = targets[i]; if (!t) continue;
          if (t.getBoundingClientRect().top < window.innerHeight * 0.3) current = t.id;
        }
        links.forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + current); });
      };
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; window.requestAnimationFrame(spy); }
      }, { passive: true });
      spy();
    }

    // Print: open every self-check answer so the printed book is complete.
    window.addEventListener("beforeprint", function () {
      document.querySelectorAll("details").forEach(function (d) { d.setAttribute("open", ""); });
    });
  });
})();
