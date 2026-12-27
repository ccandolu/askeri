const $ = (s) => document.querySelector(s),
  byId = (s) => document.getElementById(s),
  icons = () => lucide.createIcons(),
  ico = (n) => '<i data-lucide="' + n + '"></i>',
  btn = (n, t, a, c = "wide") =>
    '<button class="' +
    c +
    '" onclick="' +
    a +
    '">' +
    (n ? ico(n) : "") +
    t +
    "</button>",
  box = (t) => '<div class="box">' + t + "</div>",
  esc = (t) =>
    String(t)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;"),
  D = $("dialog"),
  S = byId("sheet"),
  get = (k, d) =>
    JSON.parse(
      localStorage.getItem(
        "gozcu:" + new URL(".", location.href).pathname + k,
      ) || "null",
    ) ?? d,
  put = (k, v) =>
    localStorage.setItem(
      "gozcu:" + new URL(".", location.href).pathname + k,
      JSON.stringify(v),
    ),
  fmt = (p) =>
    p
      .slice(0, 2)
      .map((n) => n.toFixed(5))
      .join(", "),
  time = (t) =>
    isNaN(+t)
      ? "—"
      : t.toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" }),
  day = () => new Date().toLocaleString("tr"),
  rad = Math.PI / 180;
let full = false,
  page = 0,
  mode = get("workmode", 0),
  watch = null,
  fix,
  marker,
  stream,
  timer,
  clean = () => {},
  track = get("track", []),
  pins = get("pins", []),
  saved = get("saved", []),
  notes = get("notes", []),
  measure = [],
  record = false,
  measuring = false,
  selected = [],
  power = get("power", false);
const modesList = ["FIELD", "SURVIVAL", "RESCUE", "TRAINING"],
  mi = ["scan", "tent", "life-buoy", "graduation-cap"];
