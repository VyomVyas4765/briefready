/**
 * The braided ribbons (docs/05): three paper strips, braided, drawn by one WebGL2 fragment shader with no
 * 3D library. `uScroll` un-weaves the braid into three lanes; `uBlues` keeps the ink-blue backs (chosen
 * 2026-12-08). Ported verbatim from the approved specimen.
 */
export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uScroll;
uniform float uBlues;
uniform float uShift;
out vec4 fragColor;

const float PI = 3.14159265;
const float TAU = 6.28318531;
const vec3 INK = vec3(0.047, 0.071, 0.161);
const vec3 PAPER = vec3(0.965, 0.958, 0.935);
float PX = 0.001;

float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float easeOut(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - pow(1.0 - x, 3.0); }
float smooth01(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }

vec3 backColour(int k) {
  vec3 st = k == 0 ? vec3(0.12, 0.56, 0.35) : (k == 1 ? vec3(0.95, 0.62, 0.17) : vec3(0.87, 0.28, 0.38));
  vec3 bl = k == 0 ? vec3(0.17, 0.31, 0.88) : (k == 1 ? vec3(0.47, 0.60, 0.99) : vec3(0.10, 0.17, 0.55));
  return mix(st, bl, uBlues);
}

// Strip k at position x along the ribbons' axis: centre line, slope, twist and depth.
// s = 0: a three-strand braid. s = 1: three separate lanes, each turned over to its coloured side.
void geom(int k, float x, float t, float s, out float yc, out float slope, out float phi, out float z) {
  float fk = float(k);
  float a = x * 2.3 + fk * TAU / 3.0 + t * 0.11;
  float e = smooth01(s);
  float flip = smooth01(s * 1.8 - (x + 0.9) * 0.45);
  float laneY = (1.0 - fk) * 0.235;
  yc = mix(0.16 * sin(a), laneY, e);
  slope = mix(0.368 * cos(a), 0.0, e);
  float braidPhi = 0.7 * sin(a * 0.5 + 0.9 * fk + 0.4);
  phi = mix(braidPhi, PI - 0.2, flip);
  z = mix(sin(2.0 * a), (1.0 - fk) * 0.2, e);
}

struct Strip { vec3 col; float a; float z; };

Strip strip(int k, vec2 q, float t, float s, float head, vec3 L, vec3 H, mat2 R) {
  float yc, slope, phi, z;
  geom(k, q.x, t, s, yc, slope, phi, z);
  float d = (q.y - yc) / sqrt(1.0 + slope * slope);
  float c = cos(phi);
  float hw = 0.078 * abs(c) + 0.8 * PX;
  float a = clamp((hw - abs(d)) / PX + 0.5, 0.0, 1.0) * clamp((head - q.x) / PX + 0.5, 0.0, 1.0);
  float sgn = c >= 0.0 ? 1.0 : -1.0;
  float u = clamp(d / hw, -1.0, 1.0);
  vec3 n = normalize(vec3(-slope * 0.3, -sgn * sin(phi) + u * 0.08, abs(c) + 0.02));
  vec3 ns = vec3(n.xy * R, n.z);
  float ndh = max(dot(ns, H), 0.0);
  float diff = max(dot(ns, L), 0.0);
  vec3 base = c >= 0.0 ? PAPER : backColour(k);
  vec3 col = base * (0.45 + 0.6 * diff) + vec3(1.0) * (pow(ndh, 90.0) * 0.55 + pow(ndh, 12.0) * 0.06);
  // The cut edge catches the light on one side and falls into shade on the other.
  float rim = smoothstep(hw - 1.8 * PX, hw - 0.2 * PX, abs(d));
  vec2 en = vec2(0.0, d >= 0.0 ? 1.0 : -1.0) * R;
  float lit = dot(en, normalize(L.xy));
  col += vec3(0.3) * rim * max(lit, 0.0);
  col *= 1.0 - 0.3 * rim * max(-lit, 0.0);
  return Strip(col, a, z);
}

float stripShadow(int k, vec2 q, float t, float s, float head) {
  float yc, slope, phi, z;
  geom(k, q.x, t, s, yc, slope, phi, z);
  float d = (q.y - yc) / sqrt(1.0 + slope * slope);
  float hw = 0.078 * abs(cos(phi));
  float soft = 0.014;
  return smoothstep(hw + soft, hw - soft, abs(d)) * smoothstep(head + soft, head - soft, q.x);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  PX = 1.0 / uRes.y;
  vec2 uv = (frag - 0.5 * uRes) / uRes.y;
  float t = uTime;
  float s = uScroll;
  float ext = 0.5 * length(vec2(uRes.x / uRes.y, 1.0)) + 0.1;
  float e = smooth01(s);
  mat2 R = rot(mix(1.0, 0.38, e));
  vec2 off = vec2(mix(uShift, 0.0, e), 0.0);
  vec3 L = normalize(vec3(-0.35 + uMouse.x * 0.45, 0.55 + uMouse.y * 0.35, 0.8));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));

  vec3 col = INK * (0.82 + 0.4 * smoothstep(1.1, 0.0, length(uv - vec2(0.18, 0.04))));

  Strip S[3];
  float shade[3];
  for (int k = 0; k < 3; k++) {
    vec2 par = uMouse * (0.01 + 0.006 * float(k));
    float head = mix(-ext, ext, easeOut((t - 0.2 - 0.25 * float(k)) / 1.7));
    S[k] = strip(k, R * (uv - par - off), t, s, head, L, H, R);
    shade[k] = stripShadow(k, R * (uv - par - off - vec2(0.02, -0.028)), t, s, head);
  }
  int o0 = 0, o1 = 1, o2 = 2, tmp;
  if (S[o0].z > S[o1].z) { tmp = o0; o0 = o1; o1 = tmp; }
  if (S[o1].z > S[o2].z) { tmp = o1; o1 = o2; o2 = tmp; }
  if (S[o0].z > S[o1].z) { tmp = o0; o0 = o1; o1 = tmp; }
  int order[3] = int[3](o0, o1, o2);
  for (int i = 0; i < 3; i++) {
    int k = order[i];
    col *= 1.0 - 0.4 * shade[k];
    col = mix(col, S[k].col, S[k].a);
  }
  col += (hash(frag) - 0.5) * (1.5 / 255.0);
  fragColor = vec4(col, 1.0);
}`;

/** One full-screen triangle; the fragment shader does all the work. */
export const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
