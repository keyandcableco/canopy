(async () => {
  // Put on view.html by shoot.mjs --do. Compiles two more versions of the game's own lens shader beside the one that is there: an analogue link and a digital one. Changes no file.
  const S = window.STAGE, { lensFS } = await import('/js/render/post.js'), { FULL_VS: vs } = await import('/js/render/glsl.js'), g = S.g;
  const A1 = lensFS.indexOf('if (st > .001) {'), E1 = lensFS.indexOf('vec2 q = (uv * 2. - 1.)'), A2 = lensFS.lastIndexOf('if (st > .001) {'), E2 = lensFS.lastIndexOf('o = vec4(c, 1.);'); if (Math.min(A1, E1, A2, E2) < 0 || A1 === A2) throw new Error('the lens shader has another shape now');
  const make = (a, b) => lensFS.slice(0, A1) + a + '\n  ' + lensFS.slice(E1, A2) + b + '\n  ' + lensFS.slice(E2);
  // FM video over the air: st = 0 at 20 dB left, 1 at 0 dB. First a few sparks along the lines, then the colour goes, then lines slip sideways, at the end the picture tears and rolls
  const analogue = make(`if (st > .001) { float ln = floor(uv.y * 480.), T = floor(seed * 60.), slip = smoothstep(.62, 1., st);
      float wob = (h2(vec2(floor(ln / 7.), T)) - .5) * .5 + (h2(vec2(ln, T + 3.)) - .5) * .5; uv.x += wob * slip * slip * .045 + slip * .03 * exp(-uv.y * 0. - (1. - uv.y) * 9.) * sin(seed * 9.);
      uv.y = fract(uv.y + step(.93, st) * step(.55, h2(vec2(floor(seed * 3.), 5.))) * fract(seed * 1.7) * .6); uv.x = clamp(uv.x, 0., 1.); }`,
  `if (st > .001) { float T = floor(seed * 60.); vec2 cell = vec2(floor(uv.y * 480.), 0.); float n = 0.;
      for (int k = 0; k < 3; k++) { float K = float(k), len = mix(9., 34., h2(vec2(K, 2.))), x = floor((gl_FragCoord.x / uOut.x * 720. + h2(vec2(cell.x, T + K)) * 97.) / len), r = h2(vec2(x + K * 31., cell.x * 1.3 + T * 2.1 + K)), dens = pow(st, 3.) * .33; float in_ = fract((gl_FragCoord.x / uOut.x * 720. + h2(vec2(cell.x, T + K)) * 97.) / len); n += step(1. - dens, r) * (1. - in_) * (h2(vec2(x, cell.x + K)) > .42 ? 1. : -.8); }
      float grain = h2(vec2(floor(gl_FragCoord.x / uOut.x * 720.), cell.x) + T * 3.3) - .5, grey = smoothstep(.45, .8, st); vec3 hue = vec3(h2(vec2(floor(cell.x / 3.), T)) - .5, 0., h2(vec2(floor(cell.x / 3.), T + 8.)) - .5);
      c = mix(c, vec3(lum(c)), grey); c += hue * .16 * smoothstep(.3, .55, st) * (1. - grey); c = mix(c, vec3(.42), smoothstep(.75, 1.05, st) * .45); c += grain * (.05 * st + .5 * pow(st, 4.)) + n * .75; c = clamp(c, 0., 1.); }`);
  // a digital link: it stays clean, then the picture gets coarser block by block, and some blocks are left behind
  const digital = make(`float blk = 0.; if (st > .001) { vec2 B = vec2(80., 45.), k = floor(uv * B); float r = h2(k + floor(seed * 9.)), hard = smoothstep(.35, 1., st); blk = step(1. - hard * 1.1, r + .25 * h2(floor(k / 6.) + floor(seed * 5.)));
      vec2 f = mix(vec2(4.), vec2(1.5), hard); vec2 fine = (k + (floor(fract(uv * B) * f) + .5) / f) / B; if (blk > .5) uv = fine; float gone = step(1.02 - hard * hard * .5, h2(vec2(floor(uv.y * 11.), floor(seed * 6.)))); uv.x = mix(uv.x, floor(uv.x * 14.) / 14. + .02, gone); uv = clamp(uv, 0., 1.); }`,
  `if (st > .001) { float hard = smoothstep(.35, 1., st); c = mix(c, floor(c * 14. + .5) / 14., hard * .7); }`);
  const old = S.p.lens, P = { old, analogue: g.program('lens analogue', vs, analogue), digital: g.program('lens digital', vs, digital) }; await g.ready();
  let tick = 0;
  window.LINK = async (kind, st) => { S.p.lens = P[kind]; S.lens({ fpv: 1, blur: 0.6, noise: 0.55, static: st }); tick += 0.37; for (let i = 0; i < 3; i++) S.render(1 / 60, 12 + tick + i / 60); return true; };
  // what one lens pass costs, by the card's own clock if the stage has it
  window.LENSMS = async () => { const o = {}; for (const [k, st] of [['old', 0], ['old', 0.6], ['analogue', 0.6], ['digital', 0.6]]) { S.p.lens = P[k]; S.lens({ fpv: 1, blur: 0.6, noise: 0.55, static: st }); const p = await S.profile(30); o[k + ' ' + st] = p.lens ?? p; } return o; };
  return true;
})()
