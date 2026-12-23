// 풀과 꽃이 받는 빛. 얇아서 뒤에서 온 빛도 비친다.
uniform vec2 uLeaf;
// 문짝 그림자와, 집에 가까워 하늘이 덜 보이는 정도
float open(vec3 p) {
  if (p.y > 1.3) return 1.;
  float reach = .966 * uLeaf.y, k = .966 * uLeaf.x + .42 * reach, a = (p.x + .42 * p.y + .4377) / k;
  float hidden = smoothstep(-.03, .03, a * k) * smoothstep(-.03, .03, (1. - a) * k) *
                 smoothstep(-.03, .03, .115 + reach * clamp(a, 0., 1.) - p.y);
  return 1. - hidden;
}
vec3 leaf(vec3 n, vec3 view, vec3 c, vec3 through, float k, float sun, float sky, float gloss) {
  float nl = dot(n, TO_SUN), nv = dot(n, view);
  vec3 light = (nl * nv > 0. ? c * (1. - k) : through * k) * abs(nl) * SUN / PI * sun;
  vec3 h = normalize(TO_SUN + view);
  light += gloss * pow(abs(dot(n, h)), 70.) * SUN * sun;
  return light + (c * (1. - k) + through * k) * AMBIENT * sky;
}