document.body.className = get("skin", "tac");
function cleanup() {
  clean();
  clean = () => {};
  stream?.getTracks().forEach((t) => t.stop());
  clearInterval(timer);
}
function closeSheet() {
  cleanup();
  D.close();
}
D.oncancel = cleanup;
function sheet(t, b) {
  cleanup();
  byId("title").textContent = t;
  S.innerHTML = b;
  D.showModal();
  D.scrollTop = 0;
  icons();
}
function msg(t) {
  if (D.open) {
    S.querySelector(".notice")?.remove();
    S.insertAdjacentHTML("afterbegin", '<p class="notice">' + esc(t) + "</p>");
    D.scrollTop = 0;
  } else {
    let a = $("aside");
    a.textContent = t;
    a.style.display = "block";
    setTimeout(() => (a.style.display = "none"), 2800);
  }
}
function download(name, data, type = "text/plain") {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const map = L.map("map", {
    zoomControl: false,
    attributionControl: false,
    minZoom: 3,
    maxZoom: 18,
  }).setView([36.15, 32.83], 11),
  center = () => [map.getCenter().lat, map.getCenter().wrap().lng],
  marks = L.layerGroup().addTo(map);
L.control.attribution({ prefix: false }).addTo(map);
const dem = (x, y) =>
  x >= 1209 && x <= 1211 && y >= 802 && y <= 804
    ? "dem/" + x + "-" + y + ".png"
    : "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/" +
      x +
      "/" +
      y +
      ".png";
function relief(img, c) {
  let ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  let pixels = ctx.getImageData(0, 0, 256, 256),
    d = pixels.data,
    h = new Float32Array(65536);
  for (let i = 0; i < h.length; i++)
    h[i] = d[4 * i] * 256 + d[4 * i + 1] - 32768 + d[4 * i + 2] / 256;
  for (let i = 0; i < h.length; i++) {
    let z = h[i],
      x = h[i % 256 ? i - 1 : i] - z,
      y = h[i >= 256 ? i - 256 : i] - z,
      a = Math.max(-65, Math.min(60, (-x - y) * 1.1)),
      u = Math.min(z / 1500, 1),
      line =
        Math.floor(z / 100) != Math.floor((z + x) / 100) ||
        Math.floor(z / 100) != Math.floor((z + y) / 100);
    let color =
      z < 1
        ? [91, 153, 166]
        : [152 + 70 * u, 181 + 27 * u, 133 + 43 * u].map(
            (n) => n + a - (line ? 24 : 0),
          );
    d.set(color, i * 4);
  }
  ctx.putImageData(pixels, 0, 0);
}
const Relief = L.GridLayer.extend({
  createTile(q, done) {
    let c = document.createElement("canvas");
    c.width = c.height = 256;
    let img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      relief(img, c);
      done(null, c);
    };
    img.onerror = () => {
      c.getContext("2d").fillText("Arazi verisi yok", 60, 110);
      done(null, c);
    };
    img.src = dem(q.x, q.y);
    return c;
  },
});
const maps = [
  new Relief({
    minNativeZoom: 11,
    maxNativeZoom: 11,
    minZoom: 10,
    attribution: "Terrarium · Mapzen / AWS",
  }),
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:
      '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
  }),
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Esri · Maxar · Earthstar Geographics" },
  ),
];
let layer = 0;
maps[0].addTo(map);
map.setMinZoom(10);
function change(i) {
  map.removeLayer(maps[layer]);
  layer = i;
  map.setMinZoom(i ? 3 : 10);
  maps[i].addTo(map);
  closeSheet();
}
function layers() {
  sheet(
    "Harita katmanları",
    ["Kabartma · 100 m eş yükselti", "Sokak · OpenStreetMap", "Uydu · Esri"]
      .map((t, i) =>
        btn(i === layer ? "check" : "layers", t, "change(" + i + ")"),
      )
      .join("") +
      "<p>Anamur çevresindeki kabartma verisi dahildir. Diğer alanlar ve altlıklar internet kullanır. Kabartma, ayrıntılı yol haritası içermez.</p>" +
      btn(
        "download",
        "Merkez çevresini sakla · 9 arazi karesi",
        "cacheArea()",
      ) +
      btn("minus", "Uzaklaş", "map.zoomOut();closeSheet()") +
      btn("plus", "Yakınlaş", "map.zoomIn();closeSheet()"),
  );
}
async function cacheArea() {
  try {
    if (!navigator.serviceWorker?.controller)
      return msg("HTTPS üzerinden açıp sayfayı yenileyin.");
    let p = map.project(center(), 11).divideBy(256).floor(),
      c = await caches.open(
        "gozcu-regions:" + new URL(".", location.href).pathname,
      );
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) await c.add(dem(p.x + i, p.y + j));
    msg("Arazi kaydedildi.");
  } catch {
    msg("İndirme tamamlanamadı.");
  }
}
function update() {
  let p = center();
  byId("coord").textContent = fmt(p);
  byId("place").textContent =
    map.distance(p, [36.15, 32.83]) < 16000 ? "Anamur" : "Saha";
  byId("status").textContent = fix
    ? "GPS ±" +
      Math.round(fix.coords.accuracy) +
      " m · " +
      time(new Date(fix.timestamp)) +
      " · Harita merkezi aşağıda"
    : "Harita merkezi · " + (watch == null ? "GPS kapalı" : "Konum aranıyor");
}
map.on("move", update);
map.on("click", (e) => {
  if (measuring) {
    measure.push([e.latlng.lat, e.latlng.lng]);
    draw();
    panel();
  } else map.panTo(e.latlng);
});
function coordinates() {
  let p = center(),
    m;
  try {
    m = mgrs.forward([p[1], p[0]]);
  } catch {
    m = "—";
  }
  sheet(
    "Harita merkezi",
    box(
      "WGS84<br><b>" +
        fmt(p) +
        "</b><hr>MGRS<br><b>" +
        m +
        "</b><hr>" +
        extraCoord(p),
    ) +
      '<input id="target" placeholder="Enlem, boylam veya MGRS">' +
      btn("search", "Git", "go()") +
      btn("bookmark", "Nokta kaydet", "pin()") +
      btn("share", "Merkezi paylaş", "share(fmt(center()))"),
  );
}
function go() {
  try {
    let s = byId("target").value.trim(),
      p = s.includes(",")
        ? s.split(",").map(Number)
        : mgrs.toPoint(s).reverse();
    if (p.length !== 2 || !(Math.abs(p[0]) <= 85 && Math.abs(p[1]) <= 180))
      throw 0;
    map.setView(p, 12);
    closeSheet();
    tab(1);
  } catch {
    msg("Koordinatı kontrol edin.");
  }
}
function draw() {
  marks.clearLayers();
  pins.forEach(([p, n]) => {
    let el = document.createElement("b");
    el.textContent = n;
    L.circleMarker(p, {
      radius: 7,
      color: "#fff",
      fillColor: "#ca5928",
      fillOpacity: 1,
    })
      .bindTooltip(el)
      .addTo(marks);
  });
  for (let [a, c] of [
    [selected, "#8a49be"],
    [track, "#1053d6"],
    [measure, "#fc812e"],
  ])
    if (a.length)
      L.polyline(
        a.map((p) => p.slice(0, 2)),
        { color: c, weight: 4 },
      ).addTo(marks);
  measure.forEach((p) =>
    L.circleMarker(p, { radius: 4, color: "#fff" }).addTo(marks),
  );
}
const dist = (a) =>
    a.reduce((v, p, i) => (i ? v + map.distance(p, a[i - 1]) : 0), 0),
  km = (a) => (dist(a) / 1000).toFixed(2) + " km";
