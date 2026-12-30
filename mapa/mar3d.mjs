/* El mar en 3D, visto desde el agua. Todo en metros y segundos: x al este, y al norte, z hacia arriba.
   - Las olas son la suma de 14 olas simples (mar de fondo y mar de viento) que dan la altura y el periodo previstos.
   - El horizonte es el real: montes de Terrain Tiles y edificios de Overture / OpenStreetMap, calculado de antemano para cada spot (carpeta horizonte).
   - Brillo del sol y rizado según el viento: Cox y Munk (1954). Espuma: más desde unos 10 nudos (Monahan, 1980), algo realzada para que se vea. */
const RAD = Math.PI / 180, N = 14, G = 9.81, AZ = 4096, FILAS = 15, ANILLOS = 280, GAJOS = 170, RASTRO = 20, HILOS = 1100;

const OLAS = `
uniform vec4 ola[${N}]; uniform vec2 olaF[${N}]; uniform float t;
// Altura y desplazamiento de un punto; "paso" es lo que mide la malla allí: las olas más cortas que eso no se dibujan
vec3 mover(vec2 p, float paso) { vec3 s = vec3(0.); for (int i = 0; i < ${N}; i++) { float L = 6.2832 / length(ola[i].xy), v = smoothstep(L * .5, L * .2, paso); if (v <= 0.) continue; float f = dot(ola[i].xy, p) - ola[i].w * t + olaF[i].x, a = ola[i].z * v; s += vec3(-normalize(ola[i].xy) * sin(f) * a * olaF[i].y, a * cos(f)); } return s; }`;

/* Desde la orilla. s es la distancia mar adentro e y, a lo largo de la playa. El fondo se supone de arena, 0,1 x s^(2/3) (Dean).
   La tabla trae, para cada una de las cinco olas de fondo, su fase y su altura según s: al perder fondo se frenan, se juntan, se enderezan hacia la playa y crecen.
   Rompen cuando su altura pasa del 78 % del fondo. La cresta se afila y el frente se empina a medida que se acercan a ese punto */
const LEJOS = 1500, PASOS = 512, PIE = -17, CUESTA = .085;
const PLAYA = `
uniform sampler2D tabla; uniform vec2 mv, lt; uniform float ky[5], sube;
vec4 fila(int r, float s) { float u = sqrt(clamp(s / ${LEJOS}., 0., 1.)) * ${PASOS - 1}.; int i = min(int(u), ${PASOS - 2}); return mix(texelFetch(tabla, ivec2(i, r), 0), texelFetch(tabla, ivec2(i + 1, r), 0), u - float(i)); }
float arena(float s) { return s < 0. ? min(-s * ${CUESTA}, 1.5 - s * .012) : -.1 * pow(s, .6667); }
// x: altura; y: fase, 0 en la cresta y negativa delante; z: cuánto rompe; w: fondo
vec4 playa(vec2 p) {
  float s = dot(p, mv) + ${PIE}., y = dot(p, lt), s1 = max(s, 5.); vec4 a = fila(0, s1), b = fila(1, s1), c = fila(2, s1); vec2 Z = vec2(0.); float f;
  f = a.x + ky[0] * y + ola[0].w * t + olaF[0].x; Z += a.y * vec2(cos(f), sin(f)); f = a.z + ky[1] * y + ola[1].w * t + olaF[1].x; Z += a.w * vec2(cos(f), sin(f));
  f = b.x + ky[2] * y + ola[2].w * t + olaF[2].x; Z += b.y * vec2(cos(f), sin(f)); f = b.z + ky[3] * y + ola[3].w * t + olaF[3].x; Z += b.w * vec2(cos(f), sin(f)); f = c.x + ky[4] * y + ola[4].w * t + olaF[4].x; Z += c.y * vec2(cos(f), sin(f));
  float cerca = smoothstep(420., 120., s), A = length(Z) * (1. + cerca * (.26 * sin(y * .083) + .16 * sin(y * .21 + 1.))), fi = atan(Z.y, Z.x) + cerca * (.5 * sin(y * .053 + .7) + .3 * sin(y * .131 + 2.)); fi = mod(fi + 3.14159, 6.28318) - 3.14159; float h = c.z, lim = .39 * h, q = A / max(lim, .001), roto = smoothstep(.8, 1.2, q); A = q < .8 ? A : lim * (1. - .2 * exp(-(q - .8) * 5.));
  float e = clamp(A / max(lim, .001), 0., 1.), m = mix(1., 3.6, e * e), g = fi < 0. ? -3.14159 * pow(-fi / 3.14159, mix(1., .6, e * e)) : fi, z = 2. * A * (pow(.5 + .5 * cos(g), m) - .5 * pow(m, -.44));
  if (s < 9.) z = mix(z, .04 + sube * (.5 + .5 * cos(fi - 1.1 + .25 * sin(y * .55) + .18 * sin(y * 1.37))), smoothstep(9., 4.5, s));
  return vec4(z, fi, roto, h);
}
float picada(vec2 p, float paso, float h) { float z = 0.; for (int i = 5; i < ${N}; i++) { float L = 6.2832 / length(ola[i].xy); z += ola[i].z * smoothstep(L * .5, L * .2, paso) * cos(dot(ola[i].xy, p) - ola[i].w * t + olaF[i].x); } return z * pow(clamp(h / 2.4, 0., 1.), .8); }`;

const CIELO = `
uniform vec3 arriba, abajo, sol, colorSol, luna; uniform float noche, cubierto, elMax, hayTierra, discoLuna; uniform sampler2D pano, ruido;
vec4 tierra(vec3 d, float lod) { float el = degrees(asin(clamp(d.z, -1., 1.))); if (hayTierra < .5 || el > elMax || el < -.4) return vec4(0.); return textureLod(pano, vec2(atan(d.x, d.y) / 6.28318, max(el, .01) / elMax), lod); }
vec3 cielo(vec3 d, bool detalle) {
  float h = max(d.z, 0.); vec3 c = mix(abajo, arriba, pow(min(1., h * 1.5), .5)); float s = max(0., dot(d, sol));
  float bajo = clamp(1. - sol.z / .35, 0., 1.) * smoothstep(-.2, -.02, sol.z) * (1. - cubierto * .8);
  c += colorSol * (pow(s, 5.) * .34 * bajo + pow(s, 60.) * .3 + pow(s, 900.) * .5) * (1. - cubierto * .9);
  vec2 q = d.xy / (h + .1); float n = texture(ruido, q * .045 + t * .0004).b * .62 + texture(ruido, q * .13 + .3 + t * .0007).b * .38;
  float nube = smoothstep(.66 - cubierto * .6, .95 - cubierto * .5, n) * smoothstep(0., .16, h) * min(1., .25 + cubierto); vec3 luz = mix(abajo * .9 + .12 * (1. - noche), colorSol * .75 + abajo * .3, .55) * mix(1., .72, cubierto);
  c = mix(c, mix(luz, vec3(.022, .032, .045), noche * .93), nube * .85);
  if (detalle) {
    c += colorSol * smoothstep(.99994, .99998, s) * 5. * (1. - cubierto);
    float m = dot(d, luna); c += vec3(.9, .93, 1.) * discoLuna * (smoothstep(.99992, .99996, m) * 1.1 + pow(max(m, 0.), 700.) * .12) * (1. - nube);
    if (noche > .1) { vec2 g = vec2(atan(d.x, d.y) * 60., asin(d.z) * 60.), i = floor(g), f = fract(g) - .5; float r = fract(sin(dot(i, vec2(12.99, 78.23))) * 43758.5), r2 = fract(r * 91.7); vec2 o = (vec2(r2, fract(r * 57.3)) - .5) * .7; c += vec3(.8, .88, 1.) * step(.8, r) * smoothstep(.07, .0, length(f - o)) * (.25 + r2 * .9) * noche * (1. - nube) * (1. - cubierto) * smoothstep(.02, .2, h); }
  }
  return c;
}
vec3 mirar(vec3 c) { float l = dot(c, vec3(.3, .55, .15)); c = mix(c, 1. - exp(-c * 1.15), smoothstep(.45, 1.1, l)); return pow(max(c, 0.), vec3(1. / 2.2)); }`;

