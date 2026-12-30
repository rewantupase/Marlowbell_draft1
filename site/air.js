// The hero comes alive: moving water, fog with real depth, and drifting lights that the lake mirrors.
// It redraws the lake picture using lake-far.webp (red: distance, green: water). If anything here fails, the still picture stays.
function liveLake(stage, calm) {
  const box = document.getElementById("air"), img = stage.querySelector(".layer img"); if (calm || !box || location.protocol === "file:") return null;   // opened straight from disk, a browser won't let a page read its own pictures
  const gl = box.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" }); if (!gl) { box.remove(); return null; }
  const program = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, "precision highp float;" + f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; return { p, u: (n) => gl.getUniformLocation(p, n), a: gl.getAttribLocation(p, "a") }; };
  const scene = program("attribute vec2 a;varying vec2 q;void main(){q=a*.5+.5;q.y=1.-q.y;gl_Position=vec4(a,0.,1.);}", `
varying vec2 q;uniform sampler2D pic,far;uniform vec4 fit;uniform vec2 k;uniform float t,ring;uniform int steps;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float swell(vec2 p){return noise(vec3(p*vec2(1.1,2.6),t*.55))*.6+noise(vec3(p*vec2(2.9,6.1)+7.,t*.9))*.28+noise(vec3(p*vec2(6.,13.)+3.,t*1.3))*.12;}
void main(){
 vec2 uv=fit.xy+q*fit.zw;vec3 f=texture2D(far,uv).rgb;float d=min(-45.*log(max(1.-f.r,.02)),150.);
 vec3 dir=vec3((uv.x-.5)*k.x,(.5-uv.y)*k.y,1.);float warm=0.;
 float water=smoothstep(.3,.9,f.g)*(1.-smoothstep(27.,31.,d)); // still water far out, so the shore and its windows stay crisp
 if(water>0.){
  vec2 w=dir.xz*(1.35/max(-dir.y,.004));float e=.05,calm=1./(1.+w.y*.09),h=swell(w);
  vec2 g=vec2(swell(w+vec2(e,0.))-h,swell(w+vec2(0.,e))-h)/e;
  float r=length(w-vec2(0.,11.)),front=ring*5.5,ripple=sin((r-front)*5.)*exp(-abs(r-front)*.8)*exp(-ring*.42)*step(.001,ring); // rings that leave the stone when the bell is struck
  g+=normalize(w-vec2(0.,11.)+.001)*ripple*4.5;
  vec2 to=uv+vec2(g.x*.0035,g.y*.0085)*calm;water*=smoothstep(.3,.9,texture2D(far,to).g);uv=mix(uv,to,water);warm=max(ripple,0.)*water*calm;
 }
 vec3 c=texture2D(pic,uv).rgb;c+=vec3(1.,.72,.4)*warm*.2;
 float seen=1.,lit=0.,a=11.,b=min(d,64.),jitter=hash(vec3(gl_FragCoord.xy*.71,1.));                       // walk through the air and gather fog
 if(b>a){float n=float(steps),s=(b-a)/n;for(int i=0;i<14;i++){if(i>=steps)break;vec3 p=dir*(a+(float(i)+.3+jitter*.4)*s);p.y+=1.35;
  float m=noise(vec3(p.x*.16+t*.05,p.y*.8-t*.03,p.z*.13+t*.02))*.65+noise(vec3(p.x*.45+t*.11,p.y*1.7,p.z*.36))*.35;
  float den=smoothstep(.42,.78,m)*exp(-max(p.y,0.)*.85)*.11*s*smoothstep(11.,17.,p.z);float o=seen*(1.-exp(-den));
  float dist=length(p.xz-vec2(0.,11.))-ring*9.;lit+=o*(1.+3.*exp(-dist*dist*.06)*exp(-ring*.7)*step(.001,ring));seen*=exp(-den);}}
 c=c*seen+vec3(.47,.475,.49)*lit;c+=(hash(vec3(gl_FragCoord.xy,t))-.5)/255.;gl_FragColor=vec4(c,1.);}`);
  const dust = program(`attribute vec4 a;uniform vec4 fit;uniform vec2 k;uniform float t,flip,px;varying float v;
void main(){float z=8.+a.z*17.,s=a.w*6.28,x=(a.x-.5)*z*k.x*1.1+sin(t*.21+s)*.5+sin(t*.13+s*3.)*.4,y=.08+a.y*a.y*2.7+sin(t*.31+s*2.)*.16;
 vec2 uv=vec2(.5+x/(z*k.x),.5-(y*flip-1.35)/(z*k.y));vec2 q=(uv-fit.xy)/fit.zw;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);
 v=(.35+.65*pow(.5+.5*sin(t*(.5+a.w)+s*5.),3.))*(flip<0.?.4:1.)*(.8+.7*a.w);gl_PointSize=px*(34.+a.w*60.)/z*(flip<0.?1.3:1.);}`,
  "varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(1.,.62,.26),vec3(1.,.93,.8),exp(-d*7.))*(exp(-d*d*22.)+exp(-d*4.5)*.28*(1.-d))*step(d,1.)*v,1.);}");
  if (!scene || !dust) { box.remove(); return null; }
  const quad = gl.createBuffer(), cloud = gl.createBuffer(), N = 64; gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, cloud); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(N * 4).map(Math.random), gl.STATIC_DRAW);
  const tex = [0, 1].map((i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
  let has = "", size = [2000, 1125], struck = 0, slow = 0, old = 0, count = 0, steps = innerWidth < 800 ? 7 : 11, off = false;
  const stop = () => { off = true; box.classList.remove("on"); };
  async function load() {
    const src = img.currentSrc; if (!src || src === has) return; has = src; const tall = src.includes("tall");
    try {
      const got = await Promise.all([src, new URL(`img/lake-far${tall ? "-tall" : ""}.webp`, document.baseURI)].map(async (u) => { const r = await fetch(u); if (!r.ok) throw r.status; return createImageBitmap(await r.blob()); }));
      if (has !== src) return; got.forEach((g, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, g); }); size = [got[0].width, got[0].height]; box.classList.add("on");
    } catch { stop(); }
  }
  img.addEventListener("load", load); if (img.complete) load(); box.addEventListener("webglcontextlost", stop);
  const draw = (time) => {
    if (off || !box.classList.contains("on")) return;
    // a phone or laptop that can't keep up gets less fog, then the still picture
    const dt = time - old; old = time; if (dt < 200 && !new URLSearchParams(location.search).has("keep")) { slow += dt; if (++count === 60) { const mean = slow / 60; slow = count = 0; if (mean > 34) { if (steps > 5) steps = 5; else return stop(); } } }
    const cw = box.clientWidth, ch = box.clientHeight, s = Math.min(devicePixelRatio || 1, 1.5, size[0] / cw), w = cw * s | 0, h = ch * s | 0; if (box.width !== w || box.height !== h) { box.width = w; box.height = h; } gl.viewport(0, 0, w, h);
    const ca = cw / ch, ia = size[0] / size[1], posY = innerWidth <= 900 || innerWidth <= innerHeight ? .5 : .62, fit = ca > ia ? [0, (1 - ia / ca) * posY, 1, ia / ca] : [(1 - ca / ia) * .5, 0, ca / ia, 1], tall = ia < 1, k = tall ? [36 / 62 * ia, 36 / 62] : [.72, .72 / ia], t = time / 1000 % 3600, ring = struck ? (time - struck) / 1000 : 0;
    const set = (P) => { gl.useProgram(P.p); gl.uniform4f(P.u("fit"), ...fit); gl.uniform2f(P.u("k"), ...k); gl.uniform1f(P.u("t"), t); };
    gl.disable(gl.BLEND); set(scene); gl.uniform1i(scene.u("pic"), 0); gl.uniform1i(scene.u("far"), 1); gl.uniform1f(scene.u("ring"), ring < 9 ? ring : 0); gl.uniform1i(scene.u("steps"), steps); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(scene.a); gl.vertexAttribPointer(scene.a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); set(dust); gl.uniform1f(dust.u("px"), s * ch / 420); gl.bindBuffer(gl.ARRAY_BUFFER, cloud); gl.enableVertexAttribArray(dust.a); gl.vertexAttribPointer(dust.a, 4, gl.FLOAT, false, 0, 0); for (const flip of [-1, 1]) { gl.uniform1f(dust.u("flip"), flip); gl.drawArrays(gl.POINTS, 0, N); }
  };
  return { draw, strike: () => { struck = performance.now(); } };
}
