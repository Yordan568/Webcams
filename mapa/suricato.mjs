// El suricato en 3D: mallas propias (carpeta suricato, comprimidas) y dibujo con WebGL2, sin librerías. El modelo se hizo con modelo3d.py
// Suricato en 3D: malla propia, con pelo por capas, ropa y movimiento. Un solo contexto para todos los sitios
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 p; layout(location=1) in vec4 n; layout(location=2) in vec4 c; layout(location=3) in vec4 g; layout(location=4) in vec4 m; layout(location=5) in vec4 w;
uniform mat4 M; uniform mat3 R; uniform vec3 cuello, rabo, pecho, cab, col, vel, prenda; uniform vec3 cara, caraH, caraU, homA, homB; uniform vec2 brazos; uniform vec3 tira; uniform float boca, guino, tapado, baja, capa, largo, t, aire;
out vec3 N, P, C, S; out vec4 K; out vec3 E; out vec3 B; out vec3 Q; uniform float brisa;
mat3 gx(float a){float s=sin(a),c=cos(a);return mat3(1,0,0,0,c,s,0,-s,c);} mat3 gy(float a){float s=sin(a),c=cos(a);return mat3(c,0,-s,0,1,0,s,0,c);} mat3 gz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0,-s,c,0,0,0,1);}
float sin1(float x){ return (x<0.?x*127.+256.:x*127.)/255.; }
void gira(inout vec3 q, inout vec3 k, vec3 o, vec3 a){ mat3 r=gy(a.y)*gz(a.z)*gx(a.x); q=o+r*(q-o); k=r*k; }
void main(){
  vec3 q=p.xyz*32767./16000., k=normalize(n.xyz); P=q; C=c.rgb; S=vec3(sin1(n.w),sin1(g.w),c.a);
  float vest=max(m.x*prenda.x,max(m.y*prenda.y,m.z*prenda.z)), pelo=c.a*(1.-smoothstep(.35,.55,vest))*(1.-tapado*m.w); K=vec4(m.xyz*prenda,pelo);
  vec3 h=vec3(0); if(capa>0.){ float l=largo*pelo; h=k*l*capa+(g.xyz*.95+vec3(aire*.35,-.22,0))*l*capa*capa; }
  q+=h+k*.005*step(.45,vest);
  vec3 dc=p.xyz*32767./16000.-cara; float cf=dot(dc,caraH), cy=dot(dc,caraU), linea=-.036-.18*(cf-.09), jw=w.x>.5&&S.y<.01?smoothstep(.040,.07,cf)*smoothstep(linea+.004,linea-.011,cy):0.; B=vec3(jw*w.x,0,0);
  if(boca>0.&&jw>0.){ vec3 lado=cross(caraU,caraH), o=cara+caraH*.035-caraU*.03, r=q-o; float a=jw*boca*.62, sn=sin(a), cs=cos(a), rf=dot(r,caraH), ru=dot(r,caraU); q=o+lado*dot(r,lado)+caraH*(rf*cs+ru*sn)+caraU*(ru*cs-rf*sn); }
  float lat=dot(dc,cross(caraH,caraU)); if(w.x>.99&&c.a<.01&&length(vec3(cf-.0705,cy-.020,abs(lat)-.049))<.024) B=vec3(0,1,cy);
  if(w.w>.02&&abs(brazos.x)+abs(brazos.y)>.001){ bool esA=dot(q-(homA+homB)*.5,homA-homB)>0.; vec3 o=esA?homA:homB; gira(q,k,o,vec3(0,0,(esA?-brazos.x:brazos.y)*w.w*smoothstep(.0,.13,distance(q,o)))); }
  gira(q,k,rabo,col*w.y*w.y*1.5); gira(q,k,pecho,vel*w.w); q+=tira*w.w; gira(q,k,cuello,cab*w.x);
  Q=vec3(0,0,-1); if(w.w>.99&&m.w>.99&&abs(S.y-.3)<.02){ Q=vec3((m.x*65280.+m.y*255.)/65535.,(c.r*65280.+c.g*255.)/65535.,c.b); float bo=Q.y*Q.y, lados=1.-pow(abs(Q.x*2.-1.),3.);
    q+=vec3(-.28,-.05,-.95)*aire*(.030*sin(t*1.9)*sin(Q.y*3.14)*lados + bo*.013*sin(t*17.-Q.y*7.+Q.x*21.) + bo*.008*sin(t*11.+Q.x*37.)); }
  q.y-=baja*w.z; N=R*k; E=R*q; gl_Position=M*vec4(q,1);
}`, FS = `#version 300 es
precision highp float;
in vec3 N,P,C,S,E; in vec4 K; in vec3 B; in vec3 Q; uniform sampler2D tela; uniform float fino, mojado; out vec4 o; uniform float boca, guino, foco, capa, capas; uniform vec3 sol, luz, cielo, mar, ojo;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ru(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec3 n=normalize(N), c=pow(C,vec3(2.2)), v=normalize(ojo-E); float ao=S.x, br=S.y, pelo=K.w, alfa=1.;
  if(capa>0.){ if(pelo<.03) discard; float r=ru(P*fino)*.8+.2*ru(P*fino*.45); if(r<.24+capa*.47) discard; }
  float mancha=ru(P*34.)*.4+ru(P*fino*.8)*.6; if(pelo>.05) c*=.76+.48*mancha;
  float agua=pelo>.05?mojado*smoothstep(.20,.02,P.y+.05*mancha):0.; c*=1.-.45*agua;
  if(pelo>.05) c*=mix(.62,1.18,capa);
  if(Q.z>-.5){ vec4 z=texture(tela,vec2(Q.x,Q.z>.5?.5-Q.y*.5:.5+Q.y*.5)); c=pow(z.rgb,vec3(2.2)); alfa=z.a; br=.22; }
  if(K.x>.45){ float f=smoothstep(.46,.52,abs(P.y-.415)*-14.+1.); c=mix(vec3(.012,.022,.036),vec3(.02,.30,.31),f); br=.10+.10*ru(P*60.); }
  if(K.z>.45){ c=vec3(.88,.47,.03); if(K.z<.62) c=vec3(.95,.72,.25); br=.34; }
  if(K.y>.45){ vec3 z=P*vec3(17,17,17)+3.; float f=ru(z); c=mix(vec3(.80,.10,.06),vec3(1.,.80,.42),smoothstep(.60,.64,f)); if(K.y<.60) c=vec3(1.,.88,.7); br=.05; }
  if(boca>.12&&B.x>.10&&B.x<.93){ if(capa>0.) discard; c=B.x>.62?vec3(.62,.16,.17):vec3(.10,.015,.02); br=.25; }
  if(B.y>.5&&B.z>.041-guino*.046){ c=vec3(.10,.05,.03); br=.02; }
  float d=dot(n,sol), w=pelo>.05?.35:.12, dif=max(0.,(d+w)/(1.+w)); vec3 amb=mix(mar,cielo,n.y*.5+.5);
  vec3 x=c*(luz*dif*mix(.55,1.,ao)+amb*ao);
  if(Q.z>-.5) x+=c*luz*max(0.,-d)*.55+c*cielo*.25; float fr=pow(1.-max(0.,dot(n,v)),3.); x+=(pelo>.05?c*1.5+.04:vec3(.12+br*.5))*fr*(luz*max(0.,.35+.65*d)*.55+cielo*.45)*ao;
  vec3 h=normalize(sol+v); x+=agua*luz*.8*pow(max(0.,dot(n,h)),30.); if(pelo>.05) x+=c*luz*.30*pow(max(0.,dot(n,h)),9.)*capa; x+=br*luz*pow(max(0.,dot(n,h)),mix(24.,190.,br))*mix(.5,1.6,br)*step(0.,d);
  if(foco>0.&&abs(br-.8)<.02) x+=vec3(6.,5.4,4.)*foco; x=x/(1.+x*.28); o=vec4(pow(x,vec3(1./2.2))*alfa,alfa);
}`;
const PRENDAS = ["gorro", "gafas", "linterna", "gorra", "pescador", "lana", "collar", "fiesta", "corona"], CUBREN = ["gorro", "gorra", "pescador", "lana"];
const NOMBRE = [-1, -1];
const PIV = {"surf": [[-0.011, 0.624, 0.013], [-0.12, 0.25, -0.04], [-0.02, 0.545, 0.01], [0.035, 0.735, 0.015], [0.932, 0.02, 0.361], [-0.019, 1.0, -0.007], [-0.07, 0.549, 0.062], [0.03, 0.541, -0.042]], "wing": [[-0.034, 0.625, 0.013], [-0.132, 0.25, -0.04], [0.334, 0.705, 0.045], [0.017, 0.735, 0.015], [0.865, 0.13, 0.484], [-0.114, 0.991, -0.064], [-0.091, 0.547, 0.062], [0.01, 0.543, -0.042]], "calma": [[-0.23, 0.131, 0.0], [0.18, 0.05, 0.03], [-0.15, 0.125, 0.0], [-0.325, 0.2, 0.03], [0.432, 0.638, 0.638], [-0.874, 0.469, 0.123], [-0.152, 0.095, 0.066], [-0.148, 0.155, -0.066]], "downwind": [[-0.049, 0.625, 0.013], [-0.14, 0.25, -0.04], [-0.054, 0.545, 0.01], [0.005, 0.735, 0.015], [0.932, 0.02, 0.361], [-0.019, 1.0, -0.007], [-0.104, 0.546, 0.062], [-0.004, 0.544, -0.042]]};
// Dónde está la lámpara del frontal en cada postura (media de su malla). Hacia dónde mira: caraH
const LAMPARA = { wing: [.099, .812, .061], surf: [.13, .801, .052], calma: [-.336, .296, .104], downwind: [.1, .801, .052] };
// Lo mismo que hace gira() en la tarjeta gráfica: gy(a.y) · gz(a.z) · gx(a.x)
const girar = ([x, y, z], a) => { let s = Math.sin(a[0]), c = Math.cos(a[0]); [y, z] = [y * c - z * s, y * s + z * c]; s = Math.sin(a[2]); c = Math.cos(a[2]); [x, y] = [x * c - y * s, x * s + y * c]; s = Math.sin(a[1]); c = Math.cos(a[1]); return [x * c + z * s, y, z * c - x * s]; };
// Encuadre de cada postura (u: alto de la imagen en unidades del modelo; ag: dónde queda el agua) y cómo se mueve
export const W3 = {wing:{zoom:.84,centro:[.16,.32,0],giro:-.18,u:2/.84,ag:-.40},downwind:{zoom:.95,centro:[0,.2,0],giro:-.2,u:2/.95,ag:-.40},surf:{zoom:1.064,centro:[0,.52,0],giro:-.25,u:2/1.064,ag:-.02},calma:{zoom:1.064,centro:[.08,.4,0],giro:-.15,u:2/1.064,ag:-.02}};
export const mueve3 = (modo,t,ag,z)=>{const r=Math.sin(t*1.7)+.5*Math.sin(t*2.9),mira=Math.max(0,Math.sin(t*.55)-.55)*2.2;const pp=t%4.3,guino=pp<.22?Math.sin(pp/.22*3.1416):0;return modo==="calma"?{guino,cabeza:[0,.16*Math.sin(t*.6),.05*Math.sin(t*.9)],cola:[0,.35*Math.sin(t*1.3),0],aire:.2}:{guino,cabeza:[.05*r,-.12+.1*Math.sin(t*1.3)-mira*(modo==="wing"?.45:.75),.07*Math.sin(t*1.9)],cola:[0,.32*Math.sin(t*2.6),.16*Math.sin(t*1.9)],tira:modo==="wing"?[.010*r,.020*Math.sin(t*1.3)+z*.035,0]:[0,0,0],vela:modo==="wing"?[.055*r,.04*Math.sin(t*.9),.07*Math.sin(t*1.3)+.03*r+z*.10]:[.10*r,0,.05*Math.sin(t*2.1)],baja:.018+.018*Math.sin(t*1.8)+ag*.075,aire:modo==="wing"?1:.5}};
const mult = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return r; };
export async function crear(base = "./", pivotes = {}) {
  Object.assign(PIV, pivotes); const lienzo = document.createElement("canvas"), gl = lienzo.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!gl) return null;
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); gl.useProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  // La tela de la vela: paneles, costuras, ventana y nombre. Arriba, la cara de dentro; abajo, la de fuera
  { const t = document.createElement("canvas"), x = t.getContext("2d"), W = 2048, A = 512; t.width = W; t.height = A * 2;
    for (const cara of [0, 1]) { x.save(); x.translate(0, cara * A); x.beginPath(); x.rect(0, 0, W, A); x.clip(); const v = f => cara ? f * A : A - f * A;
      x.fillStyle = "#12a39b"; x.fillRect(0, 0, W, A); x.fillStyle = "#0d8f8b"; x.fillRect(W * .36, 0, W * .28, A);
      for (const s of [0, 1]) { const u = f => s ? W - f * W : f * W; x.fillStyle = "#fbf4e2"; x.beginPath(); x.moveTo(u(0), v(0)); x.lineTo(u(.17), v(0)); x.lineTo(u(.22), v(1)); x.lineTo(u(0), v(1)); x.lineTo(u(0), v(0)); x.fill(); x.strokeStyle = "#ffab33"; x.lineWidth = 26; x.beginPath(); x.moveTo(u(.176), v(0)); x.lineTo(u(.226), v(1)); x.stroke(); }
      x.fillStyle = "#0a6b70"; x.fillRect(0, Math.min(v(.95), v(1)), W, A * .05 + 1);
      x.lineWidth = 3; for (const f of [.09, .29, .38, .5, .62, .71, .91]) { const c = (f - .5) * 40; x.strokeStyle = "#06474d88"; x.setLineDash([]); x.beginPath(); x.moveTo(f * W, v(0)); x.quadraticCurveTo(f * W + c * .4, v(.5), f * W + c, v(1)); x.stroke(); x.strokeStyle = "#ffffff50"; x.setLineDash([9, 7]); x.beginPath(); x.moveTo(f * W + 6, v(0)); x.quadraticCurveTo(f * W + 6 + c * .4, v(.5), f * W + 6 + c, v(1)); x.stroke(); }
      x.setLineDash([]); for (const s of [.405, .53]) { const y = Math.min(v(.60), v(.86)), h = A * .26, w = W * .065; x.beginPath(); x.roundRect(s * W, y, w, h, 26); x.save(); x.clip(); x.clearRect(s * W, y, w, h); x.fillStyle = "#d8f2f24a"; x.fillRect(s * W, y, w, h); x.restore(); x.lineWidth = 9; x.strokeStyle = "#0a5b60"; x.stroke(); }
      // El nombre, legible por las dos caras
      for (const f of [.30, .72]) { x.save(); x.translate(f * W, v(.42)); x.scale(cara ? NOMBRE[1] : NOMBRE[0], 1); x.font = "italic 800 104px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fbf4e2"; if ((f < .5) === (NOMBRE[cara] > 0)) x.fillText("SURI", 0, 0); else x.fillText("CAST", 0, 0); x.restore(); }
      x.restore(); }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  const mallas = {}, traer = n => mallas[n] ??= fetch(base + "suricato/" + n + ".gz").then(r => { if (!r.ok) throw Error(n); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }).then(b => {
    const [nv, ni, np] = new Uint32Array(b, 0, 4), va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(b, 16, nv * 28), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(b, 16 + nv * 28, ni * 2), gl.STATIC_DRAW);
    // n y su sombra propia (n.w) van juntas: normal con signo, sombra sin signo
    [[0, 4, gl.SHORT, 0], [2, 4, gl.UNSIGNED_BYTE, 12], [4, 4, gl.UNSIGNED_BYTE, 20], [5, 4, gl.UNSIGNED_BYTE, 24], [1, 4, gl.BYTE, 8], [3, 4, gl.BYTE, 16]].forEach(([l, k, t, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, t, true, 28, o); });
    return mallas[n] = { va, ni, np };
  });
  const listo = (pose, ropa = []) => Promise.all([pose, ...PRENDAS.filter(x => ropa.includes(x)).map(x => pose + "-" + x)].map(n => Promise.resolve(traer(n)).catch(e => { delete mallas[n]; throw e; })));
  function pintar(o) {   // o: destino (canvas 2D), pose, ropa, giro, alza, zoom, centro, t, mueve, luz…
    if (api.perdido) return false; const { pose, ropa = [], t = 0 } = o, cosas = [pose, ...PRENDAS.filter(x => ropa.includes(x)).map(x => pose + "-" + x)].map(n => mallas[n]); if (cosas.some(m => !m?.va)) return false;
    const W = o.destino.width, H = o.destino.height; if (lienzo.width < W || lienzo.height < H) { lienzo.width = Math.max(W, lienzo.width); lienzo.height = Math.max(H, lienzo.height); }
    gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const a = o.giro || 0, b = o.alza || 0, q = o.vuelco || 0, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cq = Math.cos(q), sq = Math.sin(q);
    // R = mirada (alza) · giro · vuelco sobre z
    const G = [[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], A = [[1, 0, 0], [0, cb, -sb], [0, sb, cb]], Q = [[cq, -sq, 0], [sq, cq, 0], [0, 0, 1]], por = (x, y) => x.map(f => [0, 1, 2].map(j => f[0] * y[0][j] + f[1] * y[1][j] + f[2] * y[2][j])), R = por(A, por(G, Q));
    const [cx, cy, cz] = o.centro || [0, .4, 0], D = 5, z = (o.zoom || 1) * D, asp = W / H, V = new Float32Array([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, ...[0, 1, 2].map(i => -(R[i][0] * cx + R[i][1] * cy + R[i][2] * cz) - (i === 2 ? D : 0)), 1]);
    const n = D - 2, f = D + 2, Pm = new Float32Array([z / asp, 0, 0, 0, 0, z, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
    gl.useProgram(p); const MV = mult(Pm, V); gl.uniformMatrix4fv(u.M, false, MV); gl.uniformMatrix3fv(u.R, false, R[0].map((_, j) => R.map(r => r[j])).flat());
    const pv = PIV[pose]; gl.uniform3fv(u.cuello, pv[0]); gl.uniform3fv(u.rabo, pv[1]); gl.uniform3fv(u.pecho, pv[2]); ["cara", "caraH", "caraU", "homA", "homB"].forEach((n, i) => gl.uniform3fv(u[n], pv[3 + i]));
    const m = o.mueve || {}; gl.uniform3fv(u.cab, m.cabeza || [0, 0, 0]); gl.uniform3fv(u.col, m.cola || [0, 0, 0]); gl.uniform3fv(u.vel, m.vela || [0, 0, 0]); gl.uniform1f(u.baja, m.baja || 0); gl.uniform1f(u.t, t); gl.uniform1f(u.fino, Math.max(150, Math.min(520, H * z / D * .5 * .8))); gl.uniform1f(u.mojado, o.mojado ?? (pose === "calma" ? 0 : 1)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2fv(u.brazos, m.brazos || [0, 0]); gl.uniform3fv(u.tira, m.tira || [0, 0, 0]); gl.uniform1f(u.boca, m.boca || 0); gl.uniform1f(u.guino, m.guino || 0); gl.uniform1f(u.foco, ropa.includes("linterna") ? 1 : 0); gl.uniform1f(u.aire, m.aire || 0);
    gl.uniform1f(u.tapado, ropa.some(x => CUBREN.includes(x)) ? 1 : 0); gl.uniform3f(u.prenda, +ropa.includes("neopreno"), +ropa.includes("bañador"), +ropa.includes("chubasquero"));
    // En qué punto de la imagen cae la lámpara (de 0 a 1) y a dónde apunta: la página le pone el resplandor
    if (ropa.includes("linterna")) { const cab = m.cabeza || [0, 0, 0], l = girar(LAMPARA[pose].map((v, i) => v - pv[0][i]), cab).map((v, i) => v + pv[0][i] - (i === 1 ? m.baja || 0 : 0)), h = girar(pv[4], cab), ve = q => { const e = [0, 1, 3].map(i => MV[i] * q[0] + MV[4 + i] * q[1] + MV[8 + i] * q[2] + MV[12 + i]); return [(e[0] / e[2] + 1) / 2, (1 - e[1] / e[2]) / 2]; }; api.foco = [ve(l), ve(l.map((v, i) => v + h[i] * .5))]; }
    const s = o.sol || [-.45, .62, .64], ls = Math.hypot(...s); gl.uniform3fv(u.sol, s.map(x => x / ls)); gl.uniform3fv(u.luz, o.luz || [1.95, 1.72, 1.4]); gl.uniform3fv(u.cielo, o.cielo || [.40, .52, .66]); gl.uniform3fv(u.mar, o.mar || [.16, .26, .30]); gl.uniform3f(u.ojo, 0, 0, D);
    gl.uniform1f(u.largo, o.pelo ?? .018); const capas = (o.pelo ?? 1) > 0 ? Math.round((o.capas || 16) * api.calidad) : 0;
    for (let i = 0; i <= capas; i++) { gl.uniform1f(u.capa, i / (capas || 1)); for (const c of cosas) { const k = i ? c.np : c.ni; if (k) { gl.bindVertexArray(c.va); gl.drawElements(gl.TRIANGLES, k, gl.UNSIGNED_SHORT, 0); } } }
    const x = o.destino.getContext("2d"); x.clearRect(0, 0, W, H); x.drawImage(lienzo, 0, lienzo.height - H, W, H, 0, 0, W, H); return true;
  }
  lienzo.addEventListener("webglcontextlost", () => { api.perdido = true; }); const api = { W3, mueve3, listo, pintar, PIV, calidad: 1 }; return api;
}