const CABEZA = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";
const FONDO_V = CABEZA + `in vec2 a; out vec2 q; void main() { q = a; gl_Position = vec4(a, .9999, 1.); }`;
const FONDO_F = CABEZA + `in vec2 q; out vec4 sale; uniform mat3 giro; uniform vec2 campo; uniform float t;` + CIELO + `
void main() { vec3 d = normalize(giro * vec3(q.x * campo.x, 1., q.y * campo.y)); vec3 c = cielo(vec3(d.xy, max(d.z, 0.)), true); vec4 s = tierra(d, 0.); s.rgb *= s.rgb; c = c * (1. - s.a) + s.rgb; sale = vec4(mirar(c), 1.); }`;

// El horizonte, dibujado una vez por cada luz: de lo más lejano a lo más cercano
const PANO_F = CABEZA + `precision highp usampler2D; in vec2 q; out vec4 sale; uniform usampler2D filas; uniform float elMax, noche, cubierto, olaM; uniform vec3 arriba, abajo, sol, colorSol;
float fila(int x, int y) { return float(texelFetch(filas, ivec2((x + ${AZ}) % ${AZ}, y), 0).r); }
float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float suave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.), f.x), f.y); }
void main() {
  float x = (q.x * .5 + .5) * ${AZ}., el = (q.y * .5 + .5) * elMax, az = x / ${AZ}. * 6.28318; int i = int(x); vec3 c = vec3(0.); float al = 0., px = elMax / 512.;
  float frente = .5 - .5 * cos(az - atan(sol.x, sol.y)), dia = smoothstep(-.06, .18, sol.z); vec3 amb = mix(arriba, abajo, .55) * .85 + .012, directa = colorSol * dia * (1. - cubierto * .8);
  vec3 bruma = mix(abajo, arriba, .22); float lejos[8]; lejos[0] = 60.; lejos[1] = 22.; lejos[2] = 7.5; lejos[3] = 2.6; lejos[4] = .7;
  for (int k = 0; k < 8; k++) {
    int f = k == 0 ? 4 : k == 1 ? 3 : k == 2 ? 2 : k == 3 ? 7 : k == 4 ? 1 : k == 5 ? 6 : k == 6 ? 0 : 5; bool casa = f >= 5; float alto = fila(i, f) / 200.; if (alto <= 0.) continue;
    if (!casa) { float g = fract(x); alto = mix(alto, fila(i + 1, f) / 200., g); }
    float v = smoothstep(alto + px * .5, alto - px * .5, el); if (v <= 0.) continue; vec3 col; float km;
    if (casa) {
      float id = fila(i, f + 3) / 255., d = max(30., fila(i, f + 6)); km = d / 1000.; vec3 base = id < .34 ? vec3(.62, .56, .46) : id < .6 ? vec3(.7, .67, .6) : id < .8 ? vec3(.52, .4, .3) : vec3(.44, .44, .43); base *= .8 + .35 * fract(id * 17.3);
      float al2 = el * .01745 * d, an = az * d; vec2 u = vec2(an / 3.6, al2 / 3.05), c2 = floor(u), w = fract(u); float cerca = smoothstep(1100., 300., d), hueco = step(.24, w.x) * step(w.x, .78) * step(.3, w.y) * step(w.y, .82) * step(al2, alto * .01745 * d - 1.2);
      float lado = .72 + .5 * fract(id * 7.7); col = base * (amb * .9 + directa * (.12 + .75 * frente * lado)); col *= 1. - hueco * .5 * cerca; col *= 1. - .1 * step(w.y, .12) * cerca;
      float luz = step(.8, azar(c2 + id * 91.)) * mix(.55, hueco, cerca); col += vec3(1., .66, .3) * luz * noche * mix(.55, .95, cerca);
    } else {
      km = lejos[k == 0 ? 0 : k == 1 ? 1 : k == 2 ? 2 : k == 4 ? 3 : 4]; float cuesta = (fila(i + 3, f) - fila(i - 3, f)) / 200. / .53, lado = sin(az - atan(sol.x, sol.y)); float n = suave(vec2(az * 260. / (1. + km * .1), el * 14.)) * .6 + suave(vec2(az * 900., el * 40.)) * .4;
      vec3 base = mix(vec3(.17, .17, .085), vec3(.36, .29, .19), n); if (f == 0 && el < .32) base = mix(base, vec3(.66, .54, .36), .75);
      col = base * (amb + directa * (.15 + .75 * frente) * clamp(1. - cuesta * lado * .8, .45, 1.5)); float pueblo = km < 9. ? .985 : .997; col += vec3(1., .62, .28) * step(pueblo, azar(vec2(i, floor(el / px)))) * noche * step(el, alto * .5) * step(km, 30.) * .8;
    }
    col = mix(col, bruma, (1. - exp(-km / 42.)) * .93); c = mix(c, col, v); al = max(al, v);
  }
  float orilla = fila(i, 14); if (orilla > 1. && orilla < 1500.) { float e = (.25 + olaM * .9) / orilla * 57.3; float b = smoothstep(e, e * .4, el + suave(vec2(az * 400., 1.)) * e * .7); c = mix(c, (amb + directa * .6) * .85, b * step(.12, olaM)); }
  sale = vec4(sqrt(max(c, 0.)) * al, al);
}`;

