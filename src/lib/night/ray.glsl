// 화면의 한 점에서 나가는 시선. uFlip이면 호수에 뒤집혀 비친 풍경을 본다.
in vec2 uv;
out vec4 o;
vec3 ray() {
  vec2 e = (uv * 2. - 1.) * uHalf;
  vec3 d = vec3(e.x, uTurn.x - e.y * uTurn.y, uTurn.y + e.y * uTurn.x);
  if (uFlip > .5) d.z = -d.z;
  return d / d.y;
}
vec3 eye() {
  return uFlip > .5 ? vec3(uEye.xy, 2. * LAKE - uEye.z) : uEye;
}
vec2 at(float y) {
  vec3 e = eye();
  return e.xz + ray().xz * (y - e.y);
}
