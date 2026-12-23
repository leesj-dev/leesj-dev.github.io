// 카메라와 달빛. 위쪽은 z축이고, 모든 셰이더가 쓴다.
precision highp float;
precision highp sampler3D;
uniform vec3 uEye;
uniform vec2 uTurn, uHalf;
uniform float uFlip, uTime, uScale;
const float LAKE = -1.55, PI = 3.14159265;
const vec3 SUN = vec3(3.22, 4.06, 5.2), TO_SUN = vec3(-.3564, .8486, .3904),
           AMBIENT = vec3(.058, .104, .140);
vec4 project(vec3 p) {
  if (uFlip > .5) p.z = 2. * LAKE - p.z;
  vec3 d = p - uEye;
  float w = d.y * uTurn.x + d.z * uTurn.y, v = d.z * uTurn.x - d.y * uTurn.y;
  // 가까운 끝이 0.3m보다 짧으면 200m 떨어진 열차에서 깊이가 4cm 넘게 뭉쳐 창문이 깜빡인다.
  return vec4(d.x / uHalf.x, v / uHalf.y, (w * 1200.3 - 720.) / 1199.7, w);
}