const AGUA_V = CABEZA + `in vec2 a; out vec2 p; out vec3 w; out float cresta; uniform mat4 M; uniform vec3 ojo; uniform float rumbo, abre; uniform float normaliza; uniform vec2 pie;` + OLAS + `
void main() { float r = .35 * (exp(a.y * 10.75) - .98), g = rumbo + a.x * abre, paso = (r + .35) * max(10.75 / ${ANILLOS}., abre * 2. / ${GAJOS}.); p = vec2(sin(g), cos(g)) * r + pie; vec3 s = mover(p, paso); w = vec3(p, 0.) + s; cresta = s.z * normaliza; gl_Position = M * vec4(w - ojo, 1.); }`;
const ORILLA_V = CABEZA + `in vec2 a; out vec2 p; out vec3 w; out float cresta; uniform mat4 M; uniform vec3 ojo; uniform float rumbo, abre, esArena, normaliza;` + OLAS + PLAYA + `
void main() { float r = a.y < .8 ? 130. * pow(a.y / .8, 1.7) : 130. * exp((a.y - .8) * 25.2), g = rumbo + a.x * abre, paso = max(r * abre * 2. / ${GAJOS}., r < 130. ? .8 : r * .09); p = vec2(sin(g), cos(g)) * r; float s = dot(p, mv) + ${PIE}., z; cresta = 0.; if (esArena > .5) z = arena(s); else { vec4 o = playa(p); z = o.x + picada(p, paso, o.w); cresta = z * normaliza; } w = vec3(p, z); gl_Position = M * vec4(w - ojo, 1.); }`;
const aguaF = orilla => CABEZA + `in vec2 p; in vec3 w; in float cresta; out vec4 sale; uniform vec3 ojo, agua; uniform vec2 aire; uniform float viento, pixel, bio; uniform vec4 rastro[${RASTRO}];` + OLAS + CIELO + (orilla ? PLAYA + 'uniform float esArena;' : '') + `
vec2 rizo(vec2 q, float L, float v) { vec2 e = aire, o = vec2(-aire.y, aire.x); q -= aire * v * t; vec4 n = texture(ruido, vec2(dot(q, e), dot(q, o)) / L); vec2 g = (n.rg - .5) * 2.; return e * g.x + o * g.y; }
void main() {
  vec3 V = ojo - w; float D = length(V); V /= D; float dia = smoothstep(-.12, .3, sol.z); vec3 luzA = mix(arriba, abajo, .4) + colorSol * dia * .35 * (1. - cubierto * .6);
${orilla ? `  float s0 = dot(w.xy, mv) + ${PIE}., suelo = arena(s0), prof = w.z - suelo; vec3 tierraC = vec3(.6, .47, .3) * (.9 + .2 * texture(ruido, mat2(.8, .6, -.6, .8) * w.xy * .113).b) * (.9 + .2 * texture(ruido, mat2(.4, -.92, .92, .4) * w.xy * 1.3).b);
  if (esArena > .5) {
    if (s0 > 6.) discard; float moja = smoothstep(.09, -.01, suelo - .04 - sube), marcas = texture(ruido, vec2(dot(w.xy, lt) * .05, s0 * .22)).b; vec3 na = normalize(vec3((texture(ruido, mat2(.6, .8, -.8, .6) * w.xy * .41).rg - .5) * mix(.4, .04, moja), 1.)); float sombra = .55 + .45 * clamp(dot(na, sol) * 1.3 + .35, 0., 1.);
    vec3 c = tierraC * (luzA * .85 + colorSol * dia * .5 * (1. - cubierto * .8) * sombra) * (.9 + .2 * marcas); vec3 R = reflect(-V, na); R.z = abs(R.z); c = mix(c, c * .5, moja); c = mix(c, cielo(normalize(R), false), moja * (.03 + .75 * pow(1. - max(0., dot(na, V)), 4.)));
    sale = vec4(mirar(c), 1.); return;
  }
  if (prof < 0.) discard;` : ""}
  float huella = D * D * pixel / max(.4, ojo.z), ms = .0025 + .0036 * viento, roto = 0.; vec2 s = vec2(0.);
${orilla ? `  vec4 o0 = playa(w.xy); float dd = .3 + D * .004, hondo = pow(clamp(o0.w / 2.4, 0., 1.), .8); s += mv * clamp((playa(w.xy + mv * dd).x - o0.x) / dd, -1.6, 1.6) + lt * clamp((playa(w.xy + lt * dd).x - o0.x) / dd, -.6, .6);` : ''}
  for (int i = ${orilla ? 5 : 0}; i < ${N}; i++) { float k = length(ola[i].xy), L = 6.2832 / k, v = smoothstep(L * .6, L * .15, huella), f = dot(ola[i].xy, p) - ola[i].w * t + olaF[i].x, ak = ola[i].z${orilla ? ' * hondo' : ''}; s -= ola[i].xy * ak * sin(f) * v; roto += ak * ak * k * k * .5 * (1. - v); }
  float am = sqrt(ms); mat2 g1 = mat2(.82, .57, -.57, .82), g2 = mat2(.93, -.37, .37, .93); vec2 r = rizo(w.xy, 9.3, .9) * .55 * smoothstep(120., 30., D) + transpose(g1) * rizo(g1 * w.xy, 3.1, .55) * .62 * smoothstep(45., 12., D) + rizo(w.xy, 1.13, .3) * .5 * smoothstep(22., 6., D) + transpose(g2) * rizo(g2 * w.xy, 31., 1.6) * .5 * smoothstep(3., 40., D); s += r * am * 1.55;
  float sig = ms * smoothstep(3., 90., D) * .8 + roto + .0009; vec3 n = normalize(vec3(-s, 1.)); float nv = dot(n, V); if (nv < .02) { n = normalize(n + V * (.02 - nv)); nv = .02; }
  float F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sqrt(sig))) / (1. + 22.7 * pow(sig, .75)); vec3 R = reflect(-V, n); R.z = abs(R.z) + sqrt(sig) * .55; R = normalize(R);
  vec3 c = cielo(R, false); vec4 q = tierra(R, 2.6 + sqrt(sig) * 9.); q.rgb *= q.rgb; q *= mix(.4, 1., noche); c = c * (1. - q.a) + q.rgb;
  // El agua: más clara donde la ola es fina y se mira a contraluz
  float fina = clamp(cresta * .5 + .35, 0., 1.), contra = pow(max(0., dot(normalize(vec3(-V.xy, 0.)), normalize(vec3(sol.xy, 0.)))), 2.) * smoothstep(.75, .0, abs(sol.z)) * dia;
  vec3 dentro = agua * luzA * (.75 + .5 * fina) + vec3(.02, .2, .16) * colorSol * fina * fina * (.1 + contra * .7) * dia * (1. - cubierto * .7) * (1. - nv * .5);
${orilla ? `  { float claro = exp(-prof * .55), fondoV = exp(-prof * 1.15 / max(nv, .3)); dentro = mix(dentro, vec3(.03, .27, .27) * luzA + vec3(.02, .16, .13) * colorSol * fina * dia, claro * .75); dentro = mix(dentro, tierraC * luzA * vec3(.62, .85, .8), fondoV); }` : ''}
  c = mix(dentro, c, F);
  { bool deLuna = sol.z < -.03; vec3 L = deLuna ? luna : sol, H = normalize(V + L); if (L.z > -.02) { vec2 z = -H.xy / max(H.z, .02) - s; float s2 = sig + .0016, P = exp(-dot(z, z) / (2. * s2)) / (6.2832 * s2); float f = .02 + .98 * pow(1. - max(0., dot(H, V)), 5.); vec3 cs = deLuna ? vec3(.6, .7, .85) * discoLuna * .05 : colorSol * .55; c += cs * min(12., P * f / (4. * max(.12, nv) * pow(max(H.z, .3), 4.))) * .24 * (1. - cubierto * .93) * smoothstep(-.02, .03, L.z); } }
  // Espuma: borreguillos en las crestas, con más viento, más
  vec4 e1 = texture(ruido, w.xy * .021 - aire * t * .012), e2 = texture(ruido, w.xy * .19), e3 = texture(ruido, w.yx * .83 + .4); float kn = viento * 1.944, cuanta = clamp((kn - 8.) / 20., 0., 1.), crestaV = cresta * .32 + e1.b * .95;
  float filo = 1.36 - sqrt(cuanta) * .74, mancha = smoothstep(filo, filo + .16, crestaV) * step(.001, cuanta), encaje = smoothstep(.38, .78, e2.b * .55 + e3.b * .5 + mancha * .22); float esp = mancha * mix(encaje, .55, smoothstep(30., 160., D));
  vec2 lin = vec2(dot(w.xy, aire), dot(w.xy, vec2(-aire.y, aire.x))); float vetas = smoothstep(.62, .9, texture(ruido, vec2(lin.x * .012, lin.y * .16)).b) * smoothstep(17., 30., kn) * .4 * encaje; esp = max(esp, vetas);
${orilla ? `  float sombraE = 1.;
  { // La que rompe: el rulo blanco en el frente, la estela que deja y el borde de encaje en la arena
    float fi = o0.y, lag = fi < 0. ? fi + 6.2832 : fi, grano = texture(ruido, mat2(.77, .64, -.64, .77) * w.xy * .061).b * .4 + texture(ruido, mat2(.34, -.94, .94, .34) * w.xy * .173).b * .32 + texture(ruido, mat2(.9, .44, -.44, .9) * w.xy * .59).b * .28, rulo = o0.z * smoothstep(-1.05, -.3, fi) * (1. - smoothstep(.15, .95, fi)); rulo *= smoothstep(.16, .56, grano + rulo * .5) * mix(1., .55, smoothstep(9., 2., s0));
    vec2 pg = vec2(dot(w.xy, lt) * .35, fi * 1.1); float bola = texture(ruido, pg * .31).b * .6 + texture(ruido, pg.yx * .9 + .3).b * .4; sombraE = mix(1., .62 + .62 * bola, .85) * mix(1., .8, smoothstep(-.1, -.75, fi) * step(fi, 0.));
    float estela = o0.z * exp(-lag * .5) * smoothstep(.40 + lag * .055, .62 + lag * .05, grano + .06), borde = smoothstep(.16, .0, prof) * smoothstep(12., 3., s0) * smoothstep(.36, .56, grano + .12 * smoothstep(.05, 0., prof)), resto = smoothstep(14., 5., s0) * smoothstep(.5, .72, grano) * .6;
    esp = max(esp * hondo, max(rulo, max(estela * .9, max(borde, resto)))); }` : ''}
  // Lo que toca el dedo: de día, espuma; de noche, el plancton que se enciende
  float toque = 0.; for (int i = 0; i < ${RASTRO}; i++) { vec4 h = rastro[i]; if (h.w <= 0.) continue; vec2 z = w.xy - h.xy; float R2 = h.z * h.z * (1. + (1. - h.w) * 2.2); toque += exp(-dot(z, z) / R2) * h.w * h.w; } toque = min(1.6, toque);
  float m1 = texture(ruido, mat2(.8, .6, -.6, .8) * w.xy * 1.37 + t * .03).b, m2 = texture(ruido, mat2(.45, -.89, .89, .45) * w.xy * .31).b, chispa = pow(m1, 5.) * 5. * (.3 + m2) + pow(texture(ruido, mat2(.2, .98, -.98, .2) * w.xy * 3.9 + t * .05).b, 9.) * 26.;
  esp = max(esp, min(1., toque) * smoothstep(.35, .7, e3.b * .6 + e2.b * .4) * .75 * (1. - bio)); vec3 cEsp = mix(vec3(dot(luzA, vec3(.33))), luzA, .45) * 1.25 + colorSol * dia * .4 * (1. - cubierto * .5) + .01;${orilla ? ' cEsp *= sombraE;' : ''} c = mix(c, cEsp, clamp(esp, 0., .92));
  c += vec3(.05, .62, .95) * bio * (toque * (.12 + m2 * .3 + min(2.6, chispa) * .6) + esp * .14);
${orilla ? '  c = mix(c, tierraC * .42 * (luzA + colorSol * dia * .3), smoothstep(.05, 0., prof) * .7 * (1. - esp));' : ''}
  vec3 lejos = cielo(normalize(vec3(-V.xy, .012)), false); c = mix(c, lejos, (1. - exp(-D / 9000.)) * .75); sale = vec4(mirar(c), 1.);
}`;

