// 문짝과 손잡이. 자리는 (경첩에서의 거리, 높이), 방향은 (문 끝 쪽, 위, 방 쪽)으로 적는다.
// 몰딩의 굴곡은 식으로 정하고, 기울어진 면이 받는 빛은 Cycles로 다섯 방향에서 잰 값을 이어 구한다.
uniform float uGloss;
struct Lamp {
  vec3 front, right, left, up, down;
};
Lamp lampAt(vec2 p) {
  vec2 at = vec2(p.x / WIDE, (p.y - .008) / 2.262), size = vec2(16., 24.);
  Lamp l;
  l.front = fine(at * vec2(96., 224.), vec2(0.), vec2(96., 224.));
  l.right = low(vec2(0., 45.) + at * size, vec2(0., 45.), vec2(16., 69.));
  l.left = low(vec2(16., 45.) + at * size, vec2(16., 45.), vec2(32., 69.));
  l.up = low(vec2(0., 69.) + at * size, vec2(0., 69.), vec2(16., 93.));
  l.down = low(vec2(16., 69.) + at * size, vec2(16., 69.), vec2(32., 93.));
  return l;
}
// n 쪽에서 오는 빛. 옆으로 기울어진 방향은 60도 기울여 잰 값과 섞는다.
vec3 glow(Lamp l, vec3 n) {
  float s = dot(n.xy, n.xy);
  if (s < 1e-5) return l.front;
  vec3 side =
      (n.x * n.x * (n.x > 0. ? l.right : l.left) + n.y * n.y * (n.y > 0. ? l.up : l.down)) / s;
  return max(mix(l.front, side, min(1.15, sqrt(s) / .866)), 0.);
}

// 몰딩 안쪽으로 s만큼 들어간 자리의 높이. 둘레의 몰딩은 폭 22mm에 높이 11mm, 가운데 판은 높이 7.7mm이고 모서리가 둥글다.
const float RISE = .011;
float round_(float x) {
  x = 1. - min(x, 1.);
  return sqrt(1. - x * x);
}
float profile(float s) {
  if (s < 0. || (s > .022 && s < .055)) return 0.;
  if (s < .055) return .005 + .006 * round_(min(s, .022 - s) / .006);
  return .0034 + .0043 * round_((s - .055) / .0043);
}
// 가장 가까운 몰딩 테두리에서 안으로 들어간 거리와, 그 거리가 늘어나는 방향
float inset(vec2 p, out vec2 way) {
  bool up = p.y > 1.05;
  vec2 q = p - vec2(p.x > .483 ? .682 : .284, up ? 1.6 : .6),
       s = vec2(.154, up ? .48 : .38) - abs(q);
  way = s.x < s.y ? vec2(-sign(q.x), 0.) : vec2(0., -sign(q.y));
  return min(s.x, s.y);
}
float height(vec2 p) {
  vec2 way;
  return profile(inset(p, way));
}
// 문 끝 쪽에서 비스듬히 드는 빛을 x에 있는 턱이 가리는 기울기
float slant(vec2 p, float t, float x, float rise) {
  return p.x < x ? max(0., rise - t) / (x - p.x + .0015) : 0.;
}

