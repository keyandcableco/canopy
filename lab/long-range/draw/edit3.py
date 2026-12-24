p='proto.js'; s=open(p).read()
def r(a,b,n=1):
    global s
    assert s.count(a)>=1,(a[:90]); s=s.replace(a,b) if n==0 else s.replace(a,b,n)
i=s.index("  const farVS ="); j=s.index("  // ---- 4.")
s=s[:i]+r'''  const hAtSrc = `${EMERGE} float hAt(vec2 x, float l) { return textureLod(tFarH, (x + ${E}.) / ${2 * E}., l).r + emerge(x); }`;
  // the rings: everything dear worked out once per texel of three square maps round the player (in the game: a strip at a time as he moves)
  const ringFS = FRAME + TOOLS + `uniform sampler2D tFarH, tNoise; in vec2 vUV; uniform vec4 uR; layout(location = 0) out vec4 o0; layout(location = 1) out float o1; ${HILLS} ${hAtSrc}
    float cl(vec2 q) { return texture(tNoise, q).r * .46 + texture(tNoise, q * 2.3 + .17).g * .26 + texture(tNoise, q * 5.1 + .4).b * .17 + texture(tNoise, q * 11.7).a * .11; }
    void main() { vec2 x = uR.xy + (vUV * 2. - 1.) * uR.z; float e = max(.35, uR.w * .75), l = max(0., log2(e / .2344)), h = hAt(x, l);
      vec2 gr = vec2(hAt(x + vec2(e, 0.), l) - hAt(x - vec2(e, 0.), l), hAt(x + vec2(0., e), l) - hAt(x - vec2(0., e), l)) / (2. * e); float E2 = 12.; vec2 hg = vec2(hills(x + vec2(E2, 0.)) - hills(x - vec2(E2, 0.)), hills(x + vec2(0., E2)) - hills(x - vec2(0., E2))) / (2. * E2);
      vec3 n = normalize(vec3(-clamp(gr, -2.5, 2.5) - hg, 1.)).xzy; float ao = clamp(.60 + (h - hAt(x, 6.)) * .085, .08, 1.) * clamp(.85 + (h - hAt(x, 4.)) * .30, .25, 1.15), vis = 1.;
      for (int i = 1; i <= 14; i++) { float t = float(i * i) * .14 + .7 * float(i); vis = min(vis, smoothstep(-1.4, 1.0, h + t * uSun.y + .6 - hAt(x + uSun.xz * t, max(l, .6)))); }
      vis *= mix(.35, 1., smoothstep(.1, .6, ao)) * mix(.16, 1., smoothstep(.40, .56, cl(x * .00042 + vec2(.31, .07)))); o0 = vec4(n.xz * .5 + .5, min(ao, 1.), vis); o1 = h - .3 + hills(x); }`;
  const farVS = FRAME + `uniform sampler2D tRingH; uniform vec4 uL, uR; out vec3 vP; const int N = 257; void main() { ivec2 k = ivec2(gl_VertexID % N, gl_VertexID / N); vec2 x = uL.xy + vec2(k) * uL.z; vP = vec3(x.x, textureLod(tRingH, (x - uR.xy) / uR.z * .5 + .5, max(0., log2(uL.z / uR.w) - .5)).r, x.y); gl_Position = uVP * vec4(vP, 1.); }`;
  const farFS = FRAME + TOOLS + FG.OUT + `in vec3 vP; uniform sampler2D tRing, tFarA, tFarN, tNoise; uniform vec4 uL, uHole, uR;
    void main() { vec2 x = vP.xz; float d = distance(vP, uCam.xyz); vec2 q = abs(x - uHole.xy); if (max(q.x, q.y) < uHole.z) discard; if (d < 126. && smoothstep(104., 126., d) < ignT(gl_FragCoord.xy)) discard;
      vec4 R = texture(tRing, (x - uR.xy) / uR.z * .5 + .5); vec2 g = R.xy * 2. - 1.; float up = sqrt(max(.02, 1. - dot(g, g))), side = smoothstep(.80, .50, up);
      // the leaf carpet seen from above lies on top; on the steep sides of the crowns the same carpet is hung up, so nothing is drawn out into curtains
      vec2 uv = (x + ${E}.) / ${2 * E}., us = vec2(abs(g.x) > abs(g.y) ? x.y : x.x, vP.y + 40.) / ${2 * E}. + .37; vec2 dx = dFdx(uv), dy = dFdy(uv), sx = vec2(length(dFdx(vP)), 0.) / ${2 * E}., sy = vec2(0., length(dFdy(vP))) / ${2 * E}.;
      vec4 a = mix(textureGrad(tFarA, uv, dx, dy), textureGrad(tFarA, us, sx, sy), side), b = mix(textureGrad(tFarN, uv, dx, dy), textureGrad(tFarN, us, sx, sy), side); vec3 c = a.rgb / max(a.a, .03); c *= c; vec2 ln = (b.xy * 2. - 1.) / max(a.a, .1) * (mod(floor(uv), 2.) * -2. + 1.);
      vec3 n = normalize(vec3(g.x, up, g.y) + vec3(ln.x, 0., ln.y) * .8 + 1e-4);
      vec4 n1 = texture(tNoise, x * .0137), n2 = texture(tNoise, x * .0041 + .3); c *= mix(vec3(.66, .80, .84), vec3(1.42, 1.20, .70), smoothstep(.25, .8, n1.g)) * mix(.68, 1.28, n2.r); c = mix(c, vec3(lum(c)) * vec3(1.9, 1.05, .62), smoothstep(.80, .90, n1.a) * .5); c *= mix(.55, 1.12, smoothstep(.25, .9, a.a));
      put(c, R.b * mix(.5, 1., smoothstep(.3, .85, a.a)), n, d > 128. ? R.a : .8, .67); }`;
'''+s[j:]
r("cloudShade(p.xz) * (alb","(alb")
r("vec2(.0068, .05), HIGH = vec2(.00135, .0058)","vec2(.0070, .062), HIGH = vec2(.00100, .0050)")
r("exp(-airDepth(eye, q) * 1.5)","exp(-airDepth(eye, q))"); r("vec3(.030, .040, .024)","vec3(.022, .030, .018)")
r("const pFar = g.program('far', farVS, farFS)","const pRing = g.program('ring', FULL_VS, ringFS), pFar = g.program('far', farVS, farFS)")
r("const N = 512, Q = 32","const N = 256, Q = 32")
r("  L.farTris = 0; const drawFar","""  const rings = [[200, 1024], [820, 1024], [5400, 1024]].map(([half, n]) => { const c = g.texture(n, n, 'rgba8', { levels: 11, aniso: 4 }), h = g.texture(n, n, 'r32f', { levels: 11 }); return { half, n, c, h, f: g.target([c, h]) }; });
  L.ring = (x, z) => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); for (const r of rings) { r.x = x; r.z = z; g.bind(r.f, r.n, r.n); g.use(pRing); g.tex('tFarH', tH); g.tex('tNoise', A.noise); g.f4('uR', x, z, r.half, 2 * r.half / r.n); g.full(); for (const t of [r.c, r.h]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.generateMipmap(gl.TEXTURE_2D); } } };
  { S.writeFrame(0, 12); const Qy = gl.createQuery(); gl.beginQuery(g.timer.TIME_ELAPSED_EXT, Qy); L.ring(4, 30); gl.endQuery(g.timer.TIME_ELAPSED_EXT); gl.flush(); for (let i = 0; i < 100 && !gl.getQueryParameter(Qy, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise(r => setTimeout(r, 10)); L.ringMs = gl.getQueryParameter(Qy, gl.QUERY_RESULT) / 1e6; }
  L.farTris = 0; const drawFar""")
r("g.use(pFar); g.tex('tFarH', tH); g.tex","g.use(pFar); g.tex")
r("const sp = .625 * 2 ** lv","const sp = 1.25 * 2 ** lv, R = rings[lv < 1 ? 0 : lv < 3 ? 1 : 2]")
r("g.f4('uL', ox, oz, sp, N);","g.tex('tRing', R.c); g.tex('tRingH', R.h); g.f4('uR', R.x, R.z, R.half, 2 * R.half / R.n); g.f4('uL', ox, oz, sp, N);")
r("return { bake_ms: L.bakeMs, far_MB: L.farMB };","return { bake_ms: L.bakeMs, far_MB: L.farMB, ring_gpu_ms: +L.ringMs.toFixed(2), ring_MB: +(rings.reduce((a, r) => a + L.bytes(r.c) + L.bytes(r.h), 0) / 1048576).toFixed(1) };")
open(p,'w').write(s)
