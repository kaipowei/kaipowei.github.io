// Friction-limit figure for the friction-aware planner page.
// Point-mass, steady cornering: max sideways accel = mu * g,
// so max speed in a curve of radius R is sqrt(mu * g * R).
// If the car is faster, it can only turn with radius v^2 / (mu * g) and runs wide.
(function(){
  var road = document.getElementById('fd-road');
  var circ = document.getElementById('fd-circle');
  if (!road || !circ) return;
  var G = 9.81, LANE_HALF = 3.5;           // m
  var vIn = document.getElementById('fd-v');
  var muIn = document.getElementById('fd-mu');
  var rIn = document.getElementById('fd-r');
  var out = {
    v: document.getElementById('fd-v-out'),
    mu: document.getElementById('fd-mu-out'),
    r: document.getElementById('fd-r-out'),
    vmax: document.getElementById('fd-vmax'),
    status: document.getElementById('fd-status')
  };
  var presets = document.querySelectorAll('.presets button');
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function css(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  var RED = '#E5604A';

  var s = 0;          // distance travelled along the path, m
  var aNow = 0;       // sideways accel right now, for the circle plot
  var last = null;

  function params(){
    var v = +vIn.value / 3.6, mu = +muIn.value, R = +rIn.value;
    var vmax = Math.sqrt(mu * G * R);
    var Reff = Math.max(R, v * v / (mu * G));   // radius the car can actually turn
    return { v: v, mu: mu, R: R, vmax: vmax, Reff: Reff, slide: v > vmax + 1e-9 };
  }

  function updateText(p){
    out.v.textContent = vIn.value + ' km/h';
    out.mu.textContent = (+muIn.value).toFixed(2);
    out.r.textContent = rIn.value + ' m';
    out.vmax.textContent = Math.round(p.vmax * 3.6) + ' km/h';
    var offRoad = p.Reff - p.R > LANE_HALF;
    out.status.className = p.slide ? 'slide' : 'ok';
    out.status.textContent = !p.slide ? 'Within the friction limit.'
      : (offRoad ? 'Over the limit: the car leaves the lane.' : 'Over the limit: the car runs wide.');
    presets.forEach(function(b){ b.classList.toggle('on', Math.abs(+b.dataset.mu - p.mu) < 1e-6); });
  }

  // Path: straight up, 180 deg turn to the right, straight down.
  // Returns {x, y, heading, inTurn} in metres, origin at turn start, y up.
  function pathPoint(d, rad, straight){
    if (d < straight) return { x: 0, y: d - straight, h: Math.PI / 2, inTurn: false };
    d -= straight;
    var arc = Math.PI * rad;
    if (d < arc){
      var th = Math.PI - d / rad;                 // from pi down to 0
      return { x: rad + rad * Math.cos(th), y: rad * Math.sin(th), h: th - Math.PI / 2, inTurn: true };
    }
    d -= arc;
    return { x: 2 * rad, y: -d, h: -Math.PI / 2, inTurn: false };
  }

  function drawRoad(p){
    var c = road.getContext('2d'), W = 480, H = 300;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, W, H);
    var rp = H * 0.40;                 // drawn radius of the lane centre, px
    var k = rp / p.R;                  // px per metre
    var ox = W / 2 - rp, oy = H * 0.58; // turn start, px
    var lanePx = Math.max(10, 2 * LANE_HALF * k);
    function X(x){ return ox + x * k; }
    function Y(y){ return oy - y * k; }

    // road
    c.strokeStyle = css('--line'); c.lineWidth = lanePx; c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(X(0), H + 10); c.lineTo(X(0), Y(0));
    c.arc(X(p.R), Y(0), rp, Math.PI, 0, false);
    c.lineTo(X(2 * p.R), H + 10);
    c.stroke();
    // centre line
    c.strokeStyle = css('--text-soft'); c.lineWidth = 1; c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(X(0), H + 10); c.lineTo(X(0), Y(0));
    c.arc(X(p.R), Y(0), rp, Math.PI, 0, false);
    c.lineTo(X(2 * p.R), H + 10);
    c.stroke(); c.setLineDash([]);

    // car trail
    var straight = (H - oy) / k + 2;
    var col = p.slide ? RED : css('--link');
    c.strokeStyle = col; c.globalAlpha = .55; c.lineWidth = 2;
    c.beginPath();
    for (var d = 0; d <= s; d += Math.max(0.2, p.Reff / 60)){
      var q = pathPoint(d, p.Reff, straight);
      if (d === 0) c.moveTo(X(q.x), Y(q.y)); else c.lineTo(X(q.x), Y(q.y));
    }
    c.stroke(); c.globalAlpha = 1;

    // car
    var q = pathPoint(s, p.Reff, straight);
    aNow = q.inTurn ? Math.min(p.v * p.v / p.R, p.mu * G) : 0;
    c.save();
    c.translate(X(q.x), Y(q.y)); c.rotate(-q.h);
    c.fillStyle = col;
    c.fillRect(-9, -5, 18, 10);
    c.fillStyle = css('--bg'); c.fillRect(3, -4, 4, 8);
    c.restore();

    var total = straight * 2 + Math.PI * p.Reff;
    var px = X(q.x), py = Y(q.y);
    return s > total || px < -20 || px > W + 20 || py < -20 || py > H + 20;
  }

  function drawCircle(p){
    var c = circ.getContext('2d'), W = 300, H = 300;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2, full = W * 0.42;     // full = 1.0 g
    var r = full * p.mu;
    // axes
    c.strokeStyle = css('--line'); c.lineWidth = 1;
    c.beginPath(); c.moveTo(cx - full, cy); c.lineTo(cx + full, cy); c.moveTo(cx, cy - full); c.lineTo(cx, cy + full); c.stroke();
    c.beginPath(); c.arc(cx, cy, full, 0, 2 * Math.PI); c.setLineDash([3, 4]); c.stroke(); c.setLineDash([]);
    // grip limit
    c.strokeStyle = css('--link'); c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, r, 0, 2 * Math.PI); c.stroke();
    c.fillStyle = css('--text-soft'); c.font = '12px Inter, sans-serif';
    c.fillText('1 g', cx + full * 0.72 + 4, cy - full * 0.72 - 4);
    c.fillText('\u03bcg', cx + 4, cy - r - 4 < 12 ? 12 : cy - r - 4);
    c.fillText('lateral', cx + full - 40, cy + 16);

    // needed accel in the turn (hollow) and actual accel now (filled)
    var need = p.v * p.v / p.R / G;           // in g
    var needPx = Math.min(need * full, W / 2 - 8);
    c.strokeStyle = p.slide ? RED : css('--text-soft'); c.lineWidth = 1.5;
    c.beginPath(); c.arc(cx + needPx, cy, 7, 0, 2 * Math.PI); c.stroke();
    c.fillStyle = p.slide ? RED : css('--link');
    c.beginPath(); c.arc(cx + aNow / G * full, cy, 5, 0, 2 * Math.PI); c.fill();
    c.fillStyle = css('--text-soft');
    c.fillText('required: ' + need.toFixed(2) + ' g', 10, H - 12);
  }

  function frame(t){
    var p = params();
    if (last !== null && !reduce) s += Math.min(0.05, (t - last) / 1000) * p.v * 2.5;  // 2.5x real time
    last = t;
    if (reduce) s = straightLen(p) + Math.PI * p.Reff * 0.5;   // still picture mid-turn
    if (drawRoad(p)) s = 0;
    drawCircle(p);
    requestAnimationFrame(frame);
  }
  function straightLen(p){ return (300 - 300 * 0.58) / (300 * 0.40 / p.R) + 2; }

  function onInput(){ s = 0; updateText(params()); }
  [vIn, muIn, rIn].forEach(function(el){ el.addEventListener('input', onInput); });
  presets.forEach(function(b){ b.addEventListener('click', function(){ muIn.value = b.dataset.mu; onInput(); }); });

  // Sharp drawing on high-DPI screens.
  road.width = 480 * DPR; road.height = 300 * DPR;
  circ.width = 300 * DPR; circ.height = 300 * DPR;

  updateText(params());
  requestAnimationFrame(frame);
})();
