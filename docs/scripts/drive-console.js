/* Drive console: a browser copy of the sketch's command logic.
   Same constants as arduino/StairClimberBT/StairClimberBT.ino:
   power-on PWM 200, levels 0-9 -> map(level, 0, 9, 100, 235), q -> 255,
   spin turns at 70 %, and a fail-safe stop after more than 1000 ms of silence. */
(function () {
  "use strict";

  var consoleRoot = document.getElementById("drive-console");
  if (!consoleRoot) {
    return;
  }

  var START_PWM = 200;
  var LEVEL_0_PWM = 100;
  var LEVEL_9_PWM = 235;
  var FULL_PWM = 255;
  var SPIN_PERCENT = 70;
  var LINK_TIMEOUT_MS = 1000;
  var REPEAT_MS = 120;            /* how often a held app button re-sends its key */
  var MAX_LOG_LINES = 80;
  var TOP_SPEED_PX = 120;         /* top-view floor speed at PWM 255, px/s */
  var TRACK_PX = 120;             /* wheel separation in the top view */
  var TREAD_SPACING = 14;

  var state = {
    drivePwm: START_PWM,
    left: 0,
    right: 0,
    lastCommandAt: null,
    tripped: false,
    held: null,
    repeatTimer: 0,
    heading: 0,
    x: 0,
    y: 0,
    leftTread: 0,
    rightTread: 0
  };

  var pads = Array.prototype.slice.call(consoleRoot.querySelectorAll(".pad"));
  var speedKeys = Array.prototype.slice.call(consoleRoot.querySelectorAll(".speed-keys [data-cmd]"));
  var stopOnRelease = document.getElementById("stop-on-release");
  var linkPill = document.getElementById("link-pill");
  var motionPill = document.getElementById("motion-pill");
  var storedSpeed = document.getElementById("stored-speed");
  var serialLog = document.getElementById("serial-log");
  var watchdog = document.getElementById("watchdog");
  var watchdogFill = document.getElementById("watchdog-fill");
  var watchdogTime = document.getElementById("watchdog-time");
  var floorGrid = document.getElementById("floor-grid");
  var leftArrow = document.getElementById("left-arrow");
  var rightArrow = document.getElementById("right-arrow");
  var pins = {
    in1: document.getElementById("pin-in1"),
    in2: document.getElementById("pin-in2"),
    ena: document.getElementById("pin-ena"),
    in3: document.getElementById("pin-in3"),
    in4: document.getElementById("pin-in4"),
    enb: document.getElementById("pin-enb"),
    dutyLeft: document.getElementById("duty-left"),
    dutyRight: document.getElementById("duty-right")
  };

  /* --------------------------------------------- firmware logic (copy) */
  function arduinoMap(x, inMin, inMax, outMin, outMax) {
    return Math.trunc((x - inMin) * (outMax - outMin) / (inMax - inMin)) + outMin;
  }

  function spinPwm() {
    return Math.trunc(state.drivePwm * SPIN_PERCENT / 100);
  }

  function setWheels(leftPower, rightPower) {
    state.left = leftPower;
    state.right = rightPower;
  }

  function runCommand(command) {
    if (command >= "0" && command <= "9") {
      state.drivePwm = arduinoMap(command.charCodeAt(0) - 48, 0, 9, LEVEL_0_PWM, LEVEL_9_PWM);
      return;
    }
    switch (command) {
      case "F": setWheels(state.drivePwm, state.drivePwm); break;
      case "B": setWheels(-state.drivePwm, -state.drivePwm); break;
      case "L": setWheels(-spinPwm(), spinPwm()); break;
      case "R": setWheels(spinPwm(), -spinPwm()); break;
      case "S": setWheels(0, 0); break;
      case "q": state.drivePwm = FULL_PWM; break;
      default: break;
    }
  }

  /* -------------------------------------------------------- serial log */
  function log(textLine, kind) {
    var last = serialLog.lastElementChild;
    if (last && last.getAttribute("data-text") === textLine && !kind) {
      var count = parseInt(last.getAttribute("data-count"), 10) + 1;
      last.setAttribute("data-count", String(count));
      last.querySelector(".repeat").textContent = "×" + count;
      return;
    }
    var line = document.createElement("li");
    line.setAttribute("data-text", textLine);
    line.setAttribute("data-count", "1");
    if (kind) {
      line.className = kind;
    }
    line.textContent = textLine;
    var repeat = document.createElement("span");
    repeat.className = "repeat";
    line.appendChild(repeat);
    serialLog.appendChild(line);
    while (serialLog.children.length > MAX_LOG_LINES) {
      serialLog.removeChild(serialLog.firstElementChild);
    }
    serialLog.scrollTop = serialLog.scrollHeight;
  }

  function send(command) {
    state.lastCommandAt = performance.now();
    state.tripped = false;
    log("Command: " + command);
    runCommand(command);
    renderReadouts();
  }

  /* ------------------------------------------------------- hold logic */
  function padFor(command) {
    for (var i = 0; i < pads.length; i++) {
      if (pads[i].getAttribute("data-cmd") === command) {
        return pads[i];
      }
    }
    return null;
  }

  function startHold(command) {
    if (command === "S") {
      endHold(state.held, false);
      send("S");
      flash(padFor("S"));
      return;
    }
    if (state.held === command) {
      return;
    }
    endHold(state.held, false);
    state.held = command;
    var pad = padFor(command);
    if (pad) {
      pad.classList.add("is-held");
    }
    send(command);
    state.repeatTimer = setInterval(function () {
      send(command);
    }, REPEAT_MS);
  }

  function endHold(command, allowStop) {
    if (!command || state.held !== command) {
      return;
    }
    clearInterval(state.repeatTimer);
    state.repeatTimer = 0;
    state.held = null;
    var pad = padFor(command);
    if (pad) {
      pad.classList.remove("is-held");
    }
    if (allowStop && stopOnRelease.checked) {
      send("S");
    }
  }

  function flash(element) {
    if (!element) {
      return;
    }
    element.classList.add("is-held");
    setTimeout(function () {
      element.classList.remove("is-held");
    }, 140);
  }

  pads.forEach(function (pad) {
    var command = pad.getAttribute("data-cmd");
    pad.addEventListener("pointerdown", function (event) {
      event.preventDefault();
      if (pad.setPointerCapture) {
        pad.setPointerCapture(event.pointerId);
      }
      startHold(command);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
      pad.addEventListener(type, function () {
        endHold(command, true);
      });
    });
    pad.addEventListener("keydown", function (event) {
      if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault();
        startHold(command);
      }
    });
    pad.addEventListener("keyup", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        endHold(command, true);
      }
    });
    pad.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });
  });

  speedKeys.forEach(function (key) {
    key.addEventListener("click", function () {
      send(key.getAttribute("data-cmd"));
      flash(key);
    });
  });

  document.getElementById("serial-clear").addEventListener("click", function () {
    serialLog.textContent = "";
  });

  /* ---------------------------------------------------------- keyboard */
  var KEY_MAP = {
    ArrowUp: "F", f: "F", F: "F",
    ArrowDown: "B", b: "B", B: "B",
    ArrowLeft: "L", l: "L", L: "L",
    ArrowRight: "R", r: "R", R: "R",
    " ": "S", s: "S", S: "S",
    q: "q", Q: "q"
  };
  var viewActive = false;

  function keyCommand(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return null;
    }
    if (/^[0-9]$/.test(event.key)) {
      return event.key;
    }
    return KEY_MAP[event.key] || null;
  }

  function ignoredTarget(event) {
    var target = event.target;
    if (!target || !target.closest) {
      return false;
    }
    if (target.closest("input, textarea, select, [contenteditable]")) {
      return true;
    }
    return (event.key === " " || event.key === "Enter") && target.closest("button, a");
  }

  document.addEventListener("keydown", function (event) {
    if (!viewActive || ignoredTarget(event)) {
      return;
    }
    var command = keyCommand(event);
    if (!command) {
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    if ("FBLR".indexOf(command) !== -1) {
      startHold(command);
    } else if (command === "S") {
      startHold("S");
    } else {
      send(command);
      speedKeys.forEach(function (key) {
        if (key.getAttribute("data-cmd") === command) {
          flash(key);
        }
      });
    }
  });

  document.addEventListener("keyup", function (event) {
    var command = keyCommand(event);
    if (command && "FBLR".indexOf(command) !== -1) {
      endHold(command, true);
    }
  });

  window.addEventListener("blur", function () {
    endHold(state.held, true);
  });

  /* ---------------------------------------------------------- readouts */
  function levelText(isHigh, element) {
    element.textContent = isHigh ? "HIGH" : "LOW";
    element.classList.toggle("is-high", isHigh);
  }

  function percent(pwm) {
    return Math.round(100 * Math.abs(pwm) / 255);
  }

  function describeMotion() {
    var l = state.left;
    var r = state.right;
    if (l === 0 && r === 0) {
      return state.tripped ? { text: "Fail-safe stop", kind: "pill--stop" } : { text: "Stopped", kind: "" };
    }
    if (l > 0 && r > 0) {
      return { text: "Forward · PWM " + l, kind: "pill--go" };
    }
    if (l < 0 && r < 0) {
      return { text: "Reverse · PWM " + (-l), kind: "pill--go" };
    }
    if (l < 0 && r > 0) {
      return { text: "Spin left · PWM " + r, kind: "pill--wait" };
    }
    return { text: "Spin right · PWM " + l, kind: "pill--wait" };
  }

  function renderReadouts() {
    levelText(state.left > 0, pins.in1);
    levelText(state.left < 0, pins.in2);
    levelText(state.right > 0, pins.in3);
    levelText(state.right < 0, pins.in4);
    pins.ena.textContent = "PWM " + Math.abs(state.left) + " · " + percent(state.left) + " %";
    pins.enb.textContent = "PWM " + Math.abs(state.right) + " · " + percent(state.right) + " %";
    pins.dutyLeft.style.width = percent(state.left) + "%";
    pins.dutyRight.style.width = percent(state.right) + "%";
    pins.dutyLeft.classList.toggle("is-reverse", state.left < 0);
    pins.dutyRight.classList.toggle("is-reverse", state.right < 0);

    var motion = describeMotion();
    motionPill.textContent = motion.text;
    motionPill.className = "pill " + motion.kind;

    storedSpeed.textContent = "PWM " + state.drivePwm + " · " + percent(state.drivePwm) + " %";
    speedKeys.forEach(function (key) {
      var command = key.getAttribute("data-cmd");
      var pwm = command === "q" ? FULL_PWM : arduinoMap(command.charCodeAt(0) - 48, 0, 9, LEVEL_0_PWM, LEVEL_9_PWM);
      key.classList.toggle("is-current", pwm === state.drivePwm);
    });

    [[leftArrow, state.left], [rightArrow, state.right]].forEach(function (pair) {
      var arrow = pair[0];
      var power = pair[1];
      arrow.style.opacity = power === 0 ? "0" : String(0.35 + 0.65 * Math.abs(power) / 255);
      arrow.style.transform = power < 0 ? "translateY(116px) scaleY(-1)" : "none";
    });
  }

  /* ------------------------------------------------- top-view animation */
  function buildTreads(groupId, wheelX) {
    var group = document.getElementById(groupId);
    var lines = [];
    for (var i = 0; i < 9; i++) {
      var line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("class", "rb-tread");
      line.setAttribute("x1", String(wheelX));
      line.setAttribute("x2", String(wheelX + 16));
      group.appendChild(line);
      lines.push(line);
    }
    return lines;
  }

  var leftTreads = buildTreads("left-treads", 92);
  var rightTreads = buildTreads("right-treads", 212);

  function placeTreads(lines, offset) {
    var shift = ((offset % TREAD_SPACING) + TREAD_SPACING) % TREAD_SPACING;
    lines.forEach(function (line, i) {
      var y = 44 - TREAD_SPACING + i * TREAD_SPACING + shift;
      line.setAttribute("y1", y.toFixed(1));
      line.setAttribute("y2", (y + 5).toFixed(1));
    });
  }

  var lastFrame = null;
  var frameRequest = 0;

  /* fail-safe, exactly like loop(): stop once millis() - lastCommandAt > 1000.
     Runs on its own timer, like the firmware's loop(), not on animation frames. */
  function watchdogTick() {
    if (state.lastCommandAt === null) {
      return;
    }
    var silence = performance.now() - state.lastCommandAt;
    if (silence > LINK_TIMEOUT_MS && (state.left !== 0 || state.right !== 0)) {
      setWheels(0, 0);
      state.tripped = true;
      log("// fail-safe: no command for over 1 s, both wheels stopped", "is-note");
      renderReadouts();
    }
  }
  setInterval(watchdogTick, 50);

  function frame(now) {
    if (!viewActive) {
      return;
    }
    var dt = lastFrame === null ? 0 : Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    /* link watchdog display */
    if (state.lastCommandAt !== null) {
      var silence = Math.max(0, performance.now() - state.lastCommandAt);
      var fraction = Math.min(1, silence / LINK_TIMEOUT_MS);
      watchdogFill.style.width = (100 * fraction).toFixed(1) + "%";
      watchdog.classList.toggle("is-late", fraction > 0.6 && fraction < 1);
      watchdog.classList.toggle("is-tripped", fraction >= 1);
      watchdogTime.textContent = silence > 9999 ? "silent > 10 s" : (silence / 1000).toFixed(2) + " s since last";
      linkPill.textContent = state.held ? "Sending " + state.held : (fraction >= 1 ? "Link quiet" : "Link alive");
    }

    /* differential drive: v = (vl + vr) / 2, omega = (vr - vl) / track */
    var vLeft = TOP_SPEED_PX * state.left / 255;
    var vRight = TOP_SPEED_PX * state.right / 255;
    var forward = (vLeft + vRight) / 2;
    var turnRate = (vRight - vLeft) / TRACK_PX;
    state.heading += turnRate * dt;
    state.x -= Math.sin(state.heading) * forward * dt;
    state.y -= Math.cos(state.heading) * forward * dt;
    state.leftTread += vLeft * dt;
    state.rightTread += vRight * dt;
    floorGrid.setAttribute("patternTransform",
      "translate(160 110) rotate(" + (state.heading * 180 / Math.PI).toFixed(2) + ") translate(" +
      (-state.x).toFixed(2) + " " + (-state.y).toFixed(2) + ")");
    placeTreads(leftTreads, state.leftTread);
    placeTreads(rightTreads, state.rightTread);

    frameRequest = requestAnimationFrame(frame);
  }

  document.addEventListener("viewchange", function (event) {
    viewActive = event.detail.id === "console";
    if (viewActive) {
      lastFrame = null;
      cancelAnimationFrame(frameRequest);
      frameRequest = requestAnimationFrame(frame);
    } else {
      endHold(state.held, true);
    }
  });

  log("StairClimberBT ready - pair the phone and send F/B/L/R/S", "is-boot");
  placeTreads(leftTreads, 0);
  placeTreads(rightTreads, 0);
  renderReadouts();
})();