function area(a) {
  let s = 0;
  a.forEach(([y, x], i) => {
    let [b, l] = a[(i + 1) % a.length];
    s += (l - x) * rad * (Math.sin(y * rad) + Math.sin(b * rad));
  });
  return Math.round((Math.abs(s) * 6371000 ** 2) / 2);
}
function pin() {
  sheet(
    "Nokta kaydet",
    box(fmt(center())) +
      '<input id="label" maxlength="80" placeholder="Örn. Kamp alanı">' +
      btn(
        "bookmark",
        "Kaydet",
        "pins.push([center(),byId('label').value||day()]);put('pins',pins);draw();closeSheet()",
        "primary wide",
      ),
  );
}
const geo = navigator.geolocation;
async function stopGps() {
  let w = watch;
  watch = null;
  fix = null;
  if (marker) {
    marker.remove();
    marker = null;
  }
  panel();
  if (w != null && w !== -1) await geo.clearWatch(w);
  update();
}
async function gps() {
  if (watch !== null) {
    if (fix) map.panTo([fix.coords.latitude, fix.coords.longitude]);
    return;
  }
  watch = -1;
  update();
  let first = true;
  function fail() {
    stopGps();
    record = false;
    panel();
    msg("Konum alınamadı. HTTPS ve konum iznini kontrol edin.");
  }
  function got(pos) {
    if (!pos) return fail();
    fix = pos;
    telemetry(pos);
    let c = pos.coords,
      p = [c.latitude, c.longitude];
    if (first) {
      map.setView(p, 12);
      first = false;
    }
    if (!marker)
      marker = L.circleMarker(p, {
        color: "white",
        radius: 9,
        fillColor: "#1373fa",
        fillOpacity: 1,
      }).addTo(map);
    marker.setLatLng(p);
    put("last", [p, pos.timestamp, c.accuracy]);
    if (
      record &&
      c.accuracy <= 50 &&
      (!track.length || map.distance(track.at(-1), p) > 5)
    ) {
      track.push([...p, c.altitude, pos.timestamp]);
      put("track", track);
      draw();
    }
    update();
    panel();
  }
  try {
    let opt = { enableHighAccuracy: !power, timeout: 20000, maximumAge: 0 };
    watch = geo.watchPosition(got, fail, opt);
  } catch {
    fail();
  }
}
function toggle() {
  eventLog(record ? "Rota durduruldu" : "Rota başlatıldı");
  if (record) {
    record = false;
    if (track.length) {
      saved.unshift([day(), track]);
      put("saved", saved);
      selected = track;
      track = [];
      put("track", track);
      draw();
    } else msg("Yeterli doğrulukta konum bulunamadı.");
  } else {
    record = true;
    gps();
  }
  panel();
}
function panel() {
  let c = fix?.coords;
  byId("panel").innerHTML = measuring
    ? box(
        "Haritaya dokunarak noktalar ekle<br><b>" +
          km(measure) +
          " · " +
          area(measure) +
          ' m²</b><div class="actions">' +
          btn("undo", "Geri", "measure.pop();draw();panel()") +
          btn("x", "Bitir", "measuring=false;measure=[];draw();panel()") +
          "</div>",
      )
    : '<div class="stats box">' +
      [
        ["Rakım", c?.altitude == null ? "—" : Math.round(c.altitude) + " m"],
        ["Hız", c?.speed == null ? "—" : (c.speed * 3.6).toFixed(1) + " km/sa"],
        ["Mesafe", km(track.length ? track : selected)],
      ]
        .map(([k, v]) => "<div><small>" + k + "</small><b>" + v + "</b></div>")
        .join("") +
      '</div><div class="actions">' +
      btn(
        record ? "square" : "play",
        record ? "Kaydı bitir" : "Rota kaydet",
        "toggle()",
        "primary",
      ) +
      btn("map-pin", "Nokta ekle", "pin()", "") +
      "</div>" +
      (full
        ? '<div class="actions">' +
          btn("ruler", "Ölç", "measuring=true;panel()") +
          btn("route", "Rotalar", "routes()") +
          "</div>"
        : "");
  icons();
}
function routes() {
  sheet(
    "Rotalarım",
    '<label>GPX içe aktar<input type="file" accept=".gpx" onchange="importRoute(this.files[0])"></label>' +
      saved
        .map(([n, a], i) =>
          btn("route", esc(n) + " · " + km(a), "route(" + i + ")"),
        )
        .join("") +
      btn("eye-off", "Seçili rotayı gizle", "selected=[];draw();closeSheet()"),
  );
}
async function importRoute(f) {
  if (!f) return;
  let xml = new DOMParser().parseFromString(await f.text(), "application/xml"),
    a = [...xml.querySelectorAll("trkpt,rtept")]
      .map((e) => [
        parseFloat(e.getAttribute("lat")),
        parseFloat(e.getAttribute("lon")),
        parseFloat(e.querySelector("ele")?.textContent) || null,
      ])
      .filter((p) => Math.abs(p[0]) <= 85 && Math.abs(p[1]) <= 180);
  if (!a.length || a.length > 20000)
    return msg("1–20.000 geçerli nokta gerekli.");
  saved.unshift([f.name, a]);
  put("saved", saved);
  route(0);
}
function route(i) {
  let [n, a] = saved[i],
    h = a.map((p) => p[2]).filter(Number.isFinite),
    min = Math.min(...h),
    max = Math.max(...h),
    gain = h.reduce((v, z, j) => (j ? v + Math.max(0, z - h[j - 1]) : 0), 0);
  sheet(
    n,
    box(
      km(a) +
        " · " +
        a.length +
        " nokta" +
        (h.length > 1
          ? "<br>Toplam çıkış " +
            Math.round(gain) +
            ' m<svg style="width:100%;height:86px" viewBox="0 0 300 90" preserveAspectRatio="none"><polyline stroke="currentColor" fill="none" points="' +
            h
              .map(
                (z, j) =>
                  (j * 300) / (h.length - 1) +
                  "," +
                  (84 - (78 * (z - min)) / (max - min || 1)),
              )
              .join(" ") +
            '"/></svg>'
          : ""),
    ) +
      btn("map", "Haritada gör", "showRoute(" + i + ")") +
      btn("undo", "Ters yönde izle", "showRoute(" + i + ",true)") +
      btn("play", "Oynat", "showRoute(" + i + ",false,true)") +
      btn("download", "GPX aktar", "exportRoute(" + i + ")") +
      btn(
        "trash",
        "Sil",
        "if(confirm('Silinsin mi?')){saved.splice(" +
          i +
          ",1);put('saved',saved);selected=[];draw();routes()}",
      ),
  );
}
function exportRoute(i) {
  download(
    "Gozcu.gpx",
    '<gpx version="1.1" creator="Gozcu" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>' +
      saved[i][1]
        .map(
          ([y, x, h]) =>
            '<trkpt lat="' +
            y +
            '" lon="' +
            x +
            '">' +
            (h == null ? "" : "<ele>" + h + "</ele>") +
            "</trkpt>",
        )
        .join("") +
      "</trkseg></trk></gpx>",
    "application/gpx+xml",
  );
}
let play;
function showRoute(i, reverse, animate) {
  closeSheet();
  tab(1);
  selected = saved[i][1].slice();
  if (reverse) selected.reverse();
  map.fitBounds(
    selected.map((p) => p.slice(0, 2)),
    { padding: [28, 28], maxZoom: 16 },
  );
  draw();
  panel();
  L.circleMarker(selected[0], { color: "green" })
    .bindTooltip("Başlangıç", { permanent: true })
    .addTo(marks);
  if (animate) {
    let m = L.circleMarker(selected[0], { color: "orange" }).addTo(marks),
      j = 0;
    clearInterval(play);
    play = setInterval(() => {
      m.setLatLng(selected[Math.floor(j)]);
      j += Math.max(0.1, selected.length / 160);
      if (j >= selected.length) clearInterval(play);
    }, 50);
  }
}
async function share(t) {
  try {
    if (navigator.share) await navigator.share({ text: t });
    else {
      await navigator.clipboard.writeText(t);
      msg("Kopyalandı");
    }
  } catch {
    msg("Paylaşım tamamlanmadı.");
  }
}
function sos() {
  let l = get("last", null);
  sheet(
    "Acil durum",
    btn("heart-pulse", "Sağlık kartı", "healthCard()") +
      '<p>Bu ekran otomatik çağrı veya bildirim göndermez.</p><a href="tel:112"><button class="wide sos">112’yi ara</button></a>' +
      box(
        l
          ? "Son GPS kaydı<br><b>" +
              fmt(l[0]) +
              "</b><br>" +
              new Date(l[1]).toLocaleString("tr") +
              " · ±" +
              Math.round(l[2]) +
              " m"
          : "Konum kaydı yok",
      ) +
      btn("locate", "Konum al", "closeSheet();gps()") +
      (l
        ? btn(
            "share",
            "Son kaydı paylaş",
            "share(S.querySelector('.box').innerText)",
          )
        : "") +
      '<input id="contact" type="tel" placeholder="Acil durum kişisinin telefonu">' +
      btn(
        "save",
        "Numarayı sakla",
        "put('phone',byId('contact').value);sos()",
      ) +
      (get("phone", "")
        ? '<a href="tel:' +
          get("phone", "").replace(/[^0-9+]/g, "") +
          '">Kişiyi ara</a>'
        : "") +
      '<p><a href="https://www.turkiye.gov.tr/afet-ve-acil-durum-yonetimi-acil-toplanma-alani-sorgulama">e-Devlet · Toplanma alanı sorgula</a></p>',
  );
  byId("contact").value = get("phone", "");
}
function sensors() {
  let rows = [],
    heading = 0,
    pressure = "—",
    mag = "—",
    acc = "—",
    pitch = "—",
    roll = "—",
    stop = [];
  sheet(
    "Pusula ve sensörler",
    '<div class="big" id="heading">—</div><div id="dial" style="width:200px;height:200px;border-radius:50%;margin:auto;background:repeating-conic-gradient(currentColor 0deg 1deg,transparent 1deg 6deg);padding:13px"><div style="background:var(--bg);height:100%;border-radius:50%;text-align:center;font-weight:bold;color:#d55641">K<div style="font-size:85px;line-height:120px">↑</div>G</div></div>' +
      box('<div id="values">Cihaz verisi bekleniyor</div>') +
      "<p>Telefonu düz tutun. Yalnızca mutlak yön desteği varsa açı gösterilir. Çizgiler cihaz desteği veya izin olmadığını gösterebilir.</p>" +
      btn("download", "Ölçümleri CSV indir", "sensorCSV()"),
  );
  function orientation(e) {
    heading =
      e.webkitCompassHeading ??
      (e.absolute && e.alpha != null ? 360 - e.alpha : null);
    pitch = e.beta?.toFixed(1) ?? "—";
    roll = e.gamma?.toFixed(1) ?? "—";
    if (heading != null) {
      byId("dial").style.transform = "rotate(" + -heading + "deg)";
      byId("heading").textContent =
        (Math.round(heading) % 360) +
        "° · " +
        (Math.round((heading * 6400) / 360) % 6400) +
        " mil";
    }
  }
  function motion(e) {
    let a = e.acceleration;
    if (a?.x != null) acc = Math.hypot(a.x, a.y, a.z).toFixed(2);
  }
  for (let [name, C, fn] of [
    ["deviceorientation", window.DeviceOrientationEvent, orientation],
    ["deviceorientationabsolute", window.DeviceOrientationEvent, orientation],
    ["devicemotion", window.DeviceMotionEvent, motion],
  ]) {
    let add = () => {
      if (byId("dial") && D.open) window.addEventListener(name, fn);
    };
    if (C?.requestPermission)
      C.requestPermission()
        .then((v) => v === "granted" && add())
        .catch(() => {});
    else add();
    stop.push(() => window.removeEventListener(name, fn));
  }
  for (let C of [window.Magnetometer, window.PressureSensor])
    if (C)
      try {
        let s = new C({ frequency: 4 });
        s.onreading = () => {
          if (s.pressure != null) pressure = s.pressure;
          else mag = Math.hypot(s.x, s.y, s.z).toFixed(1);
        };
        s.start();
        stop.push(() => s.stop());
      } catch {}
  timer = setInterval(() => {
    byId("values").innerHTML =
      "Eğim " +
      pitch +
      "° / " +
      roll +
      "°<br>İvme " +
      acc +
      " m/s²<br>Manyetik alan " +
      mag +
      " µT<br>Basınç " +
      pressure +
      " hPa";
    rows.push([Date.now(), heading, pitch, roll, acc, mag, pressure]);
    if (rows.length > 3600) rows.shift();
  }, 500);
  window.sensorCSV = () =>
    download(
      "sensor.csv",
      "ms,heading,pitch,roll,acc,mag,pressure\n" + rows.join("\n"),
    );
  clean = () => stop.forEach((f) => f());
}
async function camera() {
  sheet(
    "Saha kamerası",
    '<video autoplay muted playsinline></video><label class="row"><input type="checkbox" id="light">Parlaklığı artır</label>' +
      btn("camera", "Damgalı fotoğraf çek", "capture()", "primary wide") +
      btn("flashlight", "Fener", "torch()") +
      "<canvas hidden></canvas><p>GPS damgası için önce konum alın. Fotoğrafı cihazınıza indirin.</p>",
  );
  let v = $("video");
  cameraHUD(v);
  try {
    let s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    if (!D.open || !v.isConnected)
      return s.getTracks().forEach((t) => t.stop());
    stream = s;
    v.srcObject = s;
    byId("light").onchange = (e) =>
      (v.style.filter = e.target.checked ? "brightness(1.55)" : "none");
  } catch {
    msg("Kamera açılamadı. HTTPS ve izinleri kontrol edin.");
  }
}
async function torch() {
  try {
    let t = stream.getVideoTracks()[0];
    if (!t.getCapabilities().torch) throw 0;
    await t.applyConstraints({ advanced: [{ torch: !t.getSettings().torch }] });
  } catch {
    msg("Fener kontrolü desteklenmiyor.");
  }
}
function capture() {
  let v = $("video"),
    c = S.querySelector("canvas");
  if (!v.videoWidth) return;
  let w = (c.width = v.videoWidth),
    h = (c.height = v.videoHeight),
    x = c.getContext("2d");
  x.filter = v.style.filter || "none";
  x.drawImage(v, 0, 0);
  x.filter = "none";
  x.fillStyle = "#000a";
  x.fillRect(0, h - w * 0.11, w, w * 0.11);
  x.fillStyle = "white";
  x.font = w * 0.032 + "px monospace";
  x.fillText("GÖZCÜ · " + day(), 15, h - w * 0.065);
  x.fillText(
    fix && Date.now() - fix.timestamp < 30000
      ? fmt([fix.coords.latitude, fix.coords.longitude]) +
          " ±" +
          Math.round(fix.coords.accuracy) +
          " m"
      : "Güncel GPS yok",
    15,
    h - w * 0.02,
  );
  c.hidden = false;
  c.toBlob((b) => download("saha.jpg", b, "image/jpeg"), "image/jpeg");
}
function sky() {
  let p = center(),
    d = new Date(),
    s = SunCalc.getTimes(d, ...p),
    m = SunCalc.getMoonTimes(d, ...p),
    a = SunCalc.getMoonIllumination(d);
  sheet(
    "Gökyüzü",
    box(
      fmt(p) +
        " · Cihaz saati<br>Gün doğumu " +
        time(s.sunrise) +
        " · Batış " +
        time(s.sunset) +
        "<br>Ay doğuşu " +
        time(m.rise) +
        " · Batış " +
        time(m.set) +
        "<br>Ay aydınlığı %" +
        Math.round(a.fraction * 100) +
        " · " +
        (a.phase < 0.5 ? "Büyüyen" : "Küçülen") +
        "<br>Güneş yüksekliği " +
        Math.round(SunCalc.getPosition(d, ...p).altitude / rad) +
        "°",
    ),
  );
}
async function weather() {
  let p = center(),
    q = "?latitude=" + p[0] + "&longitude=" + p[1];
  sheet(
    "Hava durumu",
    box(fmt(p) + " · Harita merkezi") +
      '<div id="met">Open-Meteo verileri alınıyor…</div>',
  );
  let el = byId("met");
  try {
    let r = await (
        await fetch(
          "https://api.open-meteo.com/v1/forecast" +
            q +
            "&current=temperature_2m,wind_speed_10m,precipitation,relative_humidity_2m,surface_pressure,uv_index,apparent_temperature,visibility",
        )
      ).json(),
      c = r.current;
    savePressure(p, c);
    el.innerHTML =
      box(
        "<h1>" +
          c.temperature_2m +
          " °C</h1>Hissedilen " +
          c.apparent_temperature +
          " °C · Görüş " +
          (c.visibility / 1000).toFixed(1) +
          " km<br>Rüzgâr " +
          c.wind_speed_10m +
          " km/sa<br>Yağış " +
          c.precipitation +
          " mm · Nem %" +
          c.relative_humidity_2m +
          "<br>UV " +
          c.uv_index +
          " · " +
          c.surface_pressure +
          " hPa",
      ) +
      "<small>Open-Meteo · " +
      c.time +
      " UTC</small>";
  } catch {
    el.textContent = "Hava verisi alınamadı.";
  }
  try {
    let r = await (
      await fetch(
        "https://air-quality-api.open-meteo.com/v1/air-quality" +
          q +
          "&current=european_aqi",
      )
    ).json();
    el.innerHTML += box(
      "Avrupa hava kalite indeksi " +
        r.current.european_aqi +
        " · CAMS / Open-Meteo",
    );
  } catch {}
}
const tools = [
  ["compass", "Pusula", sensors],
  ["camera", "Kamera", camera],
  ["cloud-sun", "Hava", weather],
  ["route", "Rotalar", routes],
  ["moon-star", "Gökyüzü", sky],
  [
    "ruler",
    "Ölçüm",
    () => {
      tab(1);
      measuring = true;
      panel();
    },
  ],
  ["notebook-pen", "Günlük", journal],
  ["map-pinned", "Koordinat", coordinates],
  ["list-checks", "Çanta", checklist],
  ["users", "Ekip", team],
  ["activity", "Sensörler", sensors],
  ["life-buoy", "Acil durum", sos],
  ["layers", "Katmanlar", layers],
  ["flashlight", "Fener", camera],
  ["timer", "Kronometre", clock],
  ["mountain", "3D Arazi", terrain3D],
  ["cpu", "Sistem", diagnose],
  ["satellite", "ISS", orbit],
  ["heart-pulse", "Sağlık kartı", healthCard],
  ["graduation-cap", "Eğitim", training],
  ["radio", "Mors", morse],
  ["files", "Rapor", report],
  ["waves", "Depremler", quakes],
  ["audio-lines", "Medya", mediaLog],
  ["id-card", "Kimlik", identity],
  ["chart-line", "Blackbox", blackbox],
  ["clock", "Dünya saati", world],
];
function clock() {
  let start = Date.now();
  sheet(
    "Kronometre",
    '<div class="big" id="counter">0</div>' +
      btn(
        "flag",
        "Tur ekle",
        "S.insertAdjacentHTML('beforeend',box(byId('counter').textContent))",
      ),
  );
  timer = setInterval(
    () =>
      (byId("counter").textContent =
        ((Date.now() - start) / 1000).toFixed(1) + " sn"),
    100,
  );
}
function checklist() {
  let a = get(
    "kit2" + mode,
    [
      "Su",
      "Yiyecek",
      "Yedek pil",
      "Çevrimdışı harita",
      "Fener",
      "İlk yardım çantası",
      [
        "Dürbün",
        "Çadır",
        "Çadır",
        "Yağmurluk",
        "Düdük",
        "Can yeleği",
        "Yama seti",
        "Yedek ışık",
      ][mode],
    ].map((t) => [t, false]),
  );
  window.tick = (i, b) => {
    a[i][1] = b;
    put("kit2" + mode, a);
  };
  window.addItem = () => {
    if (byId("item").value.trim()) a.push([byId("item").value, false]);
    put("kit2" + mode, a);
    checklist();
  };
  sheet(
    modesList[mode] + " çantası",
    box(
      a
        .map(
          ([t, b], i) =>
            '<label class="row"><input type="checkbox" ' +
            (b ? "checked" : "") +
            ' onchange="tick(' +
            i +
            ',this.checked)">' +
            esc(t) +
            "</label>",
        )
        .join(""),
    ) +
      '<input id="item" placeholder="Ekipman">' +
      btn("plus", "Ekle", "addItem()"),
  );
}
function team() {
  sheet(
    "Ekip planı",
    box("Buluşma noktası · " + fmt(center())) +
      '<textarea rows="5" id="plan" placeholder="Saat, katılımcılar ve görev paylaşımı"></textarea>' +
      btn(
        "save",
        "Planı kaydet",
        "put('plan',byId('plan').value);closeSheet()",
      ) +
      btn(
        "share",
        "Planı paylaş",
        "share(byId('plan').value+' · '+fmt(center()))",
      ) +
      "<p>Yerel plan. Canlı takip yapılmaz. Paylaşıma harita merkezi eklenir.</p>",
  );
  byId("plan").value = get("plan", "");
}
function journal() {
  sheet(
    "Saha günlüğü",
    box("Harita merkezi · " + fmt(center())) +
      '<textarea id="note" placeholder="Saha notu" rows="4"></textarea>' +
      btn(
        "save",
        "Kaydet",
        "if(byId('note').value.trim()){notes.unshift([center(),day()+' · '+byId('note').value]);put('notes',notes);journal()}",
      ) +
      notes
        .map(([p, t], i) =>
          box(
            esc(t) +
              "<br>" +
              fmt(p) +
              btn("map", "Göster", "jump(notes," + i + ")") +
              btn(
                "trash",
                "Sil",
                "notes.splice(" + i + ",1);put('notes',notes);journal()",
              ),
          ),
        )
        .join(""),
  );
}
function jump(a, i) {
  closeSheet();
  tab(1);
  map.setView(a[i][0], 14);
}
function modes() {
  sheet(
    "Saha modu",
    modesList
      .map((m, i) =>
        btn(
          mi[i],
          m,
          "setMode(" + i + ")",
          i === mode ? "active wide" : "wide",
        ),
      )
      .join(""),
  );
}
function setMode(i) {
  mode = i;
  put("workmode", i);
  eventLog(modesList[i]);
  closeSheet();
  tab(0);
}
function settings() {
  sheet(
    "Ayarlar",
    '<h3>Görünüm</h3><div class="actions">' +
      ["Arctic", "Tactical", "Night", "Desert", "Black"]
        .map((n, i) => btn("", n, "theme(" + i + ")"))
        .join("") +
      "</div>" +
      btn(
        "battery",
        "Düşük güç · " + (power ? "Açık" : "Kapalı"),
        "power=!power;put('power',power);settings()",
      ) +
      "<p>Bir sonraki GPS oturumunda geçerli olur. Rota kaydı için uygulamayı ön planda tutun.</p>" +
      btn(
        "locate-off",
        "GPS’i durdur",
        "if(record)toggle();stopGps();closeSheet()",
      ) +
      btn("lock", "Ekran kilidi", "lockSettings()") +
      btn("layout-grid", "Kısayolları düzenle", "custom()") +
      btn(
        "download",
        "Yerel verileri dışa aktar",
        "download('gozcu.json',JSON.stringify({pins,saved,notes,track}))",
      ) +
      "<p>Gözcü 2.0 · Kayıtlar bu cihazda tutulur. Harita ve hava servisleri görüntülenen bölgeyi alabilir. Veriler şifresizdir.</p>",
  );
}
function theme(i) {
  document.body.className = ["", "tac", "red", "sand", "black"][i];
  put("skin", document.body.className);
}
const favorites = () =>
  get(
    "workfav" + mode,
    [
      [0, 1, 2, 15, 17, 16],
      [8, 4, 2, 13, 3, 20],
      [11, 18, 7, 22, 9, 6],
      [19, 20, 0, 7, 14, 5],
      [11, 7, 9, 13, 0, 8],
      [0, 2, 4, 7, 3, 9],
      [3, 2, 14, 8, 5, 9],
      [13, 4, 0, 3, 7, 11],
    ][mode],
  );
