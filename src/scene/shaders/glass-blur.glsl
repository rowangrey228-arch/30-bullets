// Blurs a picture in one direction. Two of these, one across and one down, blur it evenly.
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D picture;
uniform vec2 stride;

void main() {
  color = textureLod(picture, uv, 0.0) * 0.1964825;
  color += (textureLod(picture, uv + stride * 1.4117647, 0.0) + textureLod(picture, uv - stride * 1.4117647, 0.0)) * 0.2969070;
  color += (textureLod(picture, uv + stride * 3.2941176, 0.0) + textureLod(picture, uv - stride * 3.2941176, 0.0)) * 0.0944704;
  color += (textureLod(picture, uv + stride * 5.1764706, 0.0) + textureLod(picture, uv - stride * 5.1764706, 0.0)) * 0.0103814;
}
