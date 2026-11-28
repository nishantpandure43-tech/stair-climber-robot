/* Tri-lobe wheel climbing simulator (idealised tip-pivot model).
   Units: R = 1 is the distance from the axle to a lobe tip. World y points up.
   The wheel rotates clockwise about the lobe tip that touches the stairs until
   another tip touches; that tip becomes the next pivot. The spine hangs from
   the axle and drops until the rear wheel or the spine rests on the stairs. */
(function () {
  "use strict";

  var card = document.getElementById("climb-sim");
  var svg = document.getElementById("sim-svg");
  if (!card || !svg) {
    return;
  }

  var NS = "http://www.w3.org/2000/svg";
  var DEG = Math.PI / 180;
  var THIRD = 2 * Math.PI / 3;
  var STEP_COUNT = 3;
  var FIRST_RISER_X = 3.0;
  var TREAD_RATIO = 1.65;
  var SPINE_LENGTH = 3.2;
  var REAR_RADIUS = 0.3;
  var ANGULAR_SPEED = 80 * DEG;      /* wheel rotation per second at 1x */
  var END_PAUSE_MS = 1400;
  var WHEEL_PATH = "M1.000 0.000 Q0.733 0.573 0.170 0.294 Q-0.049 0.397 -0.500 0.866 " +
    "Q-0.862 0.348 -0.340 0.000 Q-0.319 -0.241 -0.500 -0.866 Q0.129 -0.921 0.170 -0.294 " +
    "Q0.368 -0.156 1.000 -0.000Z";
  var PHASE_NAMES = { roll: "Roll", hook: "Hook", vault: "Vault", land: "Land" };

  /* -------------------------------------------------------- geometry */
  function stairTop(x, stairs) {
    if (x < stairs.firstX) {
      return 0;
    }
    var level = Math.floor((x - stairs.firstX) / stairs.tread) + 1;
    return stairs.riser * Math.min(stairs.count, level);
  }

  function tipsOf(hub, phi) {
    var tips = [];
    for (var k = 0; k < 3; k++) {
      tips.push({ x: hub.x + Math.cos(phi + k * THIRD), y: hub.y + Math.sin(phi + k * THIRD) });
    }
    return tips;
  }

  function rotateAbout(point, centre, angle) {
    var dx = point.x - centre.x;
    var dy = point.y - centre.y;
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    return { x: centre.x + c * dx - s * dy, y: centre.y + s * dx + c * dy };
  }

  function penetrating(tips, pivotPoint, pivotIndex, angle, stairs) {
    var hits = [];
    for (var k = 0; k < 3; k++) {
      if (k === pivotIndex) {
        continue;
      }
      var moved = rotateAbout(tips[k], pivotPoint, -angle);
      if (moved.y < stairTop(moved.x, stairs) - 1e-9) {
        hits.push(k);
      }
    }
    return hits;
  }

  function surfaceOf(point, stairs) {
    for (var j = 0; j < stairs.count; j++) {
      var faceX = stairs.firstX + j * stairs.tread;
      if (Math.abs(point.x - faceX) < 1e-3 && point.y < (j + 1) * stairs.riser - 1e-3) {
        return { kind: "riser", step: j + 1, level: j + 0.5 };
      }
    }
    if (point.y < 1e-3) {
      return { kind: "floor", level: 0 };
    }
    return { kind: "tread", level: Math.round(point.y / stairs.riser) };
  }

  function simulate(riser) {
    var stairs = { riser: riser, tread: riser * TREAD_RATIO, firstX: FIRST_RISER_X, count: STEP_COUNT };
    var endX = stairs.firstX + (stairs.count - 1) * stairs.tread + 2.5;
    var hub = { x: 0, y: 0.5 };
    var phi = -Math.PI / 6;
    var pivot = 0;
    var segments = [];
    var status = "climbed";
    var lastOnRiser = false;
    var start = 0;

    for (var guard = 0; guard < 60; guard++) {
      var tips = tipsOf(hub, phi);
      var pivotPoint = tips[pivot];
      var step = 0.25 * DEG;
      var swept = 0;
      var hit = null;
      while (swept < 2 * Math.PI) {
        var trial = swept + step;
        if (penetrating(tips, pivotPoint, pivot, trial, stairs).length) {
          var lo = swept;
          var hi = trial;
          for (var i = 0; i < 48; i++) {
            var mid = (lo + hi) / 2;
            if (penetrating(tips, pivotPoint, pivot, mid, stairs).length) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          hit = { sweep: lo, candidates: penetrating(tips, pivotPoint, pivot, hi, stairs) };
          break;
        }
        swept = trial;
      }
      if (!hit) {
        status = "stuck";
        break;
      }

      var endHub = rotateAbout(hub, pivotPoint, -hit.sweep);
      var endPhi = phi - hit.sweep;
      var endTips = tipsOf(endHub, endPhi);
      var next = hit.candidates[0];
      var bestGap = Infinity;
      hit.candidates.forEach(function (k) {
        var gap = Math.abs(endTips[k].y - stairTop(endTips[k].x + 1e-6, stairs));
        if (gap < bestGap) {
          bestGap = gap;
          next = k;
        }
      });
      var contact = endTips[next];
      var onRiser = contact.y < stairTop(contact.x + 1e-6, stairs) - 1e-6;

      segments.push({
        start: start,
        sweep: hit.sweep,
        pivot: pivotPoint,
        hub0: hub,
        phi0: phi,
        contact: contact,
        from: surfaceOf(pivotPoint, stairs),
        to: surfaceOf(contact, stairs)
      });
      start += hit.sweep;
      hub = endHub;
      phi = endPhi;
      if (onRiser && lastOnRiser) {
        status = "stalled";
        break;
      }
      lastOnRiser = onRiser;
      pivot = next;
      if (hub.x > endX) {
        break;
      }
    }
    return { stairs: stairs, segments: segments, total: start, status: status };
  }

  function stateAt(sim, s) {
    var segments = sim.segments;
    var index = segments.length - 1;
    for (var i = 0; i < segments.length; i++) {
      if (s <= segments[i].start + segments[i].sweep) {
        index = i;
        break;
      }
    }
    var segment = segments[index];
    var local = Math.max(0, Math.min(segment.sweep, s - segment.start));
    return {
      index: index,
      segment: segment,
      progress: segment.sweep > 0 ? local / segment.sweep : 1,
      hub: rotateAbout(segment.hub0, segment.pivot, -local),
      phi: segment.phi0 - local
    };
  }

  function circleHitsStairs(centre, radius, stairs) {
    if (centre.y < radius) {
      return true;
    }
    for (var j = 1; j <= stairs.count; j++) {
      var faceX = stairs.firstX + (j - 1) * stairs.tread;
      var top = j * stairs.riser;
      var nearestX = Math.max(faceX, centre.x);
      var nearestY = Math.min(top, centre.y);
      if (Math.hypot(centre.x - nearestX, centre.y - nearestY) < radius) {
        return true;
      }
    }
    return false;
  }

  function segmentHitsStairs(a, b, stairs) {
    for (var i = 1; i <= 60; i++) {
      var t = 0.04 + 0.96 * i / 60;
      var x = a.x + t * (b.x - a.x);
      var y = a.y + t * (b.y - a.y);
      if (y < stairTop(x, stairs)) {
        return true;
      }
    }
    return false;
  }

  function bodyPose(hub, stairs) {
    function rearAt(droop) {
      return { x: hub.x - SPINE_LENGTH * Math.cos(droop), y: hub.y - SPINE_LENGTH * Math.sin(droop) };
    }
    function blocked(droop) {
      var rear = rearAt(droop);
      return circleHitsStairs(rear, REAR_RADIUS, stairs) || segmentHitsStairs(hub, rear, stairs);
    }
    var droop = -70 * DEG;
    var step = 1.5 * DEG;
    while (droop < 89 * DEG && !blocked(droop + step)) {
      droop += step;
    }
    var lo = droop;
    var hi = droop + step;
    for (var i = 0; i < 18; i++) {
      var mid = (lo + hi) / 2;
      if (blocked(mid)) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return rearAt(lo);
  }

  function phaseOf(state) {
    var from = state.segment.from;
    var to = state.segment.to;
    var u = state.progress;
    if (from.kind === "riser") {
      return u < 0.75 ? "vault" : "land";
    }
    if (to.kind === "riser") {
      return u < 0.55 ? "roll" : "hook";
    }
    if (to.level > from.level) {
      if (u < 0.4) {
        return "hook";
      }
      return u < 0.85 ? "vault" : "land";
    }
    return "roll";
  }

  function describeSurface(surface, stairs) {
    if (surface.kind === "floor") {
      return "Lobe tip on the floor";
    }
    if (surface.kind === "riser") {
      return "Lobe tip against riser " + surface.step;
    }
    if (surface.level >= stairs.count) {
      return "Lobe tip on the top landing";
    }
    return "Lobe tip on step " + surface.level;
  }

  /* -------------------------------------------------------- drawing */
  function el(name, attributes, parent) {
    var node = document.createElementNS(NS, name);
    Object.keys(attributes || {}).forEach(function (key) {
      node.setAttribute(key, attributes[key]);
    });
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  var defs = el("defs", {}, svg);
  var hatch = el("pattern", { id: "sim-hatch", width: "0.28", height: "0.28", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { "class": "sim-hatch-bg", width: "0.28", height: "0.28" }, hatch);
  el("line", { "class": "sim-hatch-line", x1: "0", y1: "0", x2: "0", y2: "0.28" }, hatch);

  var world = el("g", { transform: "scale(1,-1)" }, svg);
  var stairsPath = el("path", { "class": "sim-stairs" }, world);
  var trail = el("polyline", { "class": "sim-trail" }, world);
  var footprints = el("g", {}, world);
  var spineEdge = el("line", { "class": "sim-spine-edge" }, world);
  var spine = el("line", { "class": "sim-spine" }, world);
  var rear = el("circle", { "class": "sim-rear", r: String(REAR_RADIUS) }, world);
  var rearHub = el("circle", { "class": "sim-rear-hub", r: "0.09" }, world);
  var wheel = el("g", {}, world);
  el("path", { "class": "sim-lobe", d: WHEEL_PATH }, wheel);
  for (var b = 0; b < 3; b++) {
    var boltAngle = b * THIRD + 8 * DEG;
    el("circle", { "class": "sim-bolt", r: "0.035", cx: (0.56 * Math.cos(boltAngle)).toFixed(3), cy: (0.56 * Math.sin(boltAngle)).toFixed(3) }, wheel);
  }
  el("circle", { "class": "sim-hub", r: "0.22" }, wheel);
  el("circle", { "class": "sim-bore", r: "0.075" }, wheel);
  var axle = el("circle", { "class": "sim-axle", r: "0.06" }, world);
  var pivotDot = el("circle", { "class": "sim-pivot", r: "0.075" }, world);
  var overlay = el("g", {}, svg);
  var riserLabel = el("text", { "class": "sim-label" }, overlay);
  var riserDim = el("line", { "class": "sim-dim" }, overlay);

  /* -------------------------------------------------------- controls */
  var playButton = card.querySelector("[data-sim=play]");
  var restartButton = card.querySelector("[data-sim=restart]");
  var nextButton = card.querySelector("[data-sim=next]");
  var speedButtons = Array.prototype.slice.call(card.querySelectorAll("[data-sim-speed]"));
  var scrub = document.getElementById("sim-scrub");
  var riserInput = document.getElementById("sim-riser");
  var riserOut = document.getElementById("sim-riser-out");
  var trailToggle = document.getElementById("sim-trail");
  var phaseOut = document.getElementById("sim-phase");
  var pivotOut = document.getElementById("sim-pivot");
  var stepsOut = document.getElementById("sim-steps");
  var heightOut = document.getElementById("sim-height");
  var phaseCards = Array.prototype.slice.call(document.querySelectorAll("#phase-list [data-phase]"));
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var sim = null;
  var trailPoints = [];
  var footprintDots = [];
  var position = 0;
  var playing = false;
  var speed = 1;
  var lastFrame = null;
  var pauseUntil = 0;
  var frameRequest = 0;
  var viewActive = false;
  var startedOnce = false;

  function rebuild() {
    var riser = parseFloat(riserInput.value);
    riserOut.textContent = riser.toFixed(2) + " R";
    sim = simulate(riser);
    var stairs = sim.stairs;

    /* bounds of the whole run, for the viewBox */
    trailPoints = [];
    var minX = Infinity;
    var maxX = -Infinity;
    var maxY = 0;
    var samples = Math.max(60, Math.ceil(sim.total / DEG));
    for (var i = 0; i <= samples; i++) {
      var state = stateAt(sim, sim.total * i / samples);
      trailPoints.push(state.hub);
      maxX = Math.max(maxX, state.hub.x + 1.25);
      maxY = Math.max(maxY, state.hub.y + 1.15);
      if (i % 12 === 0) {
        minX = Math.min(minX, bodyPose(state.hub, stairs).x - REAR_RADIUS - 0.5);
      }
    }
    var minY = -0.5;
    svg.setAttribute("viewBox", [minX, -maxY, maxX - minX, maxY - minY].map(function (v) {
      return v.toFixed(3);
    }).join(" "));

    /* stairs outline */
    var d = "M" + (minX - 1) + " " + minY + " L" + (minX - 1) + " 0 L" + stairs.firstX + " 0";
    for (var j = 1; j <= stairs.count; j++) {
      var faceX = stairs.firstX + (j - 1) * stairs.tread;
      d += " L" + faceX + " " + (j * stairs.riser);
      d += " L" + (j < stairs.count ? faceX + stairs.tread : maxX + 1) + " " + (j * stairs.riser);
    }
    d += " L" + (maxX + 1) + " " + minY + " Z";
    stairsPath.setAttribute("d", d);

    /* riser dimension drawn inside the first step block, where the wheel never goes
       (overlay is not flipped, so world y becomes -y) */
    var dimX = stairs.firstX + 0.14;
    var labelSize = Math.min(0.24, stairs.riser * 0.42);
    riserDim.setAttribute("x1", dimX);
    riserDim.setAttribute("x2", dimX);
    riserDim.setAttribute("y1", String(-0.06));
    riserDim.setAttribute("y2", String(-stairs.riser + 0.06));
    riserLabel.setAttribute("x", String(dimX + 0.1));
    riserLabel.setAttribute("y", String(-stairs.riser / 2));
    riserLabel.setAttribute("text-anchor", "start");
    riserLabel.setAttribute("dominant-baseline", "middle");
    riserLabel.setAttribute("font-size", labelSize.toFixed(3));
    riserLabel.textContent = stairs.riser.toFixed(2) + " R";

    /* footprints: where each lobe tip touches down */
    footprints.textContent = "";
    footprintDots = sim.segments.map(function (segment) {
      return el("circle", {
        "class": "sim-footprint",
        r: "0.055",
        cx: segment.contact.x.toFixed(3),
        cy: segment.contact.y.toFixed(3)
      }, footprints);
    });

    position = Math.min(position, sim.total);
    render();
  }

  function render() {
    var state = stateAt(sim, position);
    var stairs = sim.stairs;
    var hub = state.hub;
    var rearCentre = bodyPose(hub, stairs);

    wheel.setAttribute("transform", "translate(" + hub.x.toFixed(4) + " " + hub.y.toFixed(4) + ") rotate(" + (state.phi / DEG).toFixed(3) + ")");
    axle.setAttribute("cx", hub.x.toFixed(4));
    axle.setAttribute("cy", hub.y.toFixed(4));
    [spine, spineEdge].forEach(function (line) {
      line.setAttribute("x1", hub.x.toFixed(4));
      line.setAttribute("y1", hub.y.toFixed(4));
      line.setAttribute("x2", rearCentre.x.toFixed(4));
      line.setAttribute("y2", rearCentre.y.toFixed(4));
    });
    [rear, rearHub].forEach(function (circle) {
      circle.setAttribute("cx", rearCentre.x.toFixed(4));
      circle.setAttribute("cy", rearCentre.y.toFixed(4));
    });
    pivotDot.setAttribute("cx", state.segment.pivot.x.toFixed(4));
    pivotDot.setAttribute("cy", state.segment.pivot.y.toFixed(4));

    var shown = Math.max(1, Math.round(trailPoints.length * position / sim.total));
    trail.setAttribute("points", trailToggle.checked ? trailPoints.slice(0, shown).map(function (p) {
      return p.x.toFixed(3) + "," + p.y.toFixed(3);
    }).join(" ") : "");

    var climbed = 0;
    sim.segments.forEach(function (segment, i) {
      var reached = position >= segment.start + segment.sweep - 1e-9;
      footprintDots[i].classList.toggle("is-reached", reached);
      if (i <= state.index && segment.from.kind !== "riser") {
        climbed = Math.max(climbed, segment.from.level);
      }
    });

    var phase = phaseOf(state);
    phaseOut.textContent = sim.status === "stalled" && position >= sim.total ? "Stalled" : PHASE_NAMES[phase];
    pivotOut.textContent = describeSurface(state.segment.from, stairs);
    stepsOut.textContent = Math.min(climbed, stairs.count) + " / " + stairs.count;
    heightOut.textContent = hub.y.toFixed(2) + " R";
    phaseCards.forEach(function (phaseCard) {
      phaseCard.classList.toggle("is-current", phaseCard.getAttribute("data-phase") === phase);
    });
    scrub.value = String(Math.round(1000 * position / sim.total));
  }

  function setPlaying(value) {
    playing = value;
    playButton.textContent = playing ? "Pause" : "Play";
    playButton.setAttribute("aria-pressed", String(playing));
    if (playing) {
      lastFrame = null;
      cancelAnimationFrame(frameRequest);
      frameRequest = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    if (!playing || !viewActive) {
      return;
    }
    if (lastFrame === null) {
      lastFrame = now;
    }
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (position >= sim.total) {
      if (!pauseUntil) {
        pauseUntil = now + END_PAUSE_MS;
      } else if (now >= pauseUntil) {
        pauseUntil = 0;
        position = 0;
      }
    } else {
      position = Math.min(sim.total, position + dt * ANGULAR_SPEED * speed);
    }
    render();
    frameRequest = requestAnimationFrame(tick);
  }

  playButton.addEventListener("click", function () {
    setPlaying(!playing);
  });
  restartButton.addEventListener("click", function () {
    position = 0;
    pauseUntil = 0;
    render();
  });
  nextButton.addEventListener("click", function () {
    var state = stateAt(sim, position);
    var end = state.segment.start + state.segment.sweep;
    if (position >= end - 1e-6 && state.index + 1 < sim.segments.length) {
      end = sim.segments[state.index + 1].start + sim.segments[state.index + 1].sweep;
    }
    setPlaying(false);
    position = Math.min(sim.total, end);
    render();
  });
  speedButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      speed = parseFloat(button.getAttribute("data-sim-speed"));
      speedButtons.forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
    });
  });
  scrub.addEventListener("input", function () {
    setPlaying(false);
    position = sim.total * parseInt(scrub.value, 10) / 1000;
    render();
  });
  riserInput.addEventListener("input", function () {
    position = 0;
    pauseUntil = 0;
    rebuild();
  });
  trailToggle.addEventListener("change", render);

  document.addEventListener("viewchange", function (event) {
    viewActive = event.detail.id === "mechanism";
    if (!viewActive) {
      setPlaying(false);
    } else if (!startedOnce && !reduceMotion) {
      startedOnce = true;
      setPlaying(true);
    } else if (playing) {
      setPlaying(true);
    }
  });

  rebuild();
})();
