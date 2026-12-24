// 방과 문. 도형을 만들지 않고 시선마다 면과 만나는 곳을 식으로 구해, 바깥 풍경 위에 앞뒤 순서대로 덮는다.
// 가장자리는 피사계 심도만큼 부드럽게 덮으므로 가까이 다가가도 계단이나 잡티가 생기지 않는다.
// vec2(0, x)처럼 정수와 소수를 섞으면 Windows(Direct3D 11)에서 컴파일에 실패하므로, 벡터에는 소수만 적는다.
#include "view.glsl"
#include "noise.glsl"

in vec2 uv;
out vec4 o;
uniform sampler2D tScene;
uniform sampler3D tLight, tDetail;
uniform vec2 uLeaf, uSize;
uniform float uAngle, uLever, uFocus, uAperture, uMark;
const float HALF = .488, TOP = 2.268, WIDE = .966, FOG = .042;
const vec2 HINGE = vec2(-.486, .115);
const vec3 TRIM = vec3(.30, .31, .33), PLASTER = vec3(.40, .41, .44), PAINT = vec3(.10, .125, .17),
           BRASS = vec3(.78, .56, .28), SKY = vec3(.060, .100, .165);
float soft(float w) {
  return max(.6, abs(1. / w - uFocus) * uAperture * uScale * 1.18);
}
float within(float gap, float r) {
  return smoothstep(-r, r, gap);
}
vec3 low(vec2 p, vec2 a, vec2 b) {
  return exp2(texture(tLight, vec3(clamp(p, a + .5, b - .5) / vec2(36., 93.), uAngle)).rgb);
}
vec3 fine(vec2 p, vec2 a, vec2 b) {
  return exp2(
      texture(tDetail, vec3(clamp(p, a + .5, b - .5) / vec2(192., 224.), uAngle)).rgb * 13. - 11.);
}
void cut(inout vec2 r, float a, float b) {
  if (b > 1e-6)
    r.x = max(r.x, -a / b);
  else if (b < -1e-6)
    r.y = min(r.y, -a / b);
  else if (a < 0.)
    r.y = -1e4;
}
// 시선이 달빛 줄기를 지나는 길이. 문틀을 통과한 빛에서 문짝 그림자를 뺀다. s는 달빛이 1m 들어오는 동안 옆과 아래로 움직이는 거리다.
float beam(vec3 d, float w, vec2 s) {
  float qa = uEye.x + s.x * uEye.y, qb = d.x + s.x * d.y, za = uEye.z - s.y * uEye.y,
        zb = d.z - s.y * d.y, reach = WIDE * uLeaf.y;
  float q0 = HINGE.x + s.x * HINGE.y, k = WIDE * uLeaf.x + s.x * reach, a = (qa - q0) / k,
        b = qb / k, t0 = 2.27 - s.y * HINGE.y, t1 = s.y * reach, sum = 0.;
  vec2 r = vec2(0., w);
  cut(r, .16 - uEye.y, -d.y);
  cut(r, qa + HALF - s.x * .16, qb);
  cut(r, HALF - qa, -qb);
  cut(r, za, zb);
  cut(r, TOP - s.y * .16 - za, -zb);
  sum += max(0., r.y - r.x);
  cut(r, a, b);
  cut(r, 1. - a, -b);
  cut(r, t0 - t1 * a - za, -t1 * b - zb);
  sum -= max(0., r.y - r.x);
  r = vec2(0., w);
  cut(r, uEye.y - .16, d.y);
  cut(r, 1.06 - uEye.y, -d.y);
  sum += max(0., r.y - r.x);
  cut(r, a, b);
  cut(r, 1. - a, -b);
  cut(r, t0 - t1 * a - za, -t1 * b - zb);
  cut(r, HINGE.y + reach * a - uEye.y, reach * b - d.y);
  sum -= max(0., r.y - r.x);
  return sum;
}
vec3 veil(vec3 c, vec3 d, float len, float w) {
  float lit = 0.;
  for (int i = 0; i < 2; i++)
    lit += .5 * beam(d, w, vec2(.42, .46) + (float(i) - .5) * vec2(.026, -.026));
  float path = min(w, (1.06 - uEye.y) / d.y), room = clamp(-uEye.y / d.y, 0., path);
  vec3 glow = SUN * .0495 / pow(1.2025 - .9 * dot(d, TO_SUN) / len, 1.5);
  return c * exp(-FOG * len * path) +
         FOG * len *
             (glow * lit + vec3(.02, .04, .07) * (path - room) + vec3(.0012, .0022, .0050) * room) *
             exp(-FOG * len * path * .5);
}
// 바깥에서 문짝 그림자에 들지 않는 정도. q는 달빛을 따라 벽면으로 옮긴 자리다.
float clear(vec2 q, float r) {
  float reach = WIDE * uLeaf.y,
        a = (q.x - HINGE.x - .42 * HINGE.y) / (WIDE * uLeaf.x + .42 * reach);
  float side = within((1. - a) * (WIDE * uLeaf.x + .42 * reach), r),
        top = within(2.27 - .46 * (HINGE.y + reach * clamp(a, 0., 1.)) - q.y, r);
  return 1. - side * top * step(-.02, a);
}
// 문짝의 몰딩 옆면: 방 쪽을 향해 어둡고, 비스듬히 볼수록 넓게 드러난다. k는 1m 튀어나온 면이 가리는 길이다.
float band(float x, float a, float b, float r) {
  return within(x - a, r) - within(x - b, r);
}
float relief(vec2 p, vec2 k, vec2 r) {
  vec2 c = vec2(p.x > .483 ? .528 : .13, p.y > 1.05 ? 1.12 : .22),
       top = vec2(c.x + .308, p.y > 1.05 ? 2.08 : .98);
  // 세로 몰딩은 경첩 쪽 옆면이, 가로 몰딩은 눈높이에서 먼 옆면이 보인다.
  float frame = band(p.x, c.x, c.x + .009 * k.x, r.x) +
                band(p.x, top.x - .022, top.x - .022 + .009 * k.x, r.x),
        panel = band(p.x, c.x + .058, c.x + .058 + .0065 * k.x, r.x),
        rail = band(p.y, c.y - .003, c.y + .004 + .009 * k.y, r.y) +
               band(p.y, top.y - .026, top.y - .019 + .009 * k.y, r.y);
  return (1. - .8 * min(1., frame * band(p.y, c.y, top.y, r.y) +
                                panel * band(p.y, c.y + .055, top.y - .055, r.y))) *
         (1. - .55 * min(1., rail) * band(p.x, c.x, top.x, r.x));
}
vec3 shine(vec3 n, vec3 v, float rough, float f0) {
  float a = rough * rough, nl = max(dot(n, TO_SUN), 0.), nv = max(dot(n, v), 1e-3);
  vec3 h = normalize(TO_SUN + v);
  float nh = dot(n, h), k = nh * nh * (a * a - 1.) + 1.;
  float g = .5 / (nl * sqrt(nv * nv * (1. - a * a) + a * a) +
                  nv * sqrt(nl * nl * (1. - a * a) + a * a) + 1e-4);
  return SUN * nl * a * a / (PI * k * k) * g * (f0 + (1. - f0) * pow(1. - max(dot(v, h), 0.), 5.));
}
vec3 wood(vec2 p, float px) {
  float row = floor(p.x / .145), at = p.y / 1.9 + fract(row * .5) * 2. * .37 + row * .137,
        id = hash(vec2(row, floor(at)) + 7.3);
  vec3 c = mix(vec3(.115, .062, .036), vec3(.055, .030, .019), id);
  float grain = noise(vec2(p.x * 144., p.y * 8.1)) * .5 + noise(vec2(p.x * 52., p.y * 3.)) * .5;
  c *= mix(1., 2. * grain, .6 * (1. - smoothstep(.002, .012, px)));
  float gap = min(abs(fract(p.x / .145 + .5) - .5) * .145, abs(fract(at + .5) - .5) * 1.9);
  return c * mix(.12, 1., smoothstep(.0, .0025 + px, gap));
}
// 벽면의 x를 지나는 시선이 문틈으로 빠져나가는 정도
float gap(float x, float side) {
  vec2 end = HINGE + uLeaf * WIDE;
  float edge = min(HALF, uEye.x - (end.x - uEye.x) * uEye.y / (end.y - uEye.y));
  return within(HALF - x, side) - within(max(-HALF, edge) - x, side);
}
vec3 floorTone(vec2 p, vec2 mirror, vec3 d, float len, float w) {
  vec3 base = wood(p, w / uScale), v = -d / len;
  vec3 c =
      base * low(vec2((p.x + 3.6) * 5., 17. + (p.y + 2.4) / 2.56 * 16.), vec2(0., 17.), vec2(36., 33.));
  vec2 q = vec2(p.x + .42 * p.y, -.46 * p.y);
  float r = .010 - .012 * p.y;
  float lit =
      max(0., within(q.x + HALF - .067, r) * within(HALF - q.x, r) * within(TOP - .074 - q.y, r) +
                  clear(q, r) - 1.);
  c += lit * (base * SUN * .3904 / PI + shine(vec3(0., 0., 1.), v, .34, .04));
  // 문틈으로 보이는 바깥이 바닥에 번져 비친다.
  float far = max(.05, -p.y), side = .10 + .06 * far, high = .25 + .55 * far;
  float x = mirror.x, z = mirror.y;
  float open = gap(x, side);
  open *= within(TOP - z, high) * smoothstep(-.15, .55, z);
  float f = .04 + .96 * pow(1. - v.z, 5.);
  // 달빛을 받은 오른쪽 문틀도 비친다.
  float near = .03 + .09 * far,
        jamb = max(0., within(HALF - x, near) - within(HALF - x - .16 * d.x / d.y, near)) *
               smoothstep(-.08, .2, z) * clear(vec2(HALF + .034, z - .037), .02 + .1 * far);
  return c + f *
                 (vec3(.095, .165, .245) * max(0., open) +
                  vec3(.55, .95, 1.5) * exp(-.9 * far) * jamb) *
                 (.7 + .3 * noise(vec2(p.x * 60., p.y * 5.)));
}
#include "door.glsl"

