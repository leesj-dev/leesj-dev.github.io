// 한 방향으로 흐린다. 가로와 세로로 두 번 거친다.
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D tScene;
uniform vec2 uStep;
uniform float uSigma;
void main() {
  vec3 c = vec3(0);
  float t = 0.;
  int n = int(ceil(uSigma * 2.6));
  for (int i = -n; i <= n; i++) {
    float g = exp(-.5 * float(i * i) / (uSigma * uSigma));
    c += g * texture(tScene, uv + uStep * float(i)).rgb;
    t += g;
  }
  o = vec4(c / t, 1);
}
