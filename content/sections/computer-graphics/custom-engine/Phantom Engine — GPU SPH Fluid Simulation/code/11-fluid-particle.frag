#version 450 core
flat in vec3 centerVS;
flat in vec3 velocityWS;
layout(location=0) out vec4 result;
uniform mat4 projection;
uniform mat4 invProjection;
uniform vec2 viewport;
uniform float radius;
uniform int thicknessPass;
layout(binding=0) uniform sampler2D sceneDepth;
void main() {
    vec2 uv = gl_FragCoord.xy / viewport;
    vec4 farPoint = invProjection * vec4(uv*2-1, 1, 1);
    vec3 ray = normalize(farPoint.xyz / farPoint.w);
    float along = dot(ray, centerVS);
    float discriminant = radius*radius - dot(centerVS,centerVS) + along*along;
    if (discriminant <= 0) discard;
    float halfChord = sqrt(discriminant);
    float nearT = max(along-halfChord, 0.1/max(-ray.z,0.0001));
    float farT = along+halfChord;
    if (farT <= nearT) discard;
    float solidDepth = texture(sceneDepth, uv).r;
    if (solidDepth < 1.0) {
        vec4 solid = invProjection * vec4(uv*2-1, solidDepth*2-1, 1);
        farT = min(farT, dot(solid.xyz/solid.w, ray));
    }
    if (farT <= nearT) discard;
    vec3 hit = ray*nearT;
    vec4 clip = projection*vec4(hit,1);
    gl_FragDepth = clip.z/clip.w*0.5+0.5;

    result = thicknessPass != 0 ? vec4(farT-nearT,0,0,0) : vec4(-hit.z,velocityWS);
}
