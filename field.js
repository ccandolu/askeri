let battery,
  headingLive = null,
  headingTime = 0;
function initField() {
  document.body.insertAdjacentHTML("beforeend", '<div id="veil"></div>');
  navigator
    .getBattery?.()
    .then((b) => (battery = b))
    .catch(() => {});
  function tick() {
    byId("tele").innerHTML =
      "<span>" +
      (navigator.onLine ? "● AĞ" : "○ ÇEVRİMDIŞI") +
      "</span><span>" +
      new Date().toISOString().slice(11, 19) +
      " UTC</span><span>" +
      (record
        ? "● KAYIT"
        : battery
          ? "PİL %" + Math.round(battery.level * 100)
          : "GPS " + (watch === null ? "KAPALI" : fix ? "AKTİF" : "…")) +
      "</span>";
    let t = get("alarm", ""),
      stamp = new Date().toDateString() + t;
    if (t && time(new Date()) === t && get("alerted", "") !== stamp) {
      put("alerted", stamp);
      alert("Gözcü · Kişisel hatırlatma saati " + t);
    }
  }
  tick();
  setInterval(tick, 1000);
  let y;
  const h = $("header");
  h.ontouchstart = (e) => (y = e.touches[0].clientY);
  h.ontouchend = (e) => {
    if (e.changedTouches[0].clientY - y > 48) control();
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("button") && get("buzz", false))
      navigator.vibrate?.(16);
  });
  eventLog("Oturum açıldı");
  window.addEventListener("online", () => eventLog("Ağ bağlı"));
  window.addEventListener("offline", () => eventLog("Ağ yok"));
}
function eventLog(t) {
  put("events", [[day(), t], ...get("events", [])].slice(0, 60));
  if (get("voice", false) && window.speechSynthesis) {
    let u = new SpeechSynthesisUtterance(t);
    u.lang = "tr-TR";
    speechSynthesis.speak(u);
  }
}
function extraCoord([y, x]) {
  let dms = (v, s) => {
    let a = Math.round(Math.abs(v) * 3600);
    return (
      Math.floor(a / 3600) +
      "° " +
      Math.floor((a % 3600) / 60) +
      "′ " +
      (a % 60) +
      "″ " +
      s[+(v < 0)]
    );
  };
  let out = dms(y, "NS") + " · " + dms(x, "EW");
  if (y < -80 || y > 84) return out;
  let zone = Math.min(60, Math.floor((x + 180) / 6) + 1);
  if (y >= 56 && y < 64 && x >= 3 && x < 12) zone = 32;
  if (y >= 72 && x >= 0 && x < 42)
    zone = x < 9 ? 31 : x < 21 ? 33 : x < 33 ? 35 : 37;
  let a = proj4(
    "+proj=utm +zone=" +
      zone +
      (y < 0 ? " +south" : "") +
      " +datum=WGS84 +units=m",
    [x, y],
  );
  return (
    out +
    "<hr>UTM " +
    zone +
    (y < 0 ? "S" : "N") +
    " · " +
    a.map(Math.round).join(" / ")
  );
}
function control() {
  sheet(
    "Kontrol merkezi",
    '<div class="grid">' +
      [
        ["locate", watch == null ? "GPS aç" : "GPS durdur", "switchGPS()"],
        ["moon", "Gece", "theme(document.body.className==='red'?1:2)"],
        [
          "battery",
          "Güç " + (power ? "↓" : "·"),
          "power=!power;put('power',power);control()",
        ],
        ["maximize", "Tam ekran", "screenToggle()"],
        [
          "volume-2",
          "Ses " + (get("voice", false) ? "✓" : ""),
          "put('voice',!get('voice',false));eventLog('Ses açıldı');control()",
        ],
        [
          "vibrate",
          "Titreşim " + (get("buzz", false) ? "✓" : ""),
          "put('buzz',!get('buzz',false));control()",
        ],
        ["layers", "Katmanlar", "layers()"],
        ["settings", "Ayarlar", "settings()"],
        ["life-buoy", "SOS", "sos()"],
      ]
        .map((a) => btn(...a, ""))
        .join("") +
      "</div>" +
      box(
        'Ekranı karart<input type="range" min="0" max="70" value="' +
          Math.round(Number(byId("veil").style.opacity) * 100) +
          '" oninput="byId(\'veil\').style.opacity=this.value/100">',
      ) +
      btn("id-card", esc(get("call", "Çağrı adı belirle")), "identity()") +
      btn("cpu", "Sistem durumu", "diagnose()") +
      "<p>Güç ayarı sonraki GPS oturumunda uygulanır. Ses ve titreşim cihaz desteğine bağlıdır.</p>",
  );
}
function switchGPS() {
  closeSheet();
  if (watch == null) gps();
  else {
    if (record) toggle();
    stopGps();
  }
}
async function screenToggle() {
  closeSheet();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    msg("Tam ekran desteklenmiyor. Ana ekrana eklemeyi deneyin.");
  }
}
function identity() {
  sheet(
    "Saha kimliği",
    '<div id="identity"><small>GÖZCÜ / ' +
      modesList[mode] +
      "</small><br><b>" +
      esc(get("call", "—")) +
      "</b><br>" +
      esc(get("unit", "")) +
      '</div><p>Kişisel profil · Resmî kimlik değildir.</p><input id="callSign" maxlength="24" placeholder="Çağrı adı"><input id="unit" maxlength="40" placeholder="Ekip">' +
      btn(
        "check",
        "Kaydet",
        "put('call',byId('callSign').value.trim()||'—');put('unit',byId('unit').value);identity()",
      ),
  );
  byId("callSign").value = get("call", "");
  byId("unit").value = get("unit", "");
}
function healthCard() {
  sheet(
    "Kişisel acil durum kartı",
    "<p>Bilgiler şifrelenmeden bu tarayıcıda saklanır. Aynı alan adındaki diğer sayfalar erişebilir. Paylaşılan cihazda hassas bilgi girmeyin.</p>" +
      [
        "Kan grubu (beyan)",
        "Alerjiler",
        "Acil durum kişisi",
        "Tel.",
        "Günlük hatırlatma · uygulama açıkken",
      ]
        .map(
          (t, i) =>
            "<label>" +
            t +
            '<input id="med' +
            i +
            '" type="' +
            (i === 4 ? "time" : "text") +
            '"></label>',
        )
        .join("") +
      btn(
        "check",
        "Kaydet",
        "put('card',Array.from({length:4},(_,i)=>byId('med'+i).value));put('alarm',byId('med4').value);closeSheet()",
      ) +
      btn(
        "trash",
        "Kartı temizle",
        "put('card',[]);put('alarm','');healthCard()",
      ),
  );
  get("card", []).forEach((t, i) => (byId("med" + i).value = t));
  byId("med4").value = get("alarm", "");
}
function telemetry(pos) {
  let c = pos.coords;
  put(
    "history",
    [
      ...get("history", []),
      [pos.timestamp, Math.round(c.accuracy), c.altitude, c.speed],
    ].slice(-90),
  );
}
function plot(a) {
  let b = a.filter(Number.isFinite);
  if (!b.length) return "<p>Ölçüm bekleniyor.</p>";
  let min = Math.min(...b),
    max = Math.max(...b);
  return (
    '<div class="chart">' +
    b
      .map(
        (v) =>
          '<i style="height:' +
          (10 + (90 * (v - min)) / (max - min || 1)) +
          '%"></i>',
      )
      .join("") +
    "</div><small>" +
    min.toFixed(1) +
    " – " +
    max.toFixed(1) +
    " · Son " +
    b.length +
    " ölçüm</small>"
  );
}
function blackbox() {
  let a = get("history", []);
  sheet(
    "Blackbox",
    box("GPS belirsizliği · m" + plot(a.map((r) => r[1]))) +
      box("Rakım · m" + plot(a.map((r) => r[2]))) +
      box(
        "Hız · km/sa" + plot(a.map((r) => (r[3] == null ? null : r[3] * 3.6))),
      ) +
      btn(
        "download",
        "Son ölçümleri CSV indir",
        "download('gps.csv','ms,accuracy_m,altitude_m,speed_ms\\n'+get('history',[]).join('\\n'))",
      ) +
      btn("trash", "Ölçüm geçmişini temizle", "put('history',[]);blackbox()"),
  );
}
function diagnose() {
  sheet(
    "Sistem durumu",
    box(
      '<div class="readout">' +
        [
          "GPS " +
            (watch === null
              ? "kapalı"
              : fix
                ? "±" + Math.round(fix.coords.accuracy) + " m"
                : "aranıyor"),
          "Çevrimdışı servis " +
            (navigator.serviceWorker?.controller ? "aktif" : "hazır değil"),
          "Pil " +
            (battery
              ? Math.round(100 * battery.level) +
                "% " +
                (Number.isFinite(battery.dischargingTime)
                  ? Math.round(battery.dischargingTime / 60) + " dk"
                  : "")
              : "veri yok"),
          ...[
            "DeviceOrientationEvent",
            "DeviceMotionEvent",
            "Magnetometer",
            "PressureSensor",
            "MediaRecorder",
          ].map((k) => k + " · " + (window[k] ? "API var" : "API yok")),
        ].join("<br>") +
        "</div>",
    ) +
      "<p>API varlığı ölçüm veya izin garantisi vermez.</p>" +
      btn("wifi", "İnternet erişimini dene", "testNet()") +
      btn("activity", "GPS geçmişi", "blackbox()") +
      box(
        get("events", [])
          .map(([d, t]) => esc(d + " · " + t))
          .join("<br>"),
      ),
  );
}
async function testNet() {
  try {
    let r = await fetch("./manifest.json?probe=" + Date.now(), {
      cache: "no-store",
    });
    if (!r.ok) throw 0;
    msg("Yayın sunucusuna erişildi.");
  } catch {
    msg("Sunucuya ulaşılamadı.");
  }
}
function savePressure(p, c) {
  if (!c) return;
  let k = "pressure" + p.map((v) => v.toFixed(1));
  put(k, [...get(k, []), c.surface_pressure].slice(-50));
  let el = byId("met");
  if (el)
    el.insertAdjacentHTML(
      "afterend",
      box("Bölge basıncı · hPa" + plot(get(k, []))),
    );
}
function world() {
  sheet("Dünya saati", '<div id="world"></div>');
  function refresh() {
    byId("world").innerHTML = [
      "UTC",
      "Europe/Istanbul",
      "Europe/London",
      "America/New_York",
      "Asia/Tokyo",
      "Australia/Sydney",
    ]
      .map((zone) =>
        box(
          '<div class="line">' +
            zone.split("/").at(-1).replace("_", " ") +
            '<b class="readout">' +
            new Date().toLocaleTimeString("tr", { timeZone: zone }) +
            "</b></div>",
        ),
      )
      .join("");
  }
  refresh();
  timer = setInterval(refresh, 1000);
}
function cameraHUD(v) {
  let wrap = document.createElement("div");
  wrap.className = "view";
  v.before(wrap);
  wrap.append(v);
  wrap.insertAdjacentHTML("beforeend", '<div id="hud"></div>');
  function refresh() {
    let c = fix && Date.now() - fix.timestamp < 30000 ? fix.coords : null;
    byId("hud").textContent =
      (c
        ? fmt([c.latitude, c.longitude]) +
          " · " +
          (c.altitude == null ? "—" : Math.round(c.altitude)) +
          " m · " +
          (c.speed == null ? "—" : Math.round(c.speed * 3.6)) +
          " km/sa"
        : "GPS —") +
      " · " +
      (Date.now() - headingTime < 2000
        ? Math.round(headingLive) + "°"
        : "Yön —");
  }
  function sensor(e) {
    let a =
      e.webkitCompassHeading ??
      (e.absolute && e.alpha != null ? 360 - e.alpha : null);
    if (a != null) {
      headingLive = a;
      headingTime = Date.now();
    }
  }
  window.addEventListener("deviceorientation", sensor);
  window.addEventListener("deviceorientationabsolute", sensor);
  clean = () => {
    window.removeEventListener("deviceorientation", sensor);
    window.removeEventListener("deviceorientationabsolute", sensor);
  };
  refresh();
  timer = setInterval(refresh, 500);
}
function report() {
  let a = saved.flatMap(([n, r], i) => r.map((p) => [i + 1, ...p]));
  sheet(
    "Saha raporu",
    box(
      esc(get("call", "GÖZCÜ")) +
        " · " +
        day() +
        "<h2>" +
        saved.length +
        " rota · " +
        pins.length +
        " nokta</h2>" +
        saved.map(([n, r]) => esc(n) + " · " + km(r)).join("<br>"),
    ) +
      box(
        "Kayıtlı noktalar<hr>" +
          pins.map(([p, t]) => esc(t) + " · " + fmt(p)).join("<br>"),
      ) +
      box(
        "Günlük<hr>" +
          notes.map(([p, t]) => esc(t) + " · " + fmt(p)).join("<br>"),
      ) +
      btn("printer", "Yazdır / PDF", "window.print()") +
      btn("download", "Rotalar · KML", "exportKml()") +
      btn("download", "Rotalar · CSV", "saveCsv()") +
      btn(
        "download",
        "Rota, not ve noktalar · JSON",
        "download('gozcu.json',JSON.stringify({notes,pins,saved,track}))",
      ),
  );
  window.saveCsv = () =>
    download(
      "rotalar.csv",
      "route,lat,lon,alt,time_ms\n" +
        a
          .map((r) =>
            r
              .slice(0, 5)
              .map((v) => (Number.isFinite(v) ? v : ""))
              .join(","),
          )
          .join("\n"),
    );
}
function exportKml() {
  download(
    "gozcu.kml",
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>' +
      saved
        .map(
          ([n, r]) =>
            "<Placemark><name>" +
            esc(n) +
            "</name><LineString><coordinates>" +
            r.map(([y, x]) => x + "," + y).join(" ") +
            "</coordinates></LineString></Placemark>",
        )
        .join("") +
      "</Document></kml>",
  );
}
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const alphabet =
  ".- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --.. ----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----.".split(
    " ",
  );
