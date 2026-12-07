#version 450 core
in vec2 uv;
out vec4 color;
layout(binding=0) uniform sampler2D surface;
layout(binding=1) uniform sampler2D thickness;
layout(binding=2) uniform sampler2D sceneColor;
layout(binding=3) uniform sampler2D sceneDepth;
layout(binding=4) uniform samplerCube environmentMap;
uniform mat4 invProjection;
uniform mat3 viewToWorld;
uniform vec2 texel;
uniform float speedMax;
uniform int studioMode;
uniform int colorMode;
vec3 studioEnvironment(vec3 dir) {
    vec3 d=normalize(dir);
    vec3 col=mix(vec3(0.095,0.135,0.18),vec3(0.50,0.65,0.78),smoothstep(-0.4,0.95,d.y));

    float key=pow(max(dot(d,normalize(vec3(-0.55,0.80,0.30))),0),24);
    float fill=pow(max(dot(d,normalize(vec3(0.70,0.55,-0.45))),0),15);
    float rim=pow(max(dot(d,normalize(vec3(-0.05,0.65,-0.76))),0),75);
    return clamp(col+key*vec3(0.85,0.82,0.72)+fill*vec3(0.25,0.38,0.52)+rim*vec3(0.65,0.77,0.90),0,1);
}
vec3 positionAt(vec2 tc,float depth) {
    vec4 ray = invProjection*vec4(tc*2-1,1,1);
    return ray.xyz * (depth / -ray.z);
}
float solidLinear(vec2 tc) {
    float d = texture(sceneDepth, tc).r;
    vec4 p = invProjection*vec4(tc*2-1,d*2-1,1);
    return -p.z/p.w;
}
vec3 derivative(vec2 stepUV, vec3 p, float z) {
    float a = texture(surface,uv+stepUV).r;
    float b = texture(surface,uv-stepUV).r;
    if(a > 0 && (b <= 0 || abs(a-z) < abs(b-z)))
        return positionAt(uv+stepUV,a)-p;
    if(b > 0) return p-positionAt(uv-stepUV,b);
    return positionAt(uv+stepUV,z)-p;
}
vec3 speedColor(float speed) {
    float t = clamp(speed/max(speedMax,0.001),0,1);
    vec3 a=vec3(0.035,0.15,0.48), b=vec3(0.02,0.75,0.86);
    vec3 c=vec3(0.98,0.88,0.26), d=vec3(0.95,0.21,0.08);
    return t<0.333333 ? mix(a,b,t*3) : t<0.666667 ? mix(b,c,t*3-1) : mix(c,d,t*3-2);
}
float whitewater(vec4 data, float path) {
    float threshold=max(speedMax,0.001);
    float speedGate=smoothstep(threshold,threshold*1.5,length(data.yzw));
    if(speedGate<=0.0) return 0.0;
    vec2 delta=4.0/vec2(textureSize(sceneDepth,0));
    vec2 offsets[4]=vec2[4](vec2(delta.x,0),vec2(-delta.x,0),vec2(0,delta.y),vec2(0,-delta.y));
    float variation=0.0;
    float weight=0.0;
    for(int i=0;i<4;++i) {
        vec2 tc=uv+offsets[i];
        if(any(lessThan(tc,vec2(0))) || any(greaterThan(tc,vec2(1)))) continue;
        vec4 s=texture(surface,tc);
        if(s.x<=0.0) continue;
        float w=1.0-smoothstep(0.3,1.2,abs(s.x-data.x));
        vec3 dv=(s.yzw-data.yzw)/threshold;
        variation+=w*dot(dv,dv);
        weight+=w;
    }
    float activity=smoothstep(0.055,0.20,sqrt(variation/max(weight,1.0)));
    float thin=1.0-smoothstep(0.45,2.4,path);
    return speedGate*activity*(0.14+0.46*thin);
}
void main() {

    vec2 px=gl_FragCoord.xy;
    if(colorMode!=0 && px.x>=16 && px.x<=236 && px.y>=16 && px.y<=35) {
        if(px.x<18 || px.x>234 || px.y<18 || px.y>33) color=vec4(0.06,0.08,0.11,1);
        else color=vec4(speedColor((px.x-18)/216*speedMax),1);
        return;
    }
    vec3 background = texture(sceneColor,uv).rgb;
    vec4 data = texture(surface,uv);
    if(data.x<=0 || data.x>=solidLinear(uv)) { color=vec4(background,1); return; }
    vec3 p = positionAt(uv,data.x);
    vec3 dx=derivative(vec2(texel.x,0),p,data.x);
    vec3 dy=derivative(vec2(0,texel.y),p,data.x);
    vec3 n = normalize(cross(dx,dy));
    vec3 v = normalize(-p);
    if(dot(n,v)<0) n=-n;
    float f = 0.0204 + 0.9796*pow(1-clamp(dot(n,v),0,1),5);
    vec3 r = reflect(-v,n);
    vec3 refr = refract(-v,n,1.0/1.333);
    float path=0;

    for(int y=-1;y<=1;++y) for(int x=-1;x<=1;++x)
        path += texture(thickness,uv+vec2(x,y)*texel).r;
    path *= 0.30/9.0;
    vec2 offset=(refr.xy+v.xy)*min(path,12.0)*0.007;
    vec2 refrUV=clamp(uv+offset,texel*0.5,1-texel*0.5);
    if(solidLinear(refrUV)<data.x) refrUV=uv;
    vec3 transmitted=texture(sceneColor,refrUV).rgb;
    vec3 reflected=studioMode!=0?studioEnvironment(viewToWorld*r):texture(environmentMap,viewToWorld*r).rgb;

    transmitted=pow(max(transmitted,vec3(0)),vec3(2.2));
    reflected=pow(max(reflected,vec3(0)),vec3(2.2));
    vec3 transmittance=exp(-vec3(0.065,0.021,0.010)*path);
    vec3 water=vec3(0.025,0.19,0.26);
    vec3 base=transmitted*transmittance+water*(1-transmittance);
    vec3 light=normalize(transpose(viewToWorld)*vec3(-0.45,0.85,0.25));
    float spec=pow(max(dot(n,normalize(light+v)),0),110);
    vec3 natural=mix(base,reflected,f)+vec3(0.55,0.68,0.78)*spec*0.32;
    natural=pow(max(natural,vec3(0)),vec3(1.0/2.2));
    vec3 ramp=speedColor(length(data.yzw));
    if(colorMode==1) natural=mix(natural,ramp,0.48*(1-f));
    if(colorMode==2) natural=mix(ramp*(0.68+0.32*max(dot(n,light),0)),reflected,f*0.35)+spec*0.15;
    if(colorMode!=2) {
        float foam=whitewater(data,path);
        vec3 foamColor=vec3(0.90,0.94,0.96)*(0.73+0.27*max(dot(n,light),0.0));
        natural=mix(natural,foamColor,foam);
    }
    color=vec4(clamp(natural,0,1),1);
}
