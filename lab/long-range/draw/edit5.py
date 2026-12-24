p='proto.js'; s=open(p).read()
def r(a,b,n=1):
    global s
    assert s.count(a)>=1,(a[:90]); s=s.replace(a,b) if n==0 else s.replace(a,b,n)
r("ivec2 v = ivec2(min(floor(vF.xy + j), vec2(${V - 1}.)))","ivec2 v = ivec2(clamp(floor(vF.xy + .5 + (j - .5) * .16), vec2(0.), vec2(${V - 1}.)))")
r("mix(vec3(.60, .78, .80), vec3(1.45, 1.22, .72), t) * mix(.70, 1.25, n2.r); if (t > .93) col = vec3(lum(col)) * vec3(2.2, 1.2, .7);","mix(vec3(.72, .84, .84), vec3(1.42, 1.22, .74), t) * mix(.80, 1.25, n2.r); if (t > .965) col = mix(col, vec3(lum(col)) * vec3(1.9, 1.15, .7), .6);")
r("n = normalize(ln * .8 + sp)","n = normalize(ln * 1.5 + sp * .8)")
r("* mix(.45, 1.1, b.w / max(a.a, .2))","* mix(.30, 1.1, b.w / max(a.a, .2))")
r("x * .00042 + vec2(.31, .07)","x * .00042 + vec2(.02, .33)",0)
r("low = clamp(sp.y * 1.1 + .25, .12, 1.)","low = clamp(sp.y * 1.25 + .15, .06, 1.)")
open(p,'w').write(s)
t=open('proto.sh').read()
t=t.replace("if [ -n","A+=(--eval \"(async () => { const C = STAGE.camera, r = Math.PI / 180; for (let i = 0; i < 70; i++) { const k = i * 25 / 60; C.position.set(20 - k * Math.sin(20 * r), JUNGLE.height(4, 30) + 47 + 5 * Math.sin(i * .03), 40 - k * Math.cos(20 * r)); C.rotation.set(-.06, 20 * r, .12 * Math.sin(i * .05)); STAGE.render(1 / 60, 12 + i / 60); await LR.raf(); } })()\" $O/47_at25.jpg)\nif [ -n",1).replace("$O/110_side.jpg\n","$O/110_side.jpg $O/47_at25.jpg\n")
open('proto.sh','w').write(t)