// 가로로도 세로로도 고르게 흩어진 여덟 점
const vec2 SPOTS[8] = vec2[](vec2(1., -3.), vec2(-1., 3.), vec2(5., 1.), vec2(-3., -5.), vec2(-5., 5.),
                             vec2(-7., -1.), vec2(3., 7.), vec2(7., -7.));
// 벽과 문틀이 만나는 이음매
float seam(float gap, float g) {
  float w = .0022 + .5 * g;
  return 1. - .75 * .0022 / w * exp(-gap * gap / (w * w));
}
void main() {
  vec2 e = (uv * 2. - 1.) * uHalf;
  vec3 d = vec3(e.x, uTurn.x - e.y * uTurn.y, uTurn.y + e.y * uTurn.x);
  float len = length(d);
  vec3 v = -d / len;
  vec2 n = vec2(uLeaf.y, -uLeaf.x);
  float ws = dot(n, HINGE - uEye.xy) / dot(n, d.xy);
  vec2 hit = uEye.xy + d.xy * ws - HINGE;
  float a = dot(hit, uLeaf), zs = uEye.z + d.z * ws;
  float ga = max(length(vec2(dFdx(a), dFdy(a))), 1e-6),
        gz = max(length(vec2(dFdx(zs), dFdy(zs))), 1e-6);
  float w0 = -uEye.y / d.y, g0 = w0 / uScale;
  vec2 x0 = uEye.xz + d.xz * w0;
  bool inside = uEye.y < -.002;
  float r0 = soft(max(w0, .01));
  float open = inside ? within((HALF - abs(x0.x)) / g0, r0) * within((TOP - x0.y) / g0, r0) *
                            (1. - within(-x0.y / g0, r0))
                      : 1.;
  vec3 c = vec3(0.);
  if (open > 0.) {
    vec4 back = texture(tScene, uv);
    // 문 앞에 난 풀은 투명도에 uMark만큼 뺀 값이 들어 있다. front는 그 풀이 픽셀을 덮은 정도다.
    float front = clamp(-back.a / uMark, 0., 1.);
    float inv = back.a;
    if (inv < 0.) inv = inv + uMark < 4. ? inv + uMark : max(1. / max(ws, .01), -d.z / uEye.z);
    c = veil(back.rgb, d, len, min(400., 1. / max(inv, 1e-5)));
    vec3 blade = c;
    float cover = 0.; // 문짝이 픽셀을 덮은 정도
    // 눈에서 본 방향을 문짝 기준으로 바꾼다.
    vec3 look = vec3(dot(v.xy, uLeaf), v.z, dot(v.xy, n));
    float near = max(ws, .01), r = soft(near);
    if (ws > 0.) {
      vec2 foot = vec2(ga, gz);
      float span =
          within(a / ga + r * 2., r) * within((WIDE - a) / ga, r) * within((2.27 - zs) / gz, r);
      float s = span * within((zs - .008) / gz, r);

      cover = s;
      c *= mix(1., .1, span - s); // 문 아래의 좁은 틈
      // 표시하지 않은 풀은 거리로 앞뒤를 가린다.
      if (back.a > 0.) s *= smoothstep(.965, 1., 1. / (ws * back.a));
      if (s > 0.) {
        Lamp l = lampAt(vec2(a, zs));
        vec3 leaf = vec3(0.);
        // 굴곡을 하나하나 계산하다가, 많이 흐려지거나 문이 거의 옆으로 서면 몰딩 옆면의 어두운 띠만 남긴다.
        float turn = atan(uLeaf.y, uLeaf.x),
              dim = max(smoothstep(6., 10., r), smoothstep(.92, 1.1, turn));
        if (dim < 1.) {
          // 몰딩 가까이에서는 흐려지는 넓이 안의 여덟 점을 평균해 계단을 없앤다.
          vec2 p = vec2(a, zs), way,
               reach = (1. + r) * foot + RISE * abs(look.xy) / max(look.z, .05);
          float at = inset(p, way), room = max(reach.x, reach.y);
          // panel을 한 곳에서만 부르고 횟수를 변수로 두어야 Direct3D가 반복을 모두 펼치느라 오래 걸리지 않는다.
          bool rim = at > -room && at < .06 + room;
          int count = rim ? 8 : 1;
          vec2 u = vec2(dFdx(a), dFdx(zs)), w = vec2(dFdy(a), dFdy(zs));
          float wide = rim ? max(.55, .85 * r) : 0.;
          vec2 size = foot * (rim ? max(.6, .5 * wide) : max(1., r));
          for (int i = 0; i < count; i++) {
            vec2 k = SPOTS[i] / 8. * wide;
            leaf += panel(l, p + k.x * u + k.y * w, look, size, turn, !rim);
          }
          leaf *= (1. - dim) / float(count);
        }
        if (dim > 0.) {
          // 비스듬히 보면 바깥 하늘이 비친다. 반사한 시선이 방 안으로 향하면 비칠 것이 없다.
          float f = (.04 + .96 * pow(1. - abs(look.z), 5.)) *
                    smoothstep(0., .35, (d.y - 2. * dot(d.xy, n) * n.y) / len);
          vec2 k = vec2(max(dot(d.xy, uLeaf), 0.), abs(d.z)) / max(-dot(d.xy, n), .02);
          leaf +=
              dim * (l.front * PAINT + f * SKY * .3) * relief(vec2(a, zs), min(k, 4.), foot * r);
        }
        c = mix(c, veil(leaf, d, len, ws), s);
      }
    }
    // 손잡이
    vec2 mid = HINGE + uLeaf * .846 + n * .055;
    vec3 A = vec3(mid - uLeaf * .0625, 1.04) - uEye, B = vec3(mid + uLeaf * .0625, 1.04) - uEye;
    mat3 M = mat3(1., 0., 0., 0., uTurn.x, uTurn.y, 0., -uTurn.y, uTurn.x);
    vec3 pa = A * M, pb = B * M;
    if (pa.y > .02 && pb.y > .02) {
      Lamp l = lampAt(vec2(.896, 1.04));
      // 받침: 두께 10mm의 원판
      for (int i = 0; i < 2; i++) {
        vec3 pr = (vec3(HINGE + uLeaf * .896 + n * (i == 0 ? .001 : .010), 1.04) - uEye) * M;
        float rr = soft(pr.y), rose = .028 / pr.y * uScale;
        vec2 q = (e - pr.xz / pr.y) * uScale / rose;
        float thin = max(.12, abs(dot(n, normalize(d.xy))));
        q.x /= thin;
        float far = length(q),
              k = within(rose * (1. - far) * far / max(length(vec2(q.x / thin, q.y)), 1e-4), rr) *
                  min(1., rose / rr);
        if (k > 0.) {
          vec3 rim = i == 0 ? vec3(q, .1) : vec3(q * smoothstep(.84, 1., far) * .8, 1.);
          c = mix(c, veil(brass(l, normalize(rim), look), d, len, pr.y), k);
        }
      }
      // 레버: 지름 19mm의 원기둥
      vec2 sa = pa.xz / pa.y, ab = pb.xz / pb.y - sa, q = e - sa;
      float size = max(length(ab), 1e-5), u = dot(q, ab) / (size * size), h = clamp(u, 0., 1.),
            w = mix(pa.y, pb.y, h), rl = soft(w), rad = .0095 / w * uScale,
            across = (ab.x * q.y - ab.y * q.x) / size * uScale, t = clamp(across / rad, -1., 1.),
            arc = sqrt(1. - t * t);
      // 양 끝은 비스듬히 보여 타원이 된다.
      float cap = rad * abs(look.x), end = min(u, 1. - u) * size * uScale + cap * arc;
      float k = rl > 1.5 ? min(1., 1.27 * rad / rl) *
                               smoothstep(rad + rl, max(rad - rl, 0.), length(q - ab * h) * uScale)
                         : within(rad - abs(across), rl) * within(end, rl);
      if (k > 0.) {
        vec3 eye = normalize(vec3(0., look.yz)), m = vec3(0., eye.z, -eye.y) * t + eye * arc;
        // 눈 쪽을 향한 끝의 둥근 단면
        if ((u < .5) == (look.x < 0.))
          m = mix(m, vec3(sign(look.x), 0., .15), within(2. * cap * arc - end, .8));
        m.x += (u < .5 ? -.7 : .2) * smoothstep(.003, 0., min(u, 1. - u) * .125);
        c = mix(c, veil(brass(l, normalize(m), look) + uLever * vec3(1.6, 1.7, 1.9), d, len, w), k);
      }
    }
    // 문 앞에 난 풀. 초점이 흐려지면 덮은 정도도 함께 흐린다.
    if (cover > 0. && zs < .7) {
      if (r > 1.5) {
        front *= .2;
        for (int i = 0; i < 8; i++) {
          float b = r * sqrt((float(i) + .5) / 8.), q = float(i) * 2.39996;
          front +=
              .1 * clamp(-texture(tScene, uv + vec2(cos(q), sin(q)) * b / uSize).a / uMark, 0., 1.);
        }
      }
      c = mix(c, mix(vec3(.0010, .0017, .0014), blade, smoothstep(.9, 1., front)), front * cover);
    }
    // 문틀 안쪽
    if (uEye.y < .158) {
      float w1 = (.16 - uEye.y) / d.y, g = w1 / uScale, r1 = soft(w1);
      vec2 x1 = uEye.xz + d.xz * w1;
      float xl = uEye.x + d.x * (.115 - uEye.y) / d.y;
      float kt = within((x1.y - TOP) / g, r1), kr = within((x1.x - HALF) / g, r1),
            kl = uEye.y < .113 ? within((-HALF - xl) / g, r1) : 0., kf = within(-x1.y / g, r1);
      if (kt > 0.) {
        float w = (TOP - uEye.z) / d.z;
        vec2 p = uEye.xy + d.xy * w;
        c = mix(c,
                veil(TRIM * low(vec2((p.x + HALF) / .976 * 16., 41. + clamp(p.y, 0., .16) * 25.),
                                vec2(0., 41.), vec2(16., 45.)) +
                         (.04 + .6 * pow(1. - abs(v.z), 5.)) * vec3(.10, .15, .22) *
                             mix(.1, 1., gap(x0.x, .15)),
                     d, len, w1),
                kt);
      }
      if (kl > 0.) {
        float w = min((-HALF - uEye.x) / d.x, w1);
        vec2 p = uEye.yz + d.yz * w;
        c = mix(c,
                veil(TRIM * low(vec2(p.y / TOP * 32., 37. + clamp(p.x, 0., .06) * 25.), vec2(0., 37.),
                                vec2(32., 41.)),
                     d, len, w1),
                kl);
      }
      if (kr > 0.) {
        float w = d.x > 0. ? min((HALF - uEye.x) / d.x, w1) : w1;
        vec2 p = uEye.yz + d.yz * w;
        p.x = clamp(p.x, 0., .16);
        float lit = clear(vec2(HALF + .42 * p.x, p.y - .46 * p.x), .012 + g * r1) *
                    smoothstep(-.05, .35, p.y);
        c = mix(c,
                veil(TRIM * low(vec2(p.y / TOP * 32., 33. + p.x * 25.), vec2(0., 33.), vec2(32., 37.)) +
                         lit * (TRIM * SUN * .3564 / PI + shine(vec3(-1., 0., 0.), v, .42, .04)),
                     d, len, w1),
                kr);
      }
      if (kf > 0. && d.z < 0.) {
        float w = -uEye.z / d.z;
        vec2 p = uEye.xy + d.xy * w;
        if (p.y > -.5)
          c = mix(c, veil(floorTone(p, vec2(x0.x, -x0.y), d, len, w), d, len, min(w, w1)), kf);
      }
    }
  }
  if (inside && open < 1.) {
    vec3 wall = vec3(0.);
    float under = within(-x0.y / g0, r0);
    if (under < 1.) {
      float x = abs(x0.x), trim = max(within((.605 - x) / g0, r0) * within((2.385 - x0.y) / g0, r0),
                                      within((.14 - x0.y) / g0, r0));
      vec3 wide = low(vec2((x0.x + 3.6) * 5., x0.y * 5.), vec2(0.), vec2(36., 17.)),
           tight = fine(vec2(96. + (x0.x + .75) * 64., x0.y * 64.), vec2(96., 0.), vec2(192., 160.));
      wall = mix(PLASTER, TRIM, trim) *
             mix(wide, tight, smoothstep(.74, .64, x) * smoothstep(2.48, 2.40, x0.y));
      wall *= mix(1., .55, within((x0.y - 3.4) / g0, r0));
      // 문 둘레의 나무틀과 걸레받이의 이음매
      float g = g0 * r0;
      if (x0.y < 2.39 && x < .61)
        wall *= seam(x - .5, g) * seam(x - .605, g) * seam(x0.y - 2.385, g) *
                (x < .5 ? seam(x0.y - 2.28, g) : 1.);
      else if (x0.y < .2)
        wall *= seam(x0.y - .14, g);
      wall = veil(wall, d, len, w0);
    }
    if (under > 0. && d.z < 0.) {
      float w = -uEye.z / d.z;
      vec2 p = uEye.xy + d.xy * w;
      w = min(w, w0);
      wall = mix(wall, veil(floorTone(p, vec2(x0.x, -x0.y), d, len, w), d, len, w), under);
    }
    c = mix(wall, c, open);
  }
  o = vec4(max(c, 0.), 1.);
}
