#include <metal_stdlib>
using namespace metal;
float2 turn(float2 v,float a){return float2(cos(a)*v.x-sin(a)*v.y,sin(a)*v.x+cos(a)*v.y);}
float ring(float3 p,float angle,float z) {
    p.xy=turn(p.xy,angle);p.xz=turn(p.xz,-.97);p.z-=z;
    float a=atan2(p.y,p.x);
    float2 crossSection=turn(float2(length(p.xy)-1.08,p.z-.12*cos(2*a)),.36*sin(a+.5));
    float2 q=abs(crossSection)-float2(.113,.096);
    return length(max(q,0.))+min(max(q.x,q.y),0.)-.088;
}
float scene(float3 p){return min(ring(p,.66,-.18),ring(p,.62,.26));}
float3 surfaceNormal(float3 p){float2 e=float2(.0004,0);return normalize(float3(scene(p+e.xyy)-scene(p-e.xyy),scene(p+e.yxy)-scene(p-e.yxy),scene(p+e.yyx)-scene(p-e.yyx)));}
float boxLight(float2 d,float2 center,float2 size){float2 delta=d-center;delta.x=atan2(sin(delta.x),cos(delta.x));float2 b=delta/size;b*=b;return exp(-dot(b,b));}
float3 environment(float3 v){
    float2 d=float2(atan2(v.z,v.x),v.y);
    return mix(float3(.008,.02,.03),float3(.20,.48,.50),saturate((v.y+.5)*.72))
      +float3(2.3,2.7,2.8)*boxLight(d,float2(1.1,.37),float2(.48,.21))
      +float3(.48,1.4,1.55)*boxLight(d,float2(-1.,.05),float2(.19,.50))
      +float3(1.2,.82,.60)*boxLight(d,float2(-2.6,-.22),float2(.34,.25))
      +float3(1.4,1.5,1.78)*boxLight(d,float2(2.55,.2),float2(.10,.7));
}
float3 transmit(float3 d,float3 n,float eta){float3 r=refract(d,n,eta);return dot(r,r)<.01 ? reflect(d,n):r;}
kernel void studioOptic(texture2d<float,access::write> out [[texture(0)]], uint2 xy [[thread_position_in_grid]]) {
    float2 size=float2(out.get_width(),out.get_height());if(any(float2(xy)>=size))return;
    float2 uv=(float2(xy)+.5)/size;float2 pos=(uv-float2(.248,.39))*float2(size.x/size.y,-1)*3.15;
    float3 p=float3(pos,4.2),d=normalize(float3(pos*.044,-1));bool hit=false;
    for(int i=0;i<100;i++){float h=scene(p);if(h<.0005){hit=true;break;}p+=d*h*.82;if(p.z< -2.5)break;}
    float wash=exp(-dot((pos-float2(-.95,.75))/1.45,(pos-float2(-.95,.75))/1.45));
    float3 color=mix(float3(.005,.016,.026),float3(.043,.245,.244),wash);
    float2 wave=float2((pos.y-.48*sin(pos.x*1.5)+.12)/.52,(pos.x-2.3)/1.6);
    color+=float3(.07,.26,.28)*exp(-dot(wave,wave));
    if(hit){float3 n=surfaceNormal(p),inside=transmit(d,n,1./1.52),exitPoint=p+inside*.003;float depth=0;
        for(int i=0;i<70;i++){float step=-scene(exitPoint);if(step<.00025&&i>1)break;step=max(.0007,step*.8);exitPoint+=inside*step;depth+=step;if(depth>1.5)break;}
        float3 back=-surfaceNormal(exitPoint);float3 trans=float3(environment(transmit(inside,back,1.49)).r*.75*exp(-depth*.65),environment(transmit(inside,back,1.52)).g*.97,environment(transmit(inside,back,1.55)).b);
        float grazing=1.-saturate(-dot(d,n));color=mix(trans,environment(reflect(d,n))*1.35,.10+.90*pow(grazing,4.))+float3(.026,.085,.09)*grazing;}
    out.write(float4(pow(color/(.78+color),float3(.47)),1),xy);
}
