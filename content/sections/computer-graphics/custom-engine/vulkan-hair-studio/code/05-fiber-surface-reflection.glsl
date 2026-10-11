// Source: shaders/hair_surface_brdf.glsl
// Selected implementation excerpt

vec3 vhFiberSurfaceNormal(vec3 V,vec3 T,float h){
    T=normalize(T); V=normalize(V);
    vec3 Vn=V-T*dot(V,T);
    if(dot(Vn,Vn)<1e-10){
        vec3 ref=abs(T.y)<0.9?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0);
        Vn=normalize(cross(cross(T,ref),T));
    }else Vn=normalize(Vn);
    vec3 S=normalize(cross(T,Vn));
    return normalize(vhSafeSqrt(1.0-clamp(h*h,0.0,1.0))*Vn+h*S);
}

float vhAnisoGgxD(vec3 N,vec3 X,vec3 Y,vec3 H,float ax,float ay){
    float NoH=max(dot(N,H),0.0);
    if(NoH<=0.0) return 0.0;
    float hx=dot(H,X),hy=dot(H,Y);
    float q=hx*hx/(ax*ax)+hy*hy/(ay*ay)+NoH*NoH;
    return 1.0/(VH_PI*ax*ay*q*q);
}
float vhAnisoLambda(vec3 N,vec3 X,vec3 Y,vec3 W,float ax,float ay){
    float NoW=max(dot(N,W),1e-5);
    float wx=dot(W,X),wy=dot(W,Y);
    float a2=(ax*wx)*(ax*wx)+(ay*wy)*(ay*wy);
    return 0.5*(sqrt(1.0+a2/(NoW*NoW))-1.0);
}
float vhSchlickScalar(float cosTheta,float f0){
    float m=pow(1.0-clamp(cosTheta,0.0,1.0),5.0);
    return f0+(1.0-f0)*m;
}
