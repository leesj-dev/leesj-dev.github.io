// 꼭짓점에서 계산한 색을 그대로 칠한다. 투명도에는 거리의 역수를 넣어 초점 흐림에 쓴다.
precision highp float;
in vec3 tone;
in float w;
out vec4 o;
void main() {
  o = vec4(tone, 1. / w);
}