function morse() {
  sheet(
    "Mors alfabesi",
    '<textarea id="raw" rows="3" placeholder="SOS veya ... --- ..." oninput="convertMorse()"></textarea>' +
      box('<div class="readout" id="translated"></div>') +
      "<p>Harfleri boşlukla, kelimeleri / ile ayırın. Türkçe harfler Latin karşılıklarına çevrilir.</p>" +
      box(alphabet.map((v, i) => letters[i] + "　" + v).join("<br>")),
  );
}
function convertMorse() {
  let t = byId("raw")
    .value.trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  byId("translated").textContent = /^[.\s/-]+$/.test(t)
    ? t
        .split("/")
        .map((w) =>
          w
            .trim()
            .split(/\s+/)
            .map((l) => letters[alphabet.indexOf(l)] || "?")
            .join(""),
        )
        .join(" ")
    : [...t]
        .map((l) => (l === " " ? "/" : alphabet[letters.indexOf(l)] || "?"))
        .join(" ");
}
function training() {
  let stats = get("stats", [0, 0]);
  sheet(
    "Eğitim merkezi",
    box("Doğru yanıt · " + stats[0] + " / " + stats[1]) +
      '<div id="lesson"></div>' +
      btn("radio", "Mors tablosu", "morse()"),
  );
  challenge();
}
function challenge() {
  let n = Math.floor(Math.random() * 8),
    j = Math.floor(Math.random() * 26),
    a = Math.floor(Math.random() * 60) + 1,
    d = [
      "Kuzey",
      "Kuzeydoğu",
      "Doğu",
      "Güneydoğu",
      "Güney",
      "Güneybatı",
      "Batı",
      "Kuzeybatı",
    ],
    arr = [
      ["Pusula · " + n * 45 + "°", d[n], d[(n + 2) % 8], d[(n + 5) % 8]],
      [
        "Mors · " + alphabet[j],
        letters[j],
        letters[(j + 3) % 26],
        letters[(j + 4) % 26],
      ],
      ["Enlem " + a + "° 30′ N", a + ".5° N", a + ".3° N", a + ".05° N"],
      [
        "Eş yükselti çizgileri sıklaştığında ne artar?",
        "Eğim",
        "Kuzey açısı",
        "Harita ölçeği",
      ],
      ["Haritada 1 cm, 1:25.000 ölçekte kaç metredir?", "250", "25", "2500"],
    ];
  let [q, ...ans] = arr[Math.floor(Math.random() * arr.length)],
    remaining = 15,
    el = byId("lesson");
  el.innerHTML =
    "<h3>" +
    q +
    '</h3><small id="left">15 sn</small>' +
    [0, 1, 2]
      .sort(() => Math.random() - 0.5)
      .map((i) => btn("", ans[i], "grade(" + i + ")"))
      .join("");
  window.grade = (i) => {
    clearInterval(timer);
    let [right, total] = get("stats", [0, 0]);
    put("stats", [right + Number(i === 0), total + 1]);
    el.innerHTML =
      box(
        (i === 0 ? "Doğru" : i === -1 ? "Süre doldu" : "Yanlış") +
          " · " +
          ans[0],
      ) + btn("arrow-right", "Sonraki soru", "training()");
    icons();
  };
  timer = setInterval(() => {
    byId("left").textContent = --remaining + " sn";
    if (!remaining) grade(-1);
  }, 1000);
}
async function quakes() {
  sheet(
    "Depremler",
    '<p>USGS · Son 24 saat · Dünya · M2.5+ · Son 25 kayıt. Resmî uyarı sistemi değildir.</p><div id="feed">Alınıyor…</div>',
  );
  let el = byId("feed");
  try {
    let r = await (
      await fetch(
        "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
      )
    ).json();
    window.eq = r.features
      .slice(0, 25)
      .map((f) => [f.geometry.coordinates.slice(0, 2).reverse(), f.properties]);
    el.innerHTML =
      window.eq
        .map(([p, v], i) =>
          btn(
            "map-pin",
            "M" +
              Number(v.mag).toFixed(1) +
              " · " +
              esc(v.place) +
              " · " +
              time(new Date(v.time)),
            "jump(window.eq," + i + ")",
          ),
        )
        .join("") || "Kayıt yok";
    icons();
  } catch {
    el.textContent = "USGS verisine erişilemedi.";
  }
}
async function orbit() {
  sheet(
    "ISS · Yörünge",
    '<p>CelesTrak · SGP4 hesabı · Gözlem noktası harita merkezi. Ufuk üstünde olmak görünürlük garantisi vermez.</p><div id="iss">Yörünge verisi bekleniyor…</div>',
  );
  let el = byId("iss");
  try {
    let info = get("tle", null);
    if (!info || Date.now() - info.ts > 7200000) {
      let data = await (
        await fetch(
          "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE",
        )
      ).text();
      let lines = data.trim().split(/\r?\n/).slice(-2);
      if (!lines[0]?.startsWith("1 25544") || !lines[1]?.startsWith("2 25544"))
        throw 0;
      info = { ts: Date.now(), lines };
      put("tle", info);
    }
    if (!el.isConnected || !D.open) return;
    let sat = satellite.twoline2satrec(...info.lines),
      [y, x] = center(),
      observer = { latitude: y * rad, longitude: x * rad, height: 0 };
    if (Math.abs(Date.now() / 86400000 + 2440587.5 - sat.jdsatepoch) > 7)
      throw 0;
    function calc(d) {
      let r = satellite.propagate(sat, d).position,
        t = satellite.gstime(d),
        g = satellite.eciToGeodetic(r, t),
        a = satellite.ecfToLookAngles(observer, satellite.eciToEcf(r, t));
      return [
        [g.latitude / rad, g.longitude / rad],
        g.height,
        a.elevation / rad,
      ];
    }
    let pass = "24 saatte bulunamadı";
    for (let i = 0; i < 1440; i++) {
      let d = new Date(Date.now() + i * 60000);
      if (calc(d)[2] > 0) {
        pass = i ? d.toLocaleString("tr") : "Şimdi";
        break;
      }
    }
    function render() {
      let [p, h, a] = calc(new Date());
      el.innerHTML =
        box(
          '<div class="readout">' +
            fmt(p) +
            "<br>Rakım " +
            Math.round(h) +
            " km · Yükseklik açısı " +
            a.toFixed(1) +
            "°</div>",
        ) + box("Tahmini geçiş · " + pass);
    }
    render();
    timer = setInterval(render, 2000);
  } catch {
    el.textContent = "Güncel yörünge verisine erişilemedi.";
  }
}
function dbMedia(action) {
  return new Promise((resolve, reject) => {
    let r = indexedDB.open(
      "gozcu-media-" + location.pathname.replace(/index.html$/, ""),
      1,
    );
    r.onupgradeneeded = () =>
      r.result.createObjectStore("files", { keyPath: "key" });
    r.onerror = reject;
    r.onsuccess = () => {
      let db = r.result,
        tx = db.transaction("files", "readwrite"),
        req = action(tx.objectStore("files"));
      tx.oncomplete = () => {
        resolve(req.result);
        db.close();
      };
      tx.onabort = reject;
    };
  });
}
async function mediaLog() {
  sheet(
    "Medya günlüğü",
    '<p>Fotoğraf veya ses dosyası ekleyin. Son 30 saniye içinde alınmış GPS konumu varsa kayda eklenir. Medya bu tarayıcıda saklanır.</p><input id="caption" placeholder="Not"><input type="file" accept="image/*,audio/*" onchange="saveMedia(this.files[0])">' +
      btn("mic", "Ses kaydet", "voiceNote()") +
      '<div id="files"></div>',
  );
  let el = byId("files"),
    urls = [];
  clean = () => urls.forEach((u) => URL.revokeObjectURL(u));
  try {
    let data = await dbMedia((s) => s.getAll());
    if (!el.isConnected || !D.open) return;
    el.innerHTML = data
      .reverse()
      .map(({ file, key, note, p }) => {
        let u = URL.createObjectURL(file);
        urls.push(u);
        return box(
          "<small>" +
            new Date(key).toLocaleString("tr") +
            " · " +
            esc(p) +
            "</small><p>" +
            esc(note) +
            "</p>" +
            (file.type.startsWith("audio")
              ? '<audio controls class="media" src="' + u + '"></audio>'
              : '<img class="media" src="' + u + '">') +
            btn("trash", "Sil", "removeMedia(" + key + ")"),
        );
      })
      .join("");
    icons();
  } catch {
    msg("Medya deposu kullanılamıyor.");
  }
}
async function removeMedia(k) {
  if (confirm("Medya silinsin mi?")) {
    await dbMedia((s) => s.delete(k));
    mediaLog();
  }
}
async function saveMedia(file) {
  if (!file) return;
  if (!/^(image|audio)\//.test(file.type) || file.size > 20000000)
    return msg("En fazla 20 MB fotoğraf veya ses seçin.");
  let item = {
    file,
    key: Date.now(),
    note: byId("caption").value,
    p:
      fix && Date.now() - fix.timestamp < 30000
        ? fmt([fix.coords.latitude, fix.coords.longitude])
        : "Konum yok",
  };
  try {
    await dbMedia((s) => s.put(item));
    mediaLog();
  } catch {
    msg("Dosya kaydedilemedi.");
  }
}
async function voiceNote() {
  let target = byId("caption");
  try {
    let mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!target.isConnected || !D.open)
      return mic.getTracks().forEach((t) => t.stop());
    stream = mic;
    let r = new MediaRecorder(mic),
      a = [];
    r.ondataavailable = (e) => a.push(e.data);
    r.onstop = () => {
      mic.getTracks().forEach((t) => t.stop());
      if (D.open && target.isConnected)
        saveMedia(new Blob(a, { type: r.mimeType }));
    };
    r.start();
    S.querySelector("button").outerHTML = btn(
      "square",
      "Kaydı bitir ve sakla",
      "endVoice()",
    );
    window.endVoice = () => {
      if (r.state === "recording") r.stop();
    };
    timer = setTimeout(endVoice, 120000);
    icons();
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    msg("Mikrofon izni veya kayıt desteği yok.");
  }
}
async function pinCode(value, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          iterations: 600000,
          salt: new Uint8Array(salt),
        },
        key,
        256,
      ),
    ),
  ).join("-");
}
function lockSettings() {
  sheet(
    "Ekran kilidi",
    '<p>Bu basit gizlilik perdesi verileri şifrelemez. Başlangıçta ve elle kilitlendiğinde PIN ister. Cihazınızın PIN kodunu kullanmayın.</p><input type="password" inputmode="numeric" placeholder="6–12 rakam" id="code">' +
      (get("lock", null)
        ? btn("unlock", "PIN girip kilidi kaldır", "modifyLock(true)") +
          btn("lock", "Şimdi kilitle", "closeSheet();curtain()")
        : btn("check", "PIN belirle", "modifyLock(false)")),
  );
}
async function modifyLock(remove) {
  let v = byId("code").value;
  if (!/^\d{6,12}$/.test(v)) return msg("6–12 rakam girin.");
  let salt = remove
      ? get("lock").salt
      : Array.from(crypto.getRandomValues(new Uint8Array(16))),
    hash = await pinCode(v, salt);
  if (remove && get("lock").hash !== hash) return msg("PIN hatalı.");
  put("lock", remove ? null : { salt, hash });
  closeSheet();
  if (!remove) curtain();
}
function curtain() {
  let data = get("lock", null);
  if (!data) return;
  let el = document.createElement("dialog");
  el.innerHTML =
    '<h2>GÖZCÜ · Kilitli</h2><input type="password" inputmode="numeric" placeholder="PIN"><button class="wide primary">Kilidi aç</button><a href="tel:112">112’yi ara</a>';
  document.body.append(el);
  el.oncancel = (e) => e.preventDefault();
  el.style.cssText =
    "max-height:none;inset:0;width:100%;height:100%;border-radius:0;padding-top:25vh";
  el.showModal();
  el.querySelector("button").onclick = async () => {
    if (
      (await pinCode(el.querySelector("input").value, data.salt)) === data.hash
    ) {
      el.close();
      el.remove();
    } else el.querySelector("h2").textContent = "PIN hatalı";
  };
}
window.addEventListener("load", curtain);
