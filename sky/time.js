/* Dùng chung cho các trang: ngôn ngữ, nơi xem trời, vị trí mặt trời và mặt trăng, nền sáng tối theo giờ thật. Nạp trong <head>. */
(function () {
  var r = document.documentElement;
  function get(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  r.lang = get('lang') === 'en' ? 'en' : 'vi';
  /* Nơi lấy trời: mặc định Hà Nội; chỉ đổi khi người xem tự bật định vị, toạ độ làm tròn và lưu trên máy họ */
  window.skyPlace = { lat: 21.03, lon: 105.85, me: false };
  try { var sp = JSON.parse(get('skyPlace') || 'null'); if (sp && isFinite(sp.lat) && isFinite(sp.lon)) window.skyPlace = { lat: +sp.lat, lon: +sp.lon, me: true }; } catch (e) {}
  /* Vị trí mặt trời, mặt trăng (công thức thiên văn rút gọn, tính theo giờ quốc tế) */
  window.vnSky = function (ms) {
    var q = Math.PI / 180, d = ms / 864e5 - 10957.5, e = 23.4397 * q, lat = window.skyPlace.lat * q, th = (280.16 + 360.9856235 * d + window.skyPlace.lon) * q, S = Math.sin, C = Math.cos;
    function at(l, b) {
      var dec = Math.asin(S(b) * C(e) + C(b) * S(e) * S(l)), ra = Math.atan2(S(l) * C(e) - Math.tan(b) * S(e), C(l)), h = th - ra;
      return { alt: Math.asin(S(lat) * S(dec) + C(lat) * C(dec) * C(h)) / q, west: C(dec) * S(h), up: S(lat) * S(dec) + C(lat) * C(dec) * C(h), north: S(dec) * C(lat) - C(dec) * C(h) * S(lat) };
    }
    var M = (357.5291 + 0.98560028 * d) * q, sl = M + (1.9148 * S(M) + 0.02 * S(2 * M)) * q + 102.9372 * q + Math.PI;
    var mm = (134.963 + 13.064993 * d) * q, ml = (218.316 + 13.176396 * d) * q + 6.289 * q * S(mm), mb = 5.128 * q * S((93.272 + 13.22935 * d) * q), two = 2 * Math.PI;
    /* Phần sáng của trăng luôn quay về phía mặt trời: tính hướng đó theo mắt người đứng nhìn trăng, x sang phải, y lên trên */
    var s = at(sl, 0), o = at(ml, mb), k = Math.sqrt(Math.max(1e-6, 1 - o.up * o.up));
    var lx = (s.north * o.west - s.west * o.north) / k, ly = (s.up - o.up * (s.west * o.west + s.up * o.up + s.north * o.north)) / k, ll = Math.sqrt(lx * lx + ly * ly) || 1;
    return { sun: s, moon: o, lit: [lx / ll, ly / ll], phase: ((ml - sl) % two + two) % two }; /* phase: 0 là trăng non, pi là trăng tròn */
  };
  /* Trời tối thì web tối; bấm nút thì giữ lựa chọn trong phiên xem này */
  window.vnTheme = function () { return window.vnSky(Date.now()).sun.alt < -4 ? 'dark' : 'light'; };
  var m = null; try { m = sessionStorage.getItem('modeNow'); } catch (e) {}
  if (m !== 'light' && m !== 'dark') m = window.vnTheme();
  r.setAttribute('data-theme', m); r.style.colorScheme = m;
  try { localStorage.setItem('mode', m); } catch (e) {}
  if (m === 'dark') document.querySelector('meta[name="theme-color"]').content = '#0A1133';
})();
