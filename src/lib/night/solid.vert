#include "view.glsl"

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aTone;
uniform float uTrain;
out vec3 tone;
out float w;
void main() {
  gl_Position = project(aPos + vec3(uTrain * aTone.w, 0, 0));
  w = gl_Position.w;
  tone = aTone.rgb;
}
