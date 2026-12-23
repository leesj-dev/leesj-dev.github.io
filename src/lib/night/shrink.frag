precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D tScene;
void main() {
  o = texture(tScene, uv);
}