// Rachas: hilos blancos a ras de agua, que corren con el viento. A 5 nudos se ve uno de cada diez; a 15, cuatro de cada diez; desde 30, todos
const HILO_V = CABEZA + `in vec2 a; in vec4 z; out float al; out float lado, largoDe; uniform mat4 M; uniform vec3 ojo; uniform vec2 aire; uniform float viento, t, ancho; uniform vec2 pantalla; uniform vec3 rampa;
void main() { float caja = fract(z.w * 3.77) < .5 ? 13. : 34., v = viento * 1.05; vec2 b = z.xy * caja + aire * v * t * (.85 + z.w * .3); b = mod(b - ojo.xy + caja * .5, caja) - caja * .5; float largo = (.16 * v + .2) * (caja < 20. ? .5 : 1.); vec3 c = vec3(b, .05 + z.z * z.z * (caja < 20. ? .55 : 1.2) + sin(t * 1.3 + z.w * 40.) * .06), f; c.z += rampa.z * max(0., -(dot(b, rampa.xy) + ${PIE}.)) * ${CUESTA}; f = c + vec3(aire * largo, sin(t * 2. + z.w * 30.) * .03);
  vec4 A = M * vec4(c - vec3(0, 0, ojo.z), 1.), B = M * vec4(f - vec3(0, 0, ojo.z), 1.); vec4 q = mix(A, B, a.x); vec2 g = normalize((B.xy / max(B.w, .1) - A.xy / max(A.w, .1)) * pantalla + 1e-5); q.xy += vec2(-g.y, g.x) * a.y * ancho * clamp(9. / q.w, .45, 1.5) * (.35 + .65 * a.x) / pantalla * q.w; gl_Position = min(A.w, B.w) < .6 ? vec4(2, 2, 2, 1) : q; lado = a.y;
  float r = length(b); al = step(fract(z.w * 7.31), .03 + pow(clamp(v / 16., 0., 1.), 1.7)) * smoothstep(caja * .5, caja * .3, r) * smoothstep(.9, 2.6, r) * clamp(.42 + v / 24., .45, 1.) * mix(.5, 1., z.x); largoDe = a.x; }`;
const HILO_F = CABEZA + `in float al, lado, largoDe; out vec4 sale; uniform float noche; void main() { float y = abs(lado), claro = smoothstep(.75, .3, y), borde = smoothstep(1., .55, y) * .32, k = al * pow(largoDe, 1.2) * mix(1., .5, noche), a = max(claro, borde) * k; sale = vec4(mix(vec3(.02, .1, .16), vec3(1.), claro) * a, a); }`;
const BICHO_V = CABEZA + `in vec2 a; out vec2 u; uniform mat4 M; uniform vec3 ojo, sitio, derecha; uniform vec4 caja; uniform float mece; void main() { vec2 q = vec2(mix(caja.x, caja.z, a.x * .5 + .5), mix(caja.y, caja.w, a.y * .5 + .5)); u = vec2(a.x * .5 + .5, .5 - a.y * .5); q = vec2(q.x * cos(mece) - q.y * sin(mece), q.x * sin(mece) + q.y * cos(mece)); gl_Position = M * vec4(sitio + derecha * q.x + vec3(0, 0, q.y) - ojo, 1.); }`;
const BICHO_F = CABEZA + `in vec2 u; out vec4 sale; uniform sampler2D dibujo; uniform float luz, voltea; void main() { vec4 c = texture(dibujo, vec2(voltea > 0. ? u.x : 1. - u.x, u.y)); if (c.a < .02) discard; sale = vec4(c.rgb * luz, c.a); }`;

