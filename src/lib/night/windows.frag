precision highp float;
in vec3 tone;
in vec2 at;
flat in vec2 size;
out vec4 o;
// 색 보정이 어두운 쪽을 크게 끌어올리므로, 제곱해 두어야 가장자리의 밝기가 고르게 변한다.
void main() {
  vec2 c = clamp(min(at + .5, size) - max(at - .5, -size), 0., 1.);
  o = vec4(tone, pow(c.x * c.y, 2.));
}