// 문짝 위 p의 빛깔. foot은 한 픽셀이 덮는 넓이다. 이보다 가는 굴곡은 평균 기울기로 계산해 반짝이지 않게 한다.
// 몰딩에서 떨어진 자리(plain)에서는 높이가 일정하므로 찾지 않는다.
vec3 panel(Lamp l, vec2 p, vec3 v, vec2 foot, float turn, bool plain) {
  // 시선을 따라 내려가며 굴곡과 처음 만나는 높이 t를 찾는다.
  vec2 slide = v.xy / max(v.z, .05);
  float t = 0.;
  if (plain)
    t = height(p);
  else if (max(abs(slide.x), abs(slide.y)) * RISE > .3 * min(foot.x, foot.y)) {
    float gap = RISE / 7., low_ = RISE;
    for (int i = 0; i < 7 && height(p + low_ * slide) < low_; i++) low_ -= gap;
    float high = min(low_ + gap, RISE);
    for (int i = 0; i < 3; i++) {
      float mid = (low_ + high) * .5;
      if (height(p + mid * slide) >= mid)
        low_ = mid;
      else
        high = mid;
    }
    t = max(low_, 0.);
    p += t * slide;
  }
  vec2 way;
  float s = inset(p, way), e = max(.0004, .6 * (way.x != 0. ? foot.x : foot.y));
  vec3 n = vec3(0., 0., 1.);
  if (!plain) {
    n = normalize(vec3(-way * (profile(s + e) - profile(s - e)) / (2. * e), 1.));
    // 시선 반대쪽을 향한 면은 보이지 않는다.
    n = mix(vec3(0., 0., 1.), n, smoothstep(-.05, .25, dot(n, v)));
  }
  // 붓으로 칠한 결
  float fade = 1. - smoothstep(.3, 1.2, foot.x * 320.);
  if (fade > 0.)
    n.xy +=
        fade * vec2(.09, .03) *
        (vec2(noise(vec2(p.x * 320., p.y * 26.)), noise(vec2(p.x * 190. + 7., p.y * 40.))) - .5);
  n = normalize(n);

  // 몰딩이 드리우는 그림자. 빛은 문이 열린 각도 안에서만 들어온다.
  float row = p.y > 1.05 ? 1.12 : .22, end = p.y > 1.05 ? 2.08 : .98, high = 0.;
  float outer = within(p.y - row, .008) * within(end - p.y, .008),
        inner = within(p.y - row - .055, .008) * within(end - .055 - p.y, .008);
  for (int i = 0; i < 2; i++) {
    float x = i == 0 ? .13 : .528;
    high = max(high, outer * max(slant(p, t, x, .011), slant(p, t, x + .286, .011)));
    high = max(high, inner * slant(p, t, x + .055, .0077));
  }
  float rim = cos(min(turn + .8, 1.45)),
        seen = clamp((1. / sqrt(1. + high * high) - rim) / (1. - rim), 0., 1.);
  float r = dot(l.right, vec3(.33)), q = dot(l.left, vec3(.33));
  float light = mix(1., seen, clamp((r - q) / (r + q), 0., 1.));
  // 오목한 구석
  if (s < 0.) light *= 1. - .5 * exp(s / .0045);
  if (s > .022 && s < .055)
    light *= (1. - .5 * exp((.022 - s) / .0045)) * (1. - .4 * exp((s - .055) / .0045));
  light *= mix(.4, 1., smoothstep(0., .5, p.y)); // 아래쪽은 풀이 빛을 가린다.
  // 손잡이가 드리우는 그림자
  vec2 k = p - vec2(.896, 1.04), b = vec2(max(abs(p.x - .82) - .06, 0.), p.y - 1.035);
  light *= 1. - .6 * exp(-max(0., length(k) - .028 - .010 * smoothstep(.01, -.02, k.x)) / .007);
  light *= 1. - .25 * exp(-dot(b, b) / .0012);

  vec3 back = reflect(-v, n);
  float f = .04 + .6 * pow(1. - max(dot(n, v), 0.), 5.);
  vec3 paint = PAINT * (.94 + .12 * noise(p * vec2(9., 4.)));
  return light * (glow(l, n) * paint + f * uGloss * (back.z > 0. ? glow(l, back) : l.left));
}
// 황동. 문짝 쪽으로 반사한 시선에는 문짝이 비친다.
vec3 brass(Lamp l, vec3 n, vec3 v) {
  vec3 back = reflect(-v, n);
  float level = exp(-2.5 * back.y * back.y); // 밝은 바깥은 눈높이에 있다.
  return BRASS *
         mix(l.front * PAINT, glow(l, back) * uGloss * .75 * level, smoothstep(-.2, .15, back.z));
}
