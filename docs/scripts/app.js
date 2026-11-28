/* Stair Climber site shell: views, navigation, theme, lightbox, build stepper,
   filters, saved checklists, system map and the firmware viewer.
   Loaded last (defer), so climb-sim.js and drive-console.js are already listening
   for the "viewchange" event when the first view is shown. */
(function () {
  "use strict";

  var root = document.documentElement;

  function readStore(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* storage unavailable (private mode or file://) - ignore */
    }
  }

  /* ------------------------------------------------------------ theme */
  var themeSwitch = document.getElementById("theme-switch");

  function syncThemeSwitch() {
    themeSwitch.setAttribute("aria-checked", String(root.getAttribute("data-theme") === "night"));
  }

  themeSwitch.addEventListener("click", function () {
    var next = root.getAttribute("data-theme") === "night" ? "paper" : "night";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("scr-theme", next);
    } catch (error) {
      /* ignore */
    }
    syncThemeSwitch();
  });
  syncThemeSwitch();

  /* ------------------------------------------------------- mobile rail */
  var rail = document.getElementById("rail");
  var scrim = document.getElementById("rail-scrim");
  var menuButton = document.getElementById("menu-button");

  function setRail(open) {
    rail.classList.toggle("is-open", open);
    scrim.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
  }

  menuButton.addEventListener("click", function () {
    setRail(!rail.classList.contains("is-open"));
  });
  scrim.addEventListener("click", function () {
    setRail(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && rail.classList.contains("is-open")) {
      setRail(false);
      menuButton.focus();
    }
  });

  /* ------------------------------------------------------------ router */
  var views = Array.prototype.slice.call(document.querySelectorAll("[data-view]"));
  var viewLinks = Array.prototype.slice.call(document.querySelectorAll("[data-view-link]"));

  function findView(id) {
    for (var i = 0; i < views.length; i++) {
      if (views[i].id === id) {
        return views[i];
      }
    }
    return null;
  }

  function showView(view, moveFocus) {
    views.forEach(function (candidate) {
      var active = candidate === view;
      candidate.classList.toggle("is-active", active);
      candidate.hidden = !active;
    });
    viewLinks.forEach(function (link) {
      if (link.getAttribute("data-view-link") === view.id) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
    document.title = view.getAttribute("data-title") + " · Stair Climber";
    root.classList.add("router-ready");
    setRail(false);
    window.scrollTo(0, 0);
    if (moveFocus) {
      var heading = view.querySelector("h1, h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    }
    document.dispatchEvent(new CustomEvent("viewchange", { detail: { id: view.id } }));
  }

  window.addEventListener("hashchange", function () {
    var view = findView(location.hash.slice(1));
    if (view) {
      showView(view, true);
    }
  });

  /* ---------------------------------------------------------- lightbox */
  var lightbox = document.getElementById("lightbox");
  var lightboxImage = document.getElementById("lightbox-image");
  var lightboxCaption = document.getElementById("lightbox-caption");
  var lightboxCount = document.getElementById("lightbox-count");
  var lightboxItems = [];
  var lightboxIndex = 0;

  function visibleZoomLinks(scope) {
    return Array.prototype.slice.call(scope.querySelectorAll("a.zoom")).filter(function (link) {
      return link.offsetParent !== null;
    });
  }

  function showLightboxItem(index) {
    lightboxIndex = (index + lightboxItems.length) % lightboxItems.length;
    var link = lightboxItems[lightboxIndex];
    var thumb = link.querySelector("img");
    lightboxImage.src = link.getAttribute("href");
    lightboxImage.alt = thumb ? thumb.alt : "";
    lightboxCaption.textContent = link.getAttribute("data-caption") || "";
    lightboxCount.textContent = (lightboxIndex + 1) + " / " + lightboxItems.length;
  }

  if (lightbox && typeof lightbox.showModal === "function") {
    document.addEventListener("click", function (event) {
      var link = event.target.closest ? event.target.closest("a.zoom") : null;
      if (!link) {
        return;
      }
      event.preventDefault();
      var scope = link.closest(".photo-wall, .photo-row, .stepper-panel, [data-view]") || document;
      lightboxItems = visibleZoomLinks(scope);
      if (lightboxItems.indexOf(link) === -1) {
        lightboxItems = [link];
      }
      showLightboxItem(lightboxItems.indexOf(link));
      lightbox.showModal();
    });
    lightbox.addEventListener("click", function (event) {
      var action = event.target.getAttribute && event.target.getAttribute("data-lightbox");
      if (event.target === lightbox || action === "close") {
        lightbox.close();
      } else if (action === "prev") {
        showLightboxItem(lightboxIndex - 1);
      } else if (action === "next") {
        showLightboxItem(lightboxIndex + 1);
      }
    });
    lightbox.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") {
        showLightboxItem(lightboxIndex - 1);
      } else if (event.key === "ArrowRight") {
        showLightboxItem(lightboxIndex + 1);
      }
    });
  }

  /* ----------------------------------------------------- build stepper */
  var stepper = document.getElementById("build-stepper");
  if (stepper) {
    var tabs = Array.prototype.slice.call(stepper.querySelectorAll("[role=tab]"));
    var panels = tabs.map(function (tab) {
      return document.getElementById(tab.getAttribute("aria-controls"));
    });
    var stepCount = document.getElementById("stepper-count");
    var currentStage = 0;

    var selectStage = function (index, focusTab) {
      currentStage = (index + tabs.length) % tabs.length;
      tabs.forEach(function (tab, i) {
        var selected = i === currentStage;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        tab.classList.toggle("is-past", i < currentStage);
        panels[i].hidden = !selected;
      });
      stepCount.textContent = (currentStage + 1) + " / " + tabs.length;
      if (focusTab) {
        tabs[currentStage].focus();
      }
    };

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () {
        selectStage(i, false);
      });
      tab.addEventListener("keydown", function (event) {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          selectStage(currentStage + 1, true);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          selectStage(currentStage - 1, true);
        } else if (event.key === "Home") {
          event.preventDefault();
          selectStage(0, true);
        } else if (event.key === "End") {
          event.preventDefault();
          selectStage(tabs.length - 1, true);
        }
      });
    });
    stepper.querySelector("[data-stepper=prev]").addEventListener("click", function () {
      selectStage(currentStage - 1, false);
    });
    stepper.querySelector("[data-stepper=next]").addEventListener("click", function () {
      selectStage(currentStage + 1, false);
    });
    selectStage(0, false);
  }

  /* ----------------------------------------------------------- filters */
  Array.prototype.forEach.call(document.querySelectorAll("[data-filter-group]"), function (group) {
    var target = document.querySelector(group.getAttribute("data-filter-target"));
    var chips = Array.prototype.slice.call(group.querySelectorAll("[data-filter]"));
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var category = chip.getAttribute("data-filter");
        chips.forEach(function (other) {
          other.setAttribute("aria-pressed", String(other === chip));
        });
        Array.prototype.forEach.call(target.children, function (item) {
          item.hidden = category !== "all" && item.getAttribute("data-category") !== category;
        });
      });
    });
  });

  /* -------------------------------------------------- parts checklist */
  var bomRows = document.getElementById("bom-rows");
  if (bomRows) {
    var bomBoxes = Array.prototype.slice.call(bomRows.querySelectorAll("input[data-part]"));
    var bomCount = document.getElementById("bom-count");
    var savedParts = readStore("scr-bom", []);

    var syncBom = function () {
      var ticked = [];
      bomBoxes.forEach(function (box) {
        box.closest("tr").classList.toggle("is-ticked", box.checked);
        if (box.checked) {
          ticked.push(box.getAttribute("data-part"));
        }
      });
      bomCount.textContent = String(ticked.length);
      writeStore("scr-bom", ticked);
    };

    bomBoxes.forEach(function (box) {
      box.checked = savedParts.indexOf(box.getAttribute("data-part")) !== -1;
      box.addEventListener("change", syncBom);
    });
    document.getElementById("bom-reset").addEventListener("click", function () {
      bomBoxes.forEach(function (box) {
        box.checked = false;
      });
      syncBom();
    });
    syncBom();
  }

  /* ------------------------------------------------ flash checklist */
  Array.prototype.forEach.call(document.querySelectorAll(".checklist[data-store]"), function (list) {
    var key = list.getAttribute("data-store");
    var boxes = Array.prototype.slice.call(list.querySelectorAll("input[data-item]"));
    var saved = readStore(key, []);
    boxes.forEach(function (box) {
      box.checked = saved.indexOf(box.getAttribute("data-item")) !== -1;
      box.addEventListener("change", function () {
        writeStore(key, boxes.filter(function (b) { return b.checked; }).map(function (b) {
          return b.getAttribute("data-item");
        }));
      });
    });
  });

  /* -------------------------------------------------------- system map */
  var map = document.getElementById("system-map");
  if (map) {
    var nodes = Array.prototype.slice.call(map.querySelectorAll(".node"));
    var edges = Array.prototype.slice.call(map.querySelectorAll(".edge"));
    var infoBody = document.getElementById("map-info-body");

    var selectNode = function (name) {
      nodes.forEach(function (node) {
        var selected = node.getAttribute("data-node") === name;
        node.classList.toggle("is-selected", selected);
        node.setAttribute("aria-pressed", String(selected));
      });
      edges.forEach(function (edge) {
        var linked = (" " + edge.getAttribute("data-link") + " ").indexOf(" " + name + " ") !== -1;
        edge.classList.toggle("is-linked", linked);
      });
      map.classList.add("has-selection");
      var detail = document.querySelector('[data-node-detail="' + name + '"]');
      infoBody.innerHTML = detail ? detail.innerHTML : "";
    };

    nodes.forEach(function (node) {
      node.addEventListener("click", function () {
        selectNode(node.getAttribute("data-node"));
      });
      node.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectNode(node.getAttribute("data-node"));
        }
      });
    });
    selectNode("uno");
  }

  /* --------------------------------------------------- firmware viewer */
  var codeBody = document.getElementById("code-body");
  if (codeBody) {
    var codeView = document.getElementById("code-view");
    var gutter = document.getElementById("code-gutter");
    var copyButton = document.getElementById("code-copy");
    var downloadLink = document.getElementById("code-download");
    var sources = [codeBody.getAttribute("data-src"), codeBody.getAttribute("data-fallback")];
    var sketchText = "";
    var codeRequested = false;

    var escapeHtml = function (value) {
      return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    };

    var TOKENS = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(^[ \t]*#[a-z]+[^\n]*)|\b(const|unsigned|long|int|char|bool|void|struct|return|if|else|switch|case|break|default|for|while|size_t|uint8_t|true|false|HIGH|LOW|OUTPUT)\b|\b(\d+)\b/gm;
    var TOKEN_CLASSES = [null, "tok-comment", "tok-string", "tok-pre", "tok-key", "tok-num"];

    var highlight = function (source) {
      var html = "";
      var last = 0;
      source.replace(TOKENS, function (match) {
        var offset = arguments[arguments.length - 2];
        var groupIndex = 1;
        while (groupIndex < TOKEN_CLASSES.length && arguments[groupIndex] === undefined) {
          groupIndex++;
        }
        html += escapeHtml(source.slice(last, offset));
        html += '<span class="' + TOKEN_CLASSES[groupIndex] + '">' + escapeHtml(match) + "</span>";
        last = offset + match.length;
        return match;
      });
      return html + escapeHtml(source.slice(last));
    };

    var showSketch = function (source) {
      sketchText = source.replace(/\r\n/g, "\n");
      var lineCount = sketchText.replace(/\n$/, "").split("\n").length;
      var numbers = [];
      for (var i = 1; i <= lineCount; i++) {
        numbers.push(i);
      }
      gutter.textContent = numbers.join("\n");
      codeView.innerHTML = highlight(sketchText.replace(/\n$/, ""));
      copyButton.disabled = false;
      downloadLink.href = URL.createObjectURL(new Blob([sketchText], { type: "text/plain" }));
    };

    var showUnavailable = function () {
      gutter.textContent = "";
      codeView.textContent = "The sketch could not be loaded here. Use the GitHub link above to view it.";
    };

    var loadSketch = function (index) {
      if (index >= sources.length) {
        showUnavailable();
        return;
      }
      fetch(sources[index], { cache: "no-cache" })
        .then(function (response) {
          if (!response.ok) {
            throw new Error("HTTP " + response.status);
          }
          return response.text();
        })
        .then(showSketch)
        .catch(function () {
          loadSketch(index + 1);
        });
    };

    copyButton.addEventListener("click", function () {
      var done = function () {
        copyButton.textContent = "Copied";
        setTimeout(function () {
          copyButton.textContent = "Copy";
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(sketchText).then(done, function () {
          copyButton.textContent = "Select and copy manually";
        });
      }
    });

    document.addEventListener("viewchange", function (event) {
      if (event.detail.id === "firmware" && !codeRequested) {
        codeRequested = true;
        if (typeof fetch === "function") {
          loadSketch(0);
        } else {
          showUnavailable();
        }
      }
    });
  }

  /* ------------------------------------------------------ first view */
  showView(findView(location.hash.slice(1)) || views[0], false);
})();
