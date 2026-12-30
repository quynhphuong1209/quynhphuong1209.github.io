/* Dùng chung cho các trang: thời tiết thật và cảnh trời biển WebGL. Trang cần có #skyPill, #skyText và .ios-wallpaper chứa #realSky. */
/* Thời tiết thật: mặc định Hà Nội. Bấm nhãn và cho phép định vị thì theo nơi máy đang ở, lần sau mở ở nơi khác sẽ tự cập nhật */
(function () {
  var root = document.documentElement, pill = document.getElementById('skyPill'), out = document.getElementById('skyText');
  var HN = { lat: 21.03, lon: 105.85, me: false }, data = null, note = null;
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function kind(c) {
    return c === 0 ? ['trời quang', 'clear'] : c < 3 ? ['ít mây', 'partly cloudy'] : c === 3 ? ['nhiều mây', 'overcast'] : c < 50 ? ['sương mù', 'fog'] : c < 58 ? ['mưa phùn', 'drizzle']
      : c === 66 || c === 67 || c === 56 || c === 57 ? ['mưa lạnh', 'freezing rain'] : c === 61 || c === 80 ? ['mưa nhỏ', 'light rain'] : c < 65 || c === 81 ? ['mưa', 'rain'] : c === 65 || c === 82 ? ['mưa to', 'heavy rain'] : c < 80 || c < 90 ? ['có tuyết', 'snow'] : ['có dông', 'thunderstorm'];
  }
  function show() {
    var en = root.lang === 'en' ? 1 : 0, me = window.skyPlace.me, where = me ? ['Nơi bạn đang ở', 'Your location'][en] : ['Hà Nội', 'Hanoi'][en];
    out.textContent = note ? note[en] : where + (data ? ', ' + Math.round(data.t) + '°C, ' + kind(data.c)[en] : '');
    pill.title = me ? ['Quay về trời Hà Nội', 'Back to the Hanoi sky'][en] : ['Dùng thời tiết nơi bạn đang ở', 'Use the weather where you are'][en];
    pill.setAttribute('aria-label', out.textContent + '. ' + pill.title);
  }
  function apply(d) {
    var c = d.c, wet = (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95, snow = (c >= 71 && c <= 77) || c === 85 || c === 86;
    var heavy = c === 65 || c === 67 || c === 82 || c >= 96 ? 1 : c === 63 || c === 81 || c === 95 ? 0.75 : c === 61 || c === 80 || c === 66 ? 0.5 : 0.3;
    var cloud = clamp(d.cloud / 100); if (c === 3 || wet || snow) cloud = Math.max(cloud, wet && heavy < 0.5 ? 0.85 : 0.92);
    window.skyWeather = { cloud: cloud, rain: wet ? heavy : 0, snow: snow ? (c === 71 || c === 85 || c === 77 ? 0.55 : 0.9) : 0, fog: c === 45 || c === 48 ? 0.85 : wet || snow ? 0.22 : 0, wind: clamp(d.wind / 45), storm: c >= 95 };
    window.skyCloud = cloud;
  }
  function load(force) {
    var p = window.skyPlace, key = p.lat.toFixed(1) + ',' + p.lon.toFixed(1), old = null;
    try { old = JSON.parse(sessionStorage.getItem('skyData') || 'null'); } catch (e) {}
    if (old && old.key === key && Date.now() - old.at < 6e5 && !force) { data = old; apply(old); show(); return; }
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat.toFixed(1) + '&longitude=' + p.lon.toFixed(1) + '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m', { referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        if (p !== window.skyPlace) return; var q = j.current;
        data = { key: key, at: Date.now(), t: q.temperature_2m, c: q.weather_code, cloud: q.cloud_cover, wind: q.wind_speed_10m };
        try { sessionStorage.setItem('skyData', JSON.stringify(data)); } catch (e) {} apply(data); show();
      }).catch(function () { show(); });
  }
  function use(p) {
    window.skyPlace = p; data = null; note = null;
    try { if (p.me) localStorage.setItem('skyPlace', JSON.stringify({ lat: p.lat, lon: p.lon })); else localStorage.removeItem('skyPlace'); } catch (e) {}
    show(); load(); if (window.syncSun) window.syncSun();
  }
  function locate(quiet) {
    if (!navigator.geolocation) { fail(); return; }
    function fail() { if (quiet) return; note = ['Chưa xem được vị trí', 'Location unavailable']; show(); setTimeout(function () { note = null; show(); }, 3500); }
    if (!quiet) { note = ['Đang tìm vị trí', 'Finding your location']; show(); }
    navigator.geolocation.getCurrentPosition(function (g) {
      var la = Math.round(g.coords.latitude * 10) / 10, lo = Math.round(g.coords.longitude * 10) / 10;
      if (quiet && la === window.skyPlace.lat && lo === window.skyPlace.lon) return; use({ lat: la, lon: lo, me: true });
    }, fail, { maximumAge: 6e5, timeout: 12000 });
  }
  pill.addEventListener('click', function () { if (window.skyPlace.me) use(HN); else locate(false); });
  new MutationObserver(show).observe(root, { attributes: true, attributeFilter: ['lang'] });
  show(); load(); setInterval(function () { if (!document.hidden) load(); }, 3e5);
  if (window.skyPlace.me) locate(true);
})();
/* Trời và biển dựng bằng WebGL: sóng phản chiếu ánh sáng, mây trôi, mặt trời lặn theo cuộn trang; nền tối là đêm sao trên biển */
(function () {
  var root = document.documentElement, cv = document.getElementById('realSky'), wall = document.querySelector('.ios-wallpaper');
  var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return;
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = `precision highp float;
uniform vec2 R, A, Q, X, K; uniform vec4 W; uniform float T, S, N;
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
const mat2 M=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=M*p*2.03+17.; a*=.5; } return s; }
/* A: hướng mặt trời hoặc mặt trăng; Q: độ sáng trăng, tuổi trăng; S: ráng chiều; N: đêm */
vec3 sunDir(){ return normalize(vec3(A,1.)); }
/* màu trời không mây theo hướng nhìn */
vec3 sky(vec3 d){
  float e=clamp(d.y,0.,1.); vec3 L=sunDir(); float m=max(dot(d,L),0.);
  vec3 day=mix(vec3(.86,.91,.95),vec3(.47,.66,.87),pow(e,.6));
  vec3 dusk=mix(vec3(1.,.77,.55),vec3(.93,.70,.70),smoothstep(0.,.16,e)); dusk=mix(dusk,vec3(.66,.68,.85),smoothstep(.10,.46,e)); dusk=mix(dusk,vec3(.50,.60,.82),smoothstep(.4,.9,e));
  vec3 c=mix(day,dusk,smoothstep(.05,.95,S));
  vec3 warm=mix(vec3(1.,.95,.82),vec3(1.,.70,.38),S);
  c=1.-(1.-c)*(1.-warm*(.20*pow(m,10.)+.42*pow(m,90.)+.34*pow(m,900.)));
  vec3 n=mix(vec3(.060,.088,.185),vec3(.010,.018,.052),pow(e,.5));
  n+=vec3(.36,.17,.15)*S*exp(-e*9.)*.85;
  n+=vec3(.50,.60,.85)*(.10*pow(m,14.)+.22*pow(m,220.))*Q.x;
  return mix(c,n,N);
}
/* trời u ám: mây dày xám, có vệt sáng tối */
vec3 gray(float n){ vec3 g=mix(vec3(.86,.88,.91),vec3(.62,.66,.72),smoothstep(.25,.85,n)); g=mix(g,g*vec3(.98,.90,.90),S); g=mix(g,g*.86,W.y); return mix(g,mix(vec3(.085,.095,.130),vec3(.035,.042,.066),smoothstep(.25,.85,n)),N); }
float rain(vec2 p){ float s=0.; for(int k=0;k<3;k++){ float f=float(k),g=26.+f*20.; vec2 q=vec2(p.x+p.y*(.05+.16*W.w),p.y)*vec2(g,2.1+f*.9); q.y+=T*(7.+f*2.6)+h2(vec2(floor(q.x),f))*19.; vec2 i=floor(q),u=fract(q); float z=h2(i+f*11.); if(z<W.y*.62) s+=smoothstep(.5,.0,abs(u.x-.5)*(6.5-f))*smoothstep(0.,.35,u.y)*smoothstep(1.,.55,u.y)*(.55-f*.12); } return s; }
float snow(vec2 p){ float s=0.; for(int k=0;k<4;k++){ float f=float(k),g=7.+f*5.; vec2 q=p*g; q.y+=T*(.75+f*.22); q.x+=sin(T*.5+f*2.+q.y*.35)*.35+T*W.w*.5; vec2 i=floor(q),u=fract(q)-.5; float z=h2(i+f*9.); if(z<X.x*.55){ vec2 o=(vec2(h2(i+2.),h2(i+5.))-.5)*.6; s+=smoothstep(.10+.05*z,.02,length(u-o))*(.9-f*.14); } } return s; }
vec3 stars(vec3 d){
  vec2 u=vec2(atan(d.x,d.z),asin(d.y)); vec3 c=vec3(0.);
  vec2 b=mat2(.72,-.69,.69,.72)*(u-vec2(-.12,.62)); float band=exp(-b.y*b.y*16.), dust=fbm(b*vec2(3.2,6.)+3.);
  float milk=band*smoothstep(.25,.85,fbm(b*vec2(2.2,4.6)+9.))*(1.-.75*smoothstep(.48,.72,dust)*exp(-b.y*b.y*70.));
  c+=milk*mix(vec3(.20,.24,.40),vec3(.42,.33,.34),fbm(b*3.))*.75;
  for(int k=0;k<3;k++){ float g=k==0?46.:k==1?92.:170.; vec2 q=u*g+float(k)*31.7,i=floor(q),f=fract(q)-.5; float r=h2(i),lim=(k==0?.955:k==1?.90:.80)-band*.13;
    if(r>lim){ vec2 o=(vec2(h2(i+7.1),h2(i+3.7))-.5)*.7; float br=pow((r-lim)/(1.-lim),k==0?3.5:2.2); float px=g*1.15/R.y; float w=max(k==0?.05:.07,px*.62); float tw=.72+.28*sin(T*(1.+3.*h2(i+9.))+r*90.);
      vec3 tint=mix(vec3(1.,.86,.72),vec3(.74,.85,1.),h2(i+5.)); c+=tint*br*tw*exp(-dot(f-o,f-o)/(w*w))*(k==0?1.5:k==1?.8:.45); } }
  return c*smoothstep(.0,.16,d.y);
}
float wave(vec2 p){ float t=T*.62,s=0.,a=.5; vec2 q=p*.34; for(int i=0;i<5;i++){ float n=vn(q+vec2(t*.55,-t*.8)*(1.+float(i)*.22)); s+=a*mix(1.-abs(2.*n-1.),n*n*(3.-2.*n),.5); q=M*q*1.92+5.3; a*=.47; } return s; }
void main(){
  vec2 uv=gl_FragCoord.xy/R; float hz=.33, asp=R.x/R.y;
  vec3 d=normalize(vec3((uv.x-.5)*asp*1.05,(uv.y-hz)*1.05,1.)), L=sunDir(), c;
  if(d.y>0.){
    c=sky(d); float m=max(dot(d,L),0.);
    vec2 cp=d.xz/(d.y+.11); vec2 w=vec2(T*.010,T*.004);
    float n=fbm(cp*vec2(.62,1.25)+w+fbm(cp*.9+w*1.7)*.75), cl=smoothstep(mix(.60,.16,W.x),mix(.94,.50,W.x),n)*smoothstep(.0,.14,d.y), ov=smoothstep(.55,1.,W.x);
    float thin=smoothstep(.40,.95,fbm(cp*vec2(.32,2.1)+w*2.+20.))*.45*smoothstep(.03,.2,d.y)*smoothstep(.0,.25,W.x);
    vec3 lit=mix(vec3(1.),mix(vec3(1.,.80,.72),vec3(1.,.66,.44),pow(m,3.)),smoothstep(.1,1.,S)), sh=mix(vec3(.80,.85,.92),vec3(.66,.60,.76),S);
    float edge=smoothstep(.47,1.02,n); vec3 cc=mix(lit,sh,edge*.75)+lit*pow(m,24.)*.25*(1.-edge);
    vec3 ncc=vec3(.045,.058,.105)+vec3(.20,.24,.36)*pow(m,10.)*Q.x;
    if(N>.01) c+=stars(d)*N*(1.-cl*.92)*(1.-ov);
    c=mix(c,mix(cc,ncc,N),clamp(cl*mix(.80,.62,N)+thin*mix(.8,.12,N),0.,1.));
    c=mix(c,gray(n),ov*.88); c+=vec3(.55,.60,.80)*X.y*(.25+.75*smoothstep(.35,.8,n));
    float disc=smoothstep(.99965,.99985,dot(d,L)); c=mix(c,mix(vec3(1.),vec3(1.,.97,.86),S),disc*(1.-N)*(1.-cl*.5)*(1.-ov));
    vec3 rt=normalize(cross(vec3(0.,1.,0.),L)),up=cross(L,rt); vec2 q=vec2(dot(d,rt),dot(d,up))/.0235; float rr=dot(q,q);
    if(rr<1.1&&dot(d,L)>0.){ vec3 mn=vec3(q,-sqrt(max(0.,1.-rr))); float lit=smoothstep(-.05,.22,dot(mn,vec3(normalize(K+vec2(1e-4,0.))*abs(sin(Q.y)),cos(Q.y)))); float sea=smoothstep(.42,.66,fbm(q*1.9+4.)); vec3 face=vec3(.95,.95,.93)*(1.-.24*sea)*(.90+.10*fbm(q*9.));
      c=mix(c,mix(c+vec3(.018,.022,.032),face,lit),(1.-smoothstep(.90,1.04,rr))*N*step(.001,Q.x)*(1.-ov*.96)*(1.-cl*.6)); }
  } else {
    float t=1.7/max(-d.y,.0012); vec2 p=vec2(d.x,d.z)*t; float far=exp(-t*.012), e=.012+t*.0022;
    float a=wave(p),bx=wave(p+vec2(e,0.)),by=wave(p+vec2(0.,e)); vec3 n=normalize(vec3(-(bx-a)/e*(.24+.16*W.w)*far,1.,-(by-a)/e*(.24+.16*W.w)*far-.02));
    float nv=max(dot(n,-d),0.), F=.03+.97*pow(1.-nv,5.); vec3 r=reflect(d,n); r.y=abs(r.y)+.004; r=normalize(r);
    vec3 deep=mix(mix(vec3(.24,.50,.64),vec3(.27,.40,.60),S),vec3(.010,.026,.062),N);
    deep+=mix(vec3(.10,.17,.16),vec3(.006,.014,.028),N)*smoothstep(.45,.95,a)*far;
    float ov=smoothstep(.55,1.,W.x); c=mix(mix(deep,mix(vec3(.40,.48,.55),vec3(.012,.018,.032),N),ov*.7),mix(sky(r),gray(.45),ov*.9),clamp(F*1.05+.12,0.,1.));
    float g=max(dot(r,L),0.); vec3 sc=mix(mix(vec3(1.,.97,.88),vec3(1.,.76,.46),S),vec3(.72,.80,1.),N);
    c=1.-(1.-min(c,1.))*(1.-min(sc*(pow(g,420.)*1.3+pow(g,70.)*.22)*mix(1.,.62*Q.x,N)*(1.-.96*smoothstep(.55,1.,W.x)),1.));
    c=mix(mix(sky(normalize(vec3(d.x,.006,d.z))),gray(.4),ov*.9),c,exp(-t*.0045)*.96+.04*step(t,900.));
  }
  float mist=W.z*(.35+.65*exp(-abs(uv.y-hz)*3.2)); c=mix(c,mix(vec3(.87,.89,.91),vec3(.075,.085,.115),N),mist*.92);
  vec2 sp=vec2(uv.x*asp,uv.y); if(W.y>.01) c=mix(c,mix(vec3(.97),vec3(.55,.62,.75),N),rain(sp)*mix(.42,.30,N)); if(X.x>.01) c=mix(c,mix(vec3(1.),vec3(.80,.85,.95),N),snow(sp)*mix(.95,.75,N));
  c=mix(c,vec3(1.),.05*(1.-N)); c+=(h2(gl_FragCoord.xy+fract(T))-.5)/200.;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;
  function sh(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } return o; }
  var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return;
  var P = gl.createProgram(); gl.attachShader(P, v); gl.attachShader(P, f); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return; gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
  var uR = gl.getUniformLocation(P, 'R'), uT = gl.getUniformLocation(P, 'T'), uS = gl.getUniformLocation(P, 'S'), uN = gl.getUniformLocation(P, 'N'), uA = gl.getUniformLocation(P, 'A'), uQ = gl.getUniformLocation(P, 'Q'), uW = gl.getUniformLocation(P, 'W'), uX = gl.getUniformLocation(P, 'X'), uK = gl.getUniformLocation(P, 'K'), wx = null, bolt = 0, nextBolt = 0, st = null, cur = null;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, q = 0.8, last = 0, slow = 0, S = 0, N = root.dataset.theme === 'dark' ? 1 : 0;
  wall.classList.add('gl');
  function size() { var k = q * Math.min(1.25, devicePixelRatio || 1), w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(cv.clientHeight * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } }
  /* Vị trí trên màn hình theo giờ Việt Nam: đông bên trái, tây bên phải. Người xem chọn ngược với trời thật thì lùi 12 tiếng */
  function aim(n, t) {
    var ms = Date.now(), v = window.vnSky(ms), real = v.sun.alt < -4 ? 1 : 0; if (real !== n) v = window.vnSky(ms + 432e5);
    var b = n ? v.moon : v.sun, half = 0.525 * innerWidth / Math.max(1, innerHeight), x = b.west * Math.min(0.86, half * 0.9), up = Math.sin(b.alt * Math.PI / 180);
    var y = up > 0 ? 0.02 + 0.56 * Math.pow(up, 0.85) : up * 1.6, step = function (a, c, q) { q = Math.max(0, Math.min(1, (q - a) / (c - a))); return q * q * (3 - 2 * q); };
    var glow = n ? step(-0.5, 5, b.alt) * (0.18 + 0.82 * (1 - Math.cos(v.phase)) / 2) : 0;
    return { n: n, t: t, p: window.skyPlace, v: [x, y, glow, v.phase, n ? step(-17, -4, v.sun.alt) : 1 - step(1, 26, v.sun.alt), v.lit[0], v.lit[1]] };
  }
  /* Mở trang hoặc đổi sáng tối: trăng, mặt trời nhô lên từ mặt biển rồi về đúng vị trí thật; người chọn giảm chuyển động thì đứng yên */
  var from = 0, side = -1, RISE = 4500;
  function rise(t, n) {
    if (reduced || st.v[1] <= 0) return null;
    if (side !== n) { side = n; from = t; }
    var p = (t - from) / RISE; if (p >= 1) return null;
    p = Math.max(0, p); p = p * p * (3 - 2 * p);
    var x = st.v[0], edge = Math.min(0.86, 0.4725 * innerWidth / Math.max(1, innerHeight)), x0 = Math.min(x, Math.max(-edge, x - 0.2));
    return [x0 + (x - x0) * p, -0.05 + (st.v[1] + 0.05) * p, 0.3 + 0.7 * p];
  }
  function draw(t) {
    var n = root.getAttribute('data-theme') === 'dark' ? 1 : 0, k = reduced || !cur ? 1 : 0.06;
    if (!st || st.n !== n || st.p !== window.skyPlace || t - st.t > 5000) st = aim(n, t);
    if (!cur) cur = st.v.slice(); else for (var i = 0; i < 7; i++) cur[i] += (st.v[i] - cur[i]) * k;
    var w = window.skyWeather || { cloud: 0.3, rain: 0, fog: 0, wind: 0.3, snow: 0, storm: false }, W = [w.cloud, w.rain, w.fog, w.wind, w.snow];
    if (!wx) wx = W.slice(); else for (var j = 0; j < 5; j++) wx[j] += (W[j] - wx[j]) * (reduced ? 1 : 0.03);
    /* chớp xa sau mây: thưa và êm, không nháy liên tục */
    if (w.storm && !reduced) { if (!nextBolt) nextBolt = t + 5000; if (t > nextBolt) { bolt = 1; nextBolt = t + 9000 + Math.random() * 12000; } } bolt *= 0.9;
    gl.uniform4f(uW, wx[0], wx[1], wx[2], wx[3]); gl.uniform2f(uX, wx[4], bolt * 0.55);
    S = cur[4]; N += (n - N) * k; if (Math.abs(n - N) < 0.004) N = n;
    var up = rise(t, n); if (up) { cur[0] = up[0]; cur[1] = up[1]; }
    gl.uniform2f(uA, cur[0], cur[1]); gl.uniform2f(uQ, cur[2] * (up ? up[2] : 1), cur[3]); gl.uniform2f(uK, cur[5], cur[6]);
    gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, 40 + t / 1000); gl.uniform1f(uS, S); gl.uniform1f(uN, N); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(t) {
    requestAnimationFrame(tick); var dt = t - last;
    if (dt < 32 || document.hidden || document.querySelector('dialog[open]')) return;
    /* máy yếu thì giảm độ nét nền để không giật */
    if (dt < 400) { slow += dt > 60 ? 1 : slow > 0 ? -0.5 : 0; if (slow > 25 && q > 0.4) { q *= 0.75; slow = 0; size(); } }
    last = t; draw(t);
  }
  size(); addEventListener('resize', function () { size(); if (reduced) draw(1500); });
  cv.addEventListener('webglcontextlost', function () { wall.classList.remove('gl'); });
  if (reduced) { draw(1500); addEventListener('scroll', function () { draw(1500); }, { passive: true }); new MutationObserver(function () { draw(1500); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); }
  else requestAnimationFrame(tick);
})();
/* Sao băng: thỉnh thoảng một vệt, và từng đợt mưa sao băng toả ra từ một điểm trên trời. Trời nhiều mây thì không thấy */
(function () {
  var root = document.documentElement, wall = document.querySelector('.ios-wallpaper');
  if (!wall || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cv = document.createElement('canvas'), c = cv.getContext('2d'), M = [], one = 0, rain = 0, dirty = false, W = 0, H = 0, R = Math.random;
  cv.className = 'sky-meteor'; wall.appendChild(cv);
  function size() { var k = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * k; cv.height = H * k; c.setTransform(k, 0, 0, k, 0, 0); }
  function add(t, rx, ry) {
    var z = Math.max(0.8, Math.min(2.2, H / 900)), x = W * (0.02 + R() * 0.96), y = H * (0.02 + R() * 0.42), big = R() < 0.18;
    var a = Math.atan2(y - ry, x - rx);
    M.push({ t: t, x: x, y: y, dx: Math.cos(a), dy: Math.sin(a), v: (big ? 420 : 300 + R() * 260) * z, l: (big ? 300 : 130 + R() * 130) * z, d: big ? 1700 : 950 + R() * 750, w: (big ? 3 : 1.5 + R() * 0.8) * Math.sqrt(z), k: big ? 1 : 0.7 + R() * 0.3 });
  }
  /* Tâm toả nằm ngoài mép trên, lệch trái: các vệt cùng đổ xuống sang phải như một trận thật */
  function shower(t) { var rx = W * (-0.15 + R() * 0.3), ry = -H * (0.35 + R() * 0.25), n = 34 + Math.floor(R() * 12), s = 0; for (var i = 0; i < n; i++) { add(t + s, rx, ry); s += R() < 0.35 ? 30 + R() * 70 : 110 + R() * 230; } return s; }
  function tick(t) {
    requestAnimationFrame(tick); if (document.hidden) return;
    var on = root.getAttribute('data-theme') === 'dark' && (window.skyCloud || 0) < 0.75;
    if (!on) { M = []; one = 0; if (dirty) { c.clearRect(0, 0, W, H); dirty = false; } return; }
    if (!one) { one = t + 9000; rain = t + 3200; } /* đợt đầu ngay sau khi trăng bắt đầu mọc */
    if (t >= rain) { var s = shower(t); rain = t + s + 22000 + R() * 16000; one = t + s + 3500; }
    if (t >= one) { add(t, W * -0.1, -H * 0.5); one = t + 2600 + R() * 3800; }
    if (!M.length) { if (dirty) { c.clearRect(0, 0, W, H); dirty = false; } return; }
    c.clearRect(0, 0, W, H); dirty = true; c.lineCap = 'round';
    M = M.filter(function (m) {
      var e = t - m.t, p = e / m.d; if (e < 0) return true; if (p >= 1) return false;
      var f = m.k * (p < 0.16 ? p / 0.16 : Math.pow(1 - (p - 0.16) / 0.84, 1.35)), x = m.x + m.dx * m.v * e / 1000, y = m.y + m.dy * m.v * e / 1000, l = m.l * (0.35 + 0.65 * Math.min(1, p * 2.4));
      var g = c.createLinearGradient(x, y, x - m.dx * l, y - m.dy * l); g.addColorStop(0, 'rgba(255,255,255,' + f + ')'); g.addColorStop(0.22, 'rgba(205,228,255,' + f * 0.62 + ')'); g.addColorStop(1, 'rgba(180,210,255,0)');
      c.strokeStyle = g; c.lineWidth = m.w; c.beginPath(); c.moveTo(x, y); c.lineTo(x - m.dx * l, y - m.dy * l); c.stroke();
      var r = m.w * 4.5, o = c.createRadialGradient(x, y, 0, x, y, r); o.addColorStop(0, 'rgba(255,255,255,' + f * 0.9 + ')'); o.addColorStop(0.35, 'rgba(210,232,255,' + f * 0.32 + ')'); o.addColorStop(1, 'rgba(210,232,255,0)'); c.fillStyle = o; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
      return true;
    });
  }
  size(); addEventListener('resize', size); requestAnimationFrame(tick);
})();