// Un azar que siempre sale igual, para que el mar de una hora sea siempre el mismo
const dado = s => () => { s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
const lineal = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

export function crearMar(lienzo) {
  const gl = lienzo.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" }); if (!gl) throw Error("sin WebGL2");
  const montar = (v, f, nombres) => { const p = gl.createProgram(), u = {}; for (const [k, c] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(k); gl.shaderSource(s, c); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } nombres.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p)); for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q.replace("[0]", "")] = gl.getUniformLocation(p, q); } return { p, u }; };
  let P, cuadro, malla, hilos, tex, foto, indices, muerto = false;
  function preparar() {
    P = { fondo: montar(FONDO_V, FONDO_F, ["a"]), pano: montar(FONDO_V.replace(".9999", "0."), PANO_F, ["a"]), agua: montar(AGUA_V, aguaF(false), ["a"]), orilla: null, hilo: montar(HILO_V, HILO_F, ["a", "z"]), bicho: montar(BICHO_V, BICHO_F, ["a"]) };
    const caja = (datos, n = 2) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, n, gl.FLOAT, false, 0, 0); return v; };
    cuadro = caja(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const d = new Float32Array((ANILLOS + 1) * (GAJOS + 1) * 2), ix = new Uint32Array(ANILLOS * GAJOS * 6); let k = 0, q = 0;
    for (let j = 0; j <= ANILLOS; j++) for (let i = 0; i <= GAJOS; i++) { d[k++] = i / GAJOS * 2 - 1; d[k++] = j / ANILLOS; }
    for (let j = 0; j < ANILLOS; j++) for (let i = 0; i < GAJOS; i++) { const a = j * (GAJOS + 1) + i, b = a + GAJOS + 1; ix[q++] = a; ix[q++] = a + 1; ix[q++] = b; ix[q++] = b; ix[q++] = a + 1; ix[q++] = b + 1; }
    malla = caja(d); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); indices = ix.length;
    hilos = caja(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1])); { const r = dado(7), z = new Float32Array(HILOS * 4).map(() => r()); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, z, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1); } gl.bindVertexArray(null);
    tex = {}; for (const n of ["pano", "ruido", "filas", "dibujo", "tabla"]) tex[n] = gl.createTexture(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // Rizado que se repite sin costuras: muchas ondas cortas, más o menos a favor del viento. Rojo y verde, la pendiente; azul, la altura
    { const L = 256, r = dado(11), o = Array.from({ length: 46 }, () => { const k = 2 + Math.floor(r() ** 1.6 * 22), a = (r() - .5) * 2.4; return [Math.round(k * Math.cos(a)) || 1, Math.round(k * Math.sin(a)), r() * 6.283, 1 / k ** .95]; }), h = new Float32Array(L * L), gx = h.slice(), gy = h.slice(); let m = 0, mg = 0;
      const seno = Array.from({ length: L }, (_, i) => Math.sin(i / L * 2 * Math.PI)); for (const [a, b, f, z] of o) { const f0 = Math.round(f / 6.283 * L); for (let y = 0, i = 0; y < L; y++) for (let x = 0; x < L; x++, i++) { const q = a * x + b * y + f0, s = seno[q & 255], c = seno[q + 64 & 255]; h[i] += s * z; gx[i] += c * z * a; gy[i] += c * z * b; } }
      for (let i = 0; i < h.length; i++) { m += h[i] ** 2; mg += gx[i] ** 2 + gy[i] ** 2; } m = Math.sqrt(m / h.length); mg = Math.sqrt(mg / h.length); const d = new Uint8Array(L * L * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255))); for (let i = 0; i < h.length; i++) { d[i * 4] = b(.5 + gx[i] / mg * .25); d[i * 4 + 1] = b(.5 + gy[i] / mg * .25); d[i * 4 + 2] = b(.5 + h[i] / m * .2); d[i * 4 + 3] = 255; }
      gl.bindTexture(gl.TEXTURE_2D, tex.ruido); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, L, L, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension("EXT_texture_filter_anisotropic"); if (e) gl.texParameteri(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    gl.bindTexture(gl.TEXTURE_2D, tex.pano); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, AZ, 512); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    foto = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, foto); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.pano, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, tex.filas); for (const [a, b] of [["MIN_FILTER", "NEAREST"], ["MAG_FILTER", "NEAREST"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + a], gl[b]);
    gl.bindTexture(gl.TEXTURE_2D, tex.dibujo); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const a of ["WRAP_S", "WRAP_T"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + a], gl.CLAMP_TO_EDGE);
  }
  preparar();
  const mar = { rumbo: 0, cabeceo: 0, ojo: [0, 0, 1], campo: [1, 1], calidad: 1.5, quieto: false, bicho: null, hayBicho: 0 };
  const desfase = new Float64Array(N), olas = new Float32Array(N * 4), olasF = new Float32Array(N * 2), rastro = Array.from({ length: RASTRO }, () => ({ x: 0, y: 0, r: .4, v: 0 })); let cual = 0;
  let e = null, filas = null, panoViejo = true, elMax = 8, giro = null, M = null, reloj = 40, antes = 0, lentos = 0, cuadros = 0, dibujoImg = null, zOjo = 1, suma = .1, nRastro = new Float32Array(RASTRO * 4);

  /* Las olas de una hora: hs y tp (periodo medio), de dónde vienen, y viento en m/s */
  mar.poner = x => {
    if (e?.mira !== x.mira) monta = null; const antesW = e && Array.from({ length: N }, (_, i) => olas[i * 4 + 3]); e = x; const r = dado(1234), poner = (i, a, T, dir, f, nitida) => { const k = 4 * Math.PI ** 2 / (G * T * T), g = (dir + 180) * RAD; olas.set([Math.sin(g) * k, Math.cos(g) * k, a, 2 * Math.PI / T], i * 4); olasF.set([f, nitida], i * 2); };
    const grupo = (ini, l, hs, T, dir) => { const m0 = Math.sqrt(l.reduce((s, q) => s + q[2] ** 2, 0) / 2); l.forEach(([f, g, a], i) => poner(ini + i, hs / 4 * a / m0, Math.max(1.4, T / f), dir + g, r() * 6.283, .85)); };
    // Mar de fondo: casi un solo periodo y una sola dirección, por eso llega en series. Mar de viento: revuelto
    const f = x.fondo > .05 ? Math.min(x.fondo, x.hs) : 0, v = Math.sqrt(Math.max(.0009, x.hs ** 2 - f ** 2)), solo = !f;
    grupo(0, [[.93, -5, .75], [1, 2, 1], [1.05, 7, .8], [1.12, -9, .5], [1.24, 13, .32]], solo ? x.hs * .8 : f, (solo ? x.periodo : x.segFondo || x.periodo) * 1.15, solo ? x.dirOlas : x.dirFondo ?? x.dirOlas);
    const hv = solo ? x.hs * .6 : v; grupo(5, [[.85, 6, .6], [1, -12, 1], [1.12, 20, .8], [1.3, -28, .6], [1.5, 34, .46], [1.8, -8, .34], [2.15, 42, .25], [2.6, -38, .19], [3.1, 14, .14]], hv, Math.min(3.9 * Math.sqrt(hv) + .5, 9), solo ? x.dirOlas : x.dir ?? x.dirOlas);
    // Al cambiar el periodo, la fase se corrige para que las olas sigan donde estaban y no den saltos cuando pasan las horas
    if (antesW) for (let i = 0; i < N; i++) { desfase[i] = (desfase[i] + (mar.orilla && i < 5 ? -1 : 1) * (olas[i * 4 + 3] - antesW[i]) * reloj) % (2 * Math.PI); olasF[i * 2] += desfase[i]; }
    suma = Math.max(.05, x.hs); panoViejo = true; tabla();
  };
  // Desde la orilla: la tabla de fase y altura de cada ola de fondo según lo lejos que esté de la arena
  const T = new Float32Array(PASOS * 3 * 4), lado5 = new Float32Array(5); let mv = [0, 1], lt = [1, 0], monta = null, rompe = 0, sube = .2;
  function tabla() {
    if (!mar.orilla || !e) return; const g = e.mira * RAD; mv = [Math.sin(g), Math.cos(g)]; lt = [mv[1], -mv[0]]; T.fill(0); const fondo = s => Math.max(.12, .1 * s ** (2 / 3)); let hs = 0;
    for (let i = 0; i < 5; i++) {
      const w = olas[i * 4 + 3], k0 = w * w / G, dx = -olas[i * 4] / k0, dy = -olas[i * 4 + 1] / k0; let c = dx * mv[0] + dy * mv[1], a = olas[i * 4 + 2]; if (c < .26) { a *= Math.max(.12, .6 + c); c = .26; } const l = Math.sign(dx * lt[0] + dy * lt[1]) * Math.sqrt(Math.max(0, 1 - c * c)); lado5[i] = k0 * l; let f = 0, antes = 0, s0 = 0;
      for (let j = 0; j < PASOS; j++) { const s = (j / (PASOS - 1)) ** 2 * LEJOS, h = fondo(s); let k = k0 / Math.sqrt(Math.tanh(k0 * h)); for (let v = 0; v < 4; v++) { const q = Math.tanh(k * h), F = G * k * q - w * w, d = G * (q + k * h * (1 - q * q)); k -= F / d; }
        const kx = Math.sqrt(Math.max(k * k * .02, k * k - lado5[i] ** 2)), kh = k * h, cg = w / k * .5 * (1 + 2 * kh / Math.sinh(Math.min(50, 2 * kh))), crece = Math.sqrt(G / (2 * w) / cg) * Math.sqrt(c / Math.max(.05, kx / k)); if (j) f += (kx + antes) / 2 * (s - s0); antes = kx; s0 = s;
        const n = (i >> 1) * PASOS * 4 + j * 4 + (i & 1) * 2; T[n] = f; T[n + 1] = a * Math.min(2.2, crece); if (!i) T[2 * PASOS * 4 + j * 4 + 2] = h; }
      hs += a * a; }
    hs = 4 * Math.sqrt(hs / 2); rompe = 0; for (let j = PASOS - 1; j > 0 && !rompe; j--) { let m = 0; for (let i = 0; i < 5; i++) m += T[(i >> 1) * PASOS * 4 + j * 4 + (i & 1) * 2 + 1] ** 2; if (4 * Math.sqrt(m / 2) > .78 * T[2 * PASOS * 4 + j * 4 + 2]) rompe = (j / (PASOS - 1)) ** 2 * LEJOS; }
    sube = Math.min(.55, .08 + .035 * Math.sqrt(hs * 1.56 * (e.segFondo || e.periodo || 4) ** 2)); mar.rompe = rompe; mar.enOrilla = hs;
    gl.bindTexture(gl.TEXTURE_2D, tex.tabla); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PASOS, 3, 0, gl.RGBA, gl.FLOAT, T); for (const [a, b] of [["MIN_FILTER", "NEAREST"], ["MAG_FILTER", "NEAREST"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + a], gl[b]);
  }
  // Lo mismo que hace la tarjeta gráfica, para saber dónde poner al suricato
  function enPlaya(s, y) {
    const u = Math.sqrt(Math.min(1, Math.max(5, s) / LEJOS)) * (PASOS - 1), j = Math.min(PASOS - 2, u | 0), q = u - j, v = (r, c) => T[(r * PASOS + j) * 4 + c] * (1 - q) + T[(r * PASOS + j + 1) * 4 + c] * q; let X = 0, Y = 0; for (let i = 0; i < 5; i++) { const f = v(i >> 1, (i & 1) * 2) + lado5[i] * y + olas[i * 4 + 3] * reloj + olasF[i * 2], a = v(i >> 1, (i & 1) * 2 + 1); X += a * Math.cos(f); Y += a * Math.sin(f); }
    const h = v(2, 2), lim = .39 * h, ce = Math.max(0, Math.min(1, (420 - s) / 300)), A0 = Math.hypot(X, Y) * (1 + ce * (.26 * Math.sin(y * .083) + .16 * Math.sin(y * .21 + 1))), f1 = Math.atan2(Y, X) + ce * (.5 * Math.sin(y * .053 + .7) + .3 * Math.sin(y * .131 + 2)), fi = f1 - 2 * Math.PI * Math.round(f1 / 2 / Math.PI), k = A0 / lim, A = k < .8 ? A0 : lim * (1 - .2 * Math.exp(-(k - .8) * 5)), e2 = Math.min(1, A / lim) ** 2, m = 1 + 2.6 * e2, g = fi < 0 ? -Math.PI * (-fi / Math.PI) ** (1 - .4 * e2) : fi; return { z: 2 * A * ((.5 + .5 * Math.cos(g)) ** m - .5 * m ** -.44), fi };
  }
  // Coge una ola antes de que rompa y va con ella hasta cerca de la arena
  function surfear(dt) {
    const ini = Math.min(46, Math.max(16, rompe * 1.1)), fin = Math.max(6, rompe * .3); if (!monta || monta.s < fin) { let b = null; for (let s = ini * .95; s < ini * 1.9 + 14 && !(b?.[1] < .2); s += .5) { const f = Math.abs(enPlaya(s, -5).fi + .25); if (!b || f < b[1]) b = [s, f]; } monta = { s: b[0], y: -5, sale: 0 }; }
    const h = Math.max(.3, .1 * monta.s ** (2 / 3)); monta.sale = Math.min(1, monta.sale + dt * 1.6); monta.s -= Math.min(Math.sqrt(G * h), 1.56 * (e.segFondo || 5)) * dt; monta.y += dt * 1.1; let b = [monta.s, 9]; for (let d = -2.5; d <= 2.5; d += .25) { const f = Math.abs(enPlaya(monta.s + d, monta.y).fi + .3); if (f < b[1]) b = [monta.s + d, f]; } monta.s += (b[0] - monta.s) * Math.min(1, dt * 4); return monta;
  }
  mar.ponerOrilla = si => { mar.orilla = si; monta = null; if (si) { if (!P.orilla) P.orilla = montar(ORILLA_V, aguaF(true), ["a"]); tabla(); } rastro.forEach(q => q.v = 0); };
  mar.horizonte = datos => { filas = datos; elMax = 1; if (datos) { let m = 0; for (let i = 0; i < AZ * 8; i++) if (datos[i] > m) m = datos[i]; elMax = m / 200 + .15; gl.bindTexture(gl.TEXTURE_2D, tex.filas); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, AZ, FILAS, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, datos); } panoViejo = true; };
  mar.dibujo = img => { dibujoImg = img; gl.bindTexture(gl.TEXTURE_2D, tex.dibujo); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };
  const alto = (x, y, corto = 0) => { let z = 0; for (let i = 0; i < N; i++) { const k = olas.subarray(i * 4, i * 4 + 4); if (corto && 2 * Math.PI / Math.hypot(k[0], k[1]) < corto) continue; z += k[2] * Math.cos(k[0] * x + k[1] * y - k[3] * reloj + olasF[i * 2]); } return z; };
  // Del horizonte a la pantalla: en partes de la mitad del ancho y del alto; null si queda detrás
  mar.enPantalla = (az, el) => { if (!giro) return null; const c = Math.cos(el * RAD), d = [Math.sin(az * RAD) * c, Math.cos(az * RAD) * c, Math.sin(el * RAD)], q = [0, 1, 2].map(j => giro[j * 3] * d[0] + giro[j * 3 + 1] * d[1] + giro[j * 3 + 2] * d[2]); return q[1] <= .02 ? null : [q[0] / q[1] / mar.campo[0], q[2] / q[1] / mar.campo[1]]; };
  mar.tocar = (sx, sy) => { if (!giro) return false; const q = [sx * mar.campo[0], 1, sy * mar.campo[1]], d = [0, 1, 2].map(i => giro[i] * q[0] + giro[3 + i] * q[1] + giro[6 + i] * q[2]); if (d[2] > -.02) return false; const s = mar.ojo[2] / -d[2], u = rastro[(cual + RASTRO - 1) % RASTRO], x = mar.ojo[0] + d[0] * s, y = mar.ojo[1] + d[1] * s, r = Math.max(.12, Math.min(3, s * .055)); if (u.v > .8 && Math.hypot(u.x - x, u.y - y) < r * .55) return true; rastro[cual] = { x, y, r, v: 1 }; cual = (cual + 1) % RASTRO; return true; };

  function medir() { const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(devicePixelRatio || 1, mar.calidad), W = Math.round(w * d), H = Math.round(h * d); if (W && H && (lienzo.width !== W || lienzo.height !== H)) { lienzo.width = W; lienzo.height = H; } const v = w < h ? Math.tan(36 * RAD) : Math.tan(27 * RAD); if (mar.orilla) mar.campo = [v * w / h * .72, v * .72]; else mar.campo = [v * w / h, v]; return w > 0; }
  const luzEn = u => { const { colores: c, solDir, lunaDir } = e; gl.uniform3fv(u.arriba, c.arriba); gl.uniform3fv(u.abajo, c.abajo); gl.uniform3fv(u.sol, solDir); gl.uniform3fv(u.colorSol, c.sol); if (u.luna) gl.uniform3fv(u.luna, lunaDir); if (u.discoLuna) gl.uniform1f(u.discoLuna, e.luna); gl.uniform1f(u.noche, e.noche); gl.uniform1f(u.cubierto, e.cubierto); gl.uniform1f(u.elMax, elMax); if (u.hayTierra) gl.uniform1f(u.hayTierra, filas ? 1 : 0); };
  const con = (n, k, u) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tex[n]); if (u) gl.uniform1i(u, k); };

  mar.pintar = ahora => {
    if (muerto || !e || !medir()) return; const ms = ahora - antes, dt = Math.max(0, Math.min(.1, ms / 1000)); antes = ahora; if (!mar.quieto) reloj += dt;
    // Si el móvil va justo, baja la resolución sola
    if (ms < 400) { cuadros++; lentos += ms; if (cuadros > 40) { const m = lentos / cuadros; if (m > 30 && mar.calidad > .6) mar.calidad = Math.max(.6, mar.calidad * (m > 60 ? .65 : .82)); cuadros = lentos = 0; } }
    if (filas && panoViejo) { const { p, u } = P.pano; gl.bindFramebuffer(gl.FRAMEBUFFER, foto); gl.viewport(0, 0, AZ, 512); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(p); luzEn(u); con("filas", 0, u.filas); gl.uniform1f(u.olaM, e.hs); gl.bindVertexArray(cuadro); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); con("pano", 0); gl.generateMipmap(gl.TEXTURE_2D); panoViejo = false; }
    // Flotando: el ojo sube y baja con la ola, y se inclina un poco con ella
    const z0 = alto(0, 0, 3), cx = (alto(1.5, 0, 6) - alto(-1.5, 0, 6)) / 3, cy = (alto(0, 1.5, 6) - alto(0, -1.5, 6)) / 3; zOjo += (z0 + 1.15 - zOjo) * Math.min(1, dt * 3.2); if (Math.abs(z0 + 1.15 - zOjo) > 3) zOjo = z0 + 1.15; let suelo = -9; for (const [a, b] of [[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]]) suelo = Math.max(suelo, alto(a, b)); mar.ojo = [0, 0, mar.orilla ? 1.65 - PIE * CUESTA : Math.max(zOjo, suelo + .45)];
    const g = mar.rumbo * RAD, sg = Math.sin(g), cg = Math.cos(g), mece = mar.quieto || mar.orilla ? 0 : .3, c = mar.cabeceo * RAD + (cx * sg + cy * cg) * mece, b = -(cx * cg - cy * sg) * mece;
    const F = [sg * Math.cos(c), cg * Math.cos(c), Math.sin(c)], D0 = [cg, -sg, 0], U0 = [-sg * Math.sin(c), -cg * Math.sin(c), Math.cos(c)], cb = Math.cos(b), sb = Math.sin(b), D = D0.map((q, i) => q * cb - U0[i] * sb), U = U0.map((q, i) => q * cb + D0[i] * sb); giro = [...D, ...F, ...U];
    const [kx, ky] = mar.campo, cerca = .15, lejos = 30000; M = new Float32Array(16); for (let i = 0; i < 3; i++) { M[i * 4] = D[i] / kx; M[i * 4 + 1] = U[i] / ky; M[i * 4 + 2] = F[i] * (lejos + cerca) / (lejos - cerca); M[i * 4 + 3] = F[i]; } M[14] = -2 * lejos * cerca / (lejos - cerca);
    // La malla cubre lo que se ve: el ángulo lo mandan las esquinas de la pantalla
    let abre = 0; for (const x of [-1, 1]) for (const y of [-1, 0, 1]) { const d = [0, 1].map(i => D[i] * x * kx + F[i] + U[i] * y * ky), f = d[0] * sg + d[1] * cg; abre = Math.max(abre, Math.abs(Math.atan2(d[0] * cg - d[1] * sg, f))); } abre = Math.min(Math.PI, abre * 1.1 + .12);
    // Las olas también mueven el agua de lado: la malla nace en el punto que ahora mismo queda justo debajo del ojo
    let pie = [0, 0]; for (let v = 0; v < 4; v++) { const q = [0, 0]; for (let i = 0; i < N; i++) { const kx = olas[i * 4], ky = olas[i * 4 + 1], l = Math.hypot(kx, ky), f = Math.sin(kx * pie[0] + ky * pie[1] - olas[i * 4 + 3] * reloj + olasF[i * 2]) * olas[i * 4 + 2] * olasF[i * 2 + 1]; q[0] += kx / l * f; q[1] += ky / l * f; } pie = q; }
    const W = lienzo.width, H = lienzo.height, a = (e.dir + 180) * RAD, aire = [Math.sin(a), Math.cos(a)]; gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    { const { p, u } = mar.orilla ? P.orilla : P.agua; gl.useProgram(p); if (mar.orilla) { con("tabla", 3, u.tabla); gl.uniform2fv(u.mv, mv); gl.uniform2fv(u.lt, lt); gl.uniform1fv(u.ky, lado5); gl.uniform1f(u.sube, sube); } luzEn(u); con("pano", 0, u.pano); con("ruido", 1, u.ruido); gl.uniform4fv(u.ola, olas); gl.uniform2fv(u.olaF, olasF); gl.uniform1f(u.t, reloj); gl.uniformMatrix4fv(u.M, false, M); gl.uniform3fv(u.ojo, mar.ojo); gl.uniform1f(u.rumbo, g); gl.uniform1f(u.abre, abre); if (!mar.orilla) gl.uniform2fv(u.pie, pie); gl.uniform1f(u.normaliza, 2.4 / suma); gl.uniform3fv(u.agua, e.colores.agua); gl.uniform2fv(u.aire, aire); gl.uniform1f(u.viento, e.viento); gl.uniform1f(u.pixel, 2 * ky / H); gl.uniform1f(u.bio, e.noche > .6 ? (e.noche - .6) / .4 : 0);
      rastro.forEach((q, i) => { q.v = Math.max(0, q.v - dt / 2.6); nRastro.set([q.x, q.y, q.r, q.v], i * 4); }); gl.uniform4fv(u.rastro, nRastro); gl.bindVertexArray(malla); for (const a of mar.orilla ? [1, 0] : [0]) { if (u.esArena) gl.uniform1f(u.esArena, a); gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_INT, 0); } }
    { const { p, u } = P.fondo; gl.useProgram(p); luzEn(u); con("pano", 0, u.pano); con("ruido", 1, u.ruido); gl.uniformMatrix3fv(u.giro, false, new Float32Array(giro)); gl.uniform2f(u.campo, kx, ky); gl.uniform1f(u.t, reloj); gl.bindVertexArray(cuadro); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (dibujoImg && mar.bicho && mar.orilla) { const { p, u } = P.bicho, q = mar.bicho, pasea = Math.sin(reloj * .28) * 13; let s, y, z, luz = 1, hacia = 1; if (q.pose === "surf") { const m = surfear(dt); s = m.s - .5; y = m.y; z = enPlaya(s, y).z; luz = m.sale; } else if (q.pose === "wing") { s = Math.min(62, Math.max(24, rompe * 1.25)); y = pasea; z = enPlaya(s, y).z; hacia = Math.cos(reloj * .28) < 0 ? -1 : 1; } else { s = -sube / CUESTA - 1.6; y = .3; z = -s * CUESTA + .02; }
      const x = mv[0] * (s - PIE) + lt[0] * y, yy = mv[1] * (s - PIE) + lt[1] * y, l = Math.hypot(x, yy); gl.useProgram(p); con("dibujo", 2, u.dibujo); gl.uniformMatrix4fv(u.M, false, M); gl.uniform3fv(u.ojo, mar.ojo); gl.uniform3f(u.sitio, x, yy, z); gl.uniform3f(u.derecha, yy / l, -x / l, 0); gl.uniform4fv(u.caja, q.caja); gl.uniform1f(u.mece, q.pose === "surf" ? .05 * Math.sin(reloj * 2) : 0); gl.uniform1f(u.luz, (1 - e.noche * .42 - e.cubierto * .12)); gl.uniform1f(u.voltea, hacia); if (luz > .15) { gl.bindVertexArray(cuadro); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    if (dibujoImg && mar.bicho && !mar.orilla) { const { p, u } = P.bicho, q = mar.bicho, s = q.corre ? Math.sin(reloj * .32) : 0, v = Math.cos(reloj * .32), x = Math.sin(q.az * RAD) * q.lejos + q.eje[0] * s * q.corre, y = Math.cos(q.az * RAD) * q.lejos + q.eje[1] * s * q.corre, l = Math.hypot(x, y), der = [y / l, -x / l, 0], sube = alto(x, y, q.corre ? 4 : 1.5), hacia = q.corre ? Math.sign((q.eje[0] * der[0] + q.eje[1] * der[1]) * v) || 1 : q.mira || 1;
      const inc = (alto(x + der[0], y + der[1], 3) - alto(x - der[0], y - der[1], 3)) / 2 * .6 + (q.corre ? hacia * .05 * Math.sin(reloj * 1.1) : 0); gl.useProgram(p); con("dibujo", 2, u.dibujo); gl.uniformMatrix4fv(u.M, false, M); gl.uniform3fv(u.ojo, mar.ojo); gl.uniform3f(u.sitio, x, y, sube); gl.uniform3fv(u.derecha, der); gl.uniform4fv(u.caja, q.caja); gl.uniform1f(u.mece, inc); gl.uniform1f(u.luz, 1 - e.noche * .42 - e.cubierto * .12); gl.uniform1f(u.voltea, hacia); gl.bindVertexArray(cuadro); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); mar.dondeBicho = [Math.atan2(x, y) / RAD, l, sube + q.caja[3] - mar.ojo[2]]; }
    if (e.viento > 2.6) { const { p, u } = P.hilo; gl.useProgram(p); gl.uniformMatrix4fv(u.M, false, M); gl.uniform3fv(u.ojo, mar.ojo); gl.uniform2fv(u.aire, aire); gl.uniform1f(u.viento, e.viento); gl.uniform1f(u.t, reloj); gl.uniform1f(u.ancho, (1.9 + 1.5 * Math.min(1, e.viento / 14)) * H / lienzo.clientHeight); gl.uniform2f(u.pantalla, W, H); gl.uniform1f(u.noche, e.noche); gl.uniform3f(u.rampa, mv[0], mv[1], mar.orilla ? 1 : 0); gl.bindVertexArray(hilos); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, HILOS); }
    gl.bindVertexArray(null);
  };
  lienzo.addEventListener("webglcontextlost", q => { q.preventDefault(); muerto = true; });
  lienzo.addEventListener("webglcontextrestored", () => { muerto = false; preparar(); if (mar.orilla) mar.ponerOrilla(true); if (filas) mar.horizonte(filas); if (dibujoImg) mar.dibujo(dibujoImg); });
  mar.lineal = lineal; mar.reloj = v => v === undefined ? reloj : reloj = v; return mar;
}
export async function leerHorizonte(url) { const r = await fetch(url); if (!r.ok) throw 0; return new Uint16Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); }