function custom() {
  sheet(
    "Kısayollar",
    box(
      tools
        .map(
          ([n, t], i) =>
            '<label class="row"><input type="checkbox" value="' +
            i +
            '" ' +
            (favorites().includes(i) ? "checked" : "") +
            ">" +
            t +
            "</label>",
        )
        .join(""),
    ) +
      btn(
        "save",
        "Kaydet",
        "put('workfav'+mode,[...S.querySelectorAll('input:checked')].map(e=>+e.value));closeSheet();tab(0)",
      ),
  );
}
function grid(a) {
  return (
    '<div class="grid">' +
    a
      .map((i) => btn(tools[i][0], tools[i][1], "tools[" + i + "][2]()", ""))
      .join("") +
    "</div>"
  );
}
const guide = [
  [
    "İlk yardım · Bildirim",
    "Türkiye’de acil yardım için 112’yi arayın veya birinden aramasını isteyin. Uygulamadaki SOS paneli kendiliğinden bildirim yapmaz. Kaynak — Sağlık Bakanlığı, İlk Yardımın Temel Uygulamaları.",
  ],
  [
    "Yola çıkmadan",
    "Bölgeyi indir. Uçak modundayken haritayı açarak kapsamı kontrol et. Ekip planında dönüş saatini ve buluşma noktasını paylaş.",
  ],
  [
    "Koordinatlar",
    "Haritanın altındaki koordinat merkezdeki artıya aittir. GPS düğmesine dokunarak cihaz konumuna git. Konumu paylaşmadan önce ölçüm saatini kontrol et.",
  ],
  [
    "Rota kaydı",
    "Uygulamayı ön planda tut. 50 metreden daha belirsiz GPS ölçümleri kaydedilmez. Kayıt bitince Arşiv üzerinden GPX dosyası oluşturabilirsin.",
  ],
  [
    "Haritayı okumak",
    "Kabartma katmanında çizgiler yaklaşık 100 metre yükseklik farkını temsil eder. Sıklaşan çizgiler daha dik eğim gösterir.",
  ],
  [
    "Kamp hazırlığı",
    "SURVIVAL modunu aç. Çanta listene uyku sistemi, zemin örtüsü ve atık torbası ekle. Alanın kullanım kurallarını kontrol et.",
  ],
  [
    "Dönüş izi",
    "Rotalarım içinde bir kaydı seçip ters yönde görüntüle. Çizgi önceki ölçümleri birleştirir. Geçilebilirlik veya güvenlik değerlendirmesi yapmaz.",
  ],
  [
    "Pil yönetimi",
    "Ayarlar üzerinden düşük güç modunu etkinleştir. Sonraki GPS oturumunda konum hassasiyeti düşebilir. Kullanımın bitince GPS’i durdur.",
  ],
  [
    "Afet hazırlığı",
    "Acil durum paneline yakınının telefonunu kaydet. Toplanma alanını e-Devlet üzerinden önceden kontrol edip haritaya kaydet.",
  ],
  [
    "Fotoğraf gizliliği",
    "Damgalı görüntüyü paylaşmadan önce konum bilgisinin kimlere ulaşacağını kontrol et. Fotoğraf damgası görüntünün parçasıdır.",
  ],
];
function filterGuide(q) {
  byId("articles").innerHTML =
    guide
      .filter((a) =>
        a.join(" ").toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr")),
      )
      .map(
        ([n, t]) =>
          "<details><summary>" + n + "</summary><p>" + t + "</p></details>",
      )
      .join("") || "Sonuç bulunamadı.";
}
function tab(i) {
  page = i;
  full = i === 1;
  byId("home").hidden = i !== 0;
  byId("mode").innerHTML =
    ico(mi[mode]) + modesList[mode] + ico("chevron-down");
  byId("frame").hidden = byId("panel").hidden = i > 1;
  byId("frame").style.height = full ? "max(270px,calc(100dvh - 390px))" : "";
  map.invalidateSize();
  panel();
  $("nav").innerHTML = [
    ["layout-grid", "Merkez"],
    ["map", "Harita"],
    ["compass", "Araçlar"],
    ["book-open", "Rehber"],
    ["bookmark", "Arşiv"],
  ]
    .map(([n, t], j) => btn(n, t, "tab(" + j + ")", i === j ? "active" : ""))
    .join("");
  byId("other").innerHTML = [
    '<div class="line"><h2>Hızlı erişim</h2>' +
      btn("sliders-horizontal", "Düzenle", "custom()", "pill") +
      "</div>" +
      grid(favorites()),
    "",
    "<h2>Saha araçları</h2>" + grid(tools.map((_, i) => i)),
    grid([19, 20, 8]) +
      '<h2>Saha rehberi</h2><input placeholder="Çevrimdışı ara" oninput="filterGuide(this.value)"><div id="articles"></div>',
    "<h2>Arşiv</h2>" +
      grid([21, 23, 25]) +
      btn("route", "Rotalarım · " + saved.length, "routes()") +
      btn("notebook-pen", "Günlük · " + notes.length, "journal()") +
      "<h2>Noktalar</h2>" +
      pins
        .map(([p, n], j) =>
          box(
            esc(n) +
              "<br><small>" +
              fmt(p) +
              '</small><div class="actions">' +
              btn("map", "Göster", "jump(pins," + j + ")") +
              btn(
                "trash",
                "Sil",
                "pins.splice(" + j + ",1);put('pins',pins);draw();tab(4)",
              ) +
              "</div>",
          ),
        )
        .join("") +
      btn("plus", "Merkezi kaydet", "pin()"),
  ][i];
  if (i === 3) filterGuide("");
  update();
  icons();
  window.scrollTo(0, 0);
}
initField();
tab(0);
draw();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
async function terrain3D() {
  const p = map.project(center(), 11),
    ix = Math.floor(p.x / 256),
    iy = Math.floor(p.y / 256);
  sheet(
    "3D arazi",
    '<p>Harita merkezinin bulunduğu arazi karesi · Dikey ölçek abartılıdır.</p><canvas id="terrain" width="720" height="600"></canvas><label>Bakış açısı<input type="range" id="angle" min="0" max="360" value="28"></label><label>Yükseklik<input type="range" id="height" min="1" max="8" value="4"></label>',
  );
  const cv = byId("terrain"),
    angle = byId("angle"),
    height = byId("height"),
    c = cv.getContext("2d"),
    img = new Image();
  img.crossOrigin = "anonymous";
  img.src = dem(ix, iy);
  try {
    await img.decode();
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, 256, 256).data,
      z = (x, y) => {
        const k = 4 * (Math.min(255, y) * 256 + Math.min(255, x));
        return Math.max(0, d[k] * 256 + d[k + 1] - 32768);
      };
    function render() {
      const a = angle.value * rad,
        cos = Math.cos(a),
        sin = Math.sin(a),
        points = [];
      c.clearRect(0, 0, 720, 600);
      function proj(x, y) {
        let u = x - 128,
          v = y - 128,
          h = z(x, y),
          depth = u * sin + v * cos;
        return [
          360 + 1.91 * (u * cos - v * sin),
          348 + 1.12 * depth - h * height.value * 0.011,
          depth,
          h,
        ];
      }
      for (let x = 0; x < 256; x += 3)
        for (let y = 0; y < 256; y += 3)
          points.push([
            proj(x, y),
            proj(x + 3, y),
            proj(x + 3, y + 3),
            proj(x, y + 3),
          ]);
      points.sort((a, b) => a[0][2] - b[0][2]);
      for (let q of points) {
        let h = q[0][3],
          l = 47 + h / 95 + (q[1][3] + q[3][3] - 2 * h) * 0.13;
        c.fillStyle = c.strokeStyle = h
          ? "hsl(" +
            (135 - h * 0.037) +
            " 26% " +
            Math.min(91, Math.max(20, l)) +
            "%)"
          : "#659faf";
        c.beginPath();
        q.forEach(([x, y]) => c.lineTo(x, y));
        c.closePath();
        c.fill();
        c.stroke();
      }
    }
    angle.oninput = height.oninput = render;
    render();
  } catch {
    msg("Bu bölge için yükseklik verisi alınamadı.");
  }
}
