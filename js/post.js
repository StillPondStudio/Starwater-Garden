/* Glow, mist and the film response. */
import { gl, Prog, target, freeTarget, bindTarget } from './gl.js';
import { FAST as HASH, SKYUV } from './glsl.js';
import { FS_VERT, fsq } from './sky.js';
export class Post {
  constructor() {
    this.pDown = new Prog('down', FS_VERT, `in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uTx;uniform float uFirst;vec3 s(vec2 d){vec3 c=texture(uTex,vUV+d*uTx).rgb;if(!(c.r+c.g+c.b>=0.&&c.r+c.g+c.b<1e6))c=vec3(0);c=min(c,vec3(60.));if(uFirst>.5)c/=1.+max(c.r,max(c.g,c.b))*.25;return c;}void main(){vec3 c=s(vec2(0))*.125;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;c+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;c+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125;if(uFirst>.5)c/=max(1.-max(c.r,max(c.g,c.b))*.25,.02);o=vec4(max(c,0.),1.);}`);
    this.pUp = new Prog('up', FS_VERT, `in vec2 vUV;out vec4 o;uniform sampler2D uTex;uniform vec2 uTx;void main(){vec3 c=texture(uTex,vUV).rgb*4.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){if(i==0&&j==0)continue;c+=texture(uTex,vUV+vec2(i,j)*uTx).rgb*((i==0||j==0)?2.:1.);}o=vec4(c/16.,1.);}`);
    /* soft shade where surfaces meet, measured from the depth picture */
    this.pAO = new Prog('ao', FS_VERT, `${HASH}in vec2 vUV;out vec4 o;uniform sampler2D uDepth;uniform mat4 uIVP;uniform vec3 uCam;uniform vec2 uTx,uSpan;uniform float uSeed;
vec3 wp(vec2 u){vec4 q=uIVP*vec4(vec3(u,textureLod(uDepth,u,0.).r)*2.-1.,1.);return q.xyz/q.w;}
void main(){float z=textureLod(uDepth,vUV,0.).r;if(z>.99999){o=vec4(1);return;}vec3 P=wp(vUV);float d=length(P-uCam);if(d>45.){o=vec4(1);return;}vec3 a=wp(vUV+vec2(uTx.x,0))-P,b=P-wp(vUV-vec2(uTx.x,0)),c=wp(vUV+vec2(0,uTx.y))-P,e=P-wp(vUV-vec2(0,uTx.y));vec3 dx=dot(a,a)<dot(b,b)?a:b,dy=dot(c,c)<dot(e,e)?c:e;vec3 N=normalize(cross(dx,dy));if(dot(N,uCam-P)<0.)N=-N;
 float R=mix(.16,.75,smoothstep(.6,9.,d));vec2 sc=uSpan*R/d;float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u)*6.2831;float occ=0.;for(int i=0;i<12;i++){float r=sqrt((float(i)+.6)/12.);float t=j+float(i)*2.39996;vec3 v=wp(vUV+vec2(cos(t),sin(t))*r*sc)-P;float l=length(v)+1e-5;occ+=max(dot(v/l,N)-.16,0.)/(1.+pow(l/R,3.)*1.6);}o=vec4(vec3(clamp(1.-occ/12.*2.3,0.,1.)),1.);}`);
    /* shafts: how much open sky lies between each point and the sun */
    this.pRay = new Prog('ray', FS_VERT, `${HASH}in vec2 vUV;out vec4 o;uniform sampler2D uDepth;uniform vec3 uSunS;uniform float uAsp;void main(){vec2 d=(uSunS.xy-vUV);float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u);float s=0.,w=0.;for(int i=0;i<22;i++){float t=(float(i)+j)/22.;vec2 u=vUV+d*t*min(1.,.75/length(d*vec2(uAsp,1.)));float k=1.-t*.6;w+=k;if(max(abs(u.x-.5),abs(u.y-.5))<.5)s+=k*step(.99999,textureLod(uDepth,u,0.).r);else s+=k*.6;}float r=length(d*vec2(uAsp,1.));o=vec4(vec3(s/w*exp(-r*2.1)*uSunS.z),1.);}`);
    this.pFinal = new Prog('final', FS_VERT, `${HASH}${SKYUV}
in vec2 vUV;out vec4 o;uniform sampler2D uTex,uDepth,uBloom,uSky,uAO,uRay;uniform vec2 uATx;uniform mat4 uIVP;uniform vec3 uCam,uLd,uLc,uStarAmb,uLampC;uniform vec4 uLamp[14];uniform vec4 uWind;uniform float uT,uMist,uScot,uLong,uAsp,uFade,uSeed;
vec3 agx(vec3 v){const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=a*max(v,1e-10);v=clamp((log2(v)+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
 v=pow(max(v,0.),vec3(1.26));v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.20);
 const mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(b*v,0.,1.);}
void main(){vec3 c=texture(uTex,vUV).rgb;if(!(c.r+c.g+c.b>=0.&&c.r+c.g+c.b<1e6))c=vec3(.02);float z=texture(uDepth,vUV).r;vec4 q=uIVP*vec4(vec3(vUV,z)*2.-1.,1.);vec3 P=q.xyz/q.w;vec3 d=P-uCam;float L=length(d);d/=L;bool sky=z>.99999;if(sky)L=1500.;else{vec2 t=uATx*.9;float ao=(texture(uAO,vUV+t*vec2(1,.5)).r+texture(uAO,vUV+t*vec2(-.5,1)).r+texture(uAO,vUV+t*vec2(-1,-.5)).r+texture(uAO,vUV+t*vec2(.5,-1)).r)*.25;c*=mix(1.,ao,.82*smoothstep(45.,25.,L)*smoothstep(6.,1.5,dot(c,vec3(.33))));}
 /* air: thin haze that thickens toward the ground, and slow banks of mist over grass and water */
 float hs=9.;float a0=.00042+.0011*uMist;float y0=max(uCam.y,0.);float k=d.y/hs;float od=a0*exp(-y0/hs)*(abs(k)<1e-5?L:(1.-exp(-clamp(k*L,-20.,40.)))/k);
 float mist=0.;if(uMist>.01){float tb=min(L,70.);float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u+uint(uSeed));float pt=0.;for(int i=0;i<7;i++){float f=(float(i)+j)/7.;float t=tb*f*f;float dt=t-pt;pt=t;vec3 p=uCam+d*t;if(p.y>3.2)continue;float n=n3(vec3(p.xz*.16+uWind.xy*uT*-.05,p.y*.5+uT*.02))*.65+n3(vec3(p.xz*.47-uT*.03,p.y+3.))*.35;float w=exp(-dot(p.xz-vec2(-1.,1.),p.xz-vec2(-1.,1.))/420.);mist+=dt*exp(-max(p.y,0.)*1.7)*smoothstep(.42,.80,n)*(.25+.75*w);}mist*=.030*uMist;}
 float T=exp(-od-mist);vec3 up=textureLod(uSky,skyUV(vec3(0,1,0)),4.).rgb,hz=textureLod(uSky,skyUV(normalize(vec3(d.x,.12,d.z))),3.).rgb;float mu=dot(d,uLd);float hg=.0796*(1.-.49)/pow(1.49-1.4*mu,1.5);vec3 air=mix(up,hz,.7)+uStarAmb*.16+uLc*hg*.55;c=mix(air,c,T);
 /* lantern light caught in the air: the inverse square law summed along the view */
 vec3 g=vec3(0);for(int i=0;i<14;i++){if(uLamp[i].w<=0.)continue;vec3 l=uLamp[i].xyz-uCam;float t0=dot(l,d);float h=sqrt(max(dot(l,l)-t0*t0,.0025));g+=uLamp[i].w*(atan((L-t0)/h)-atan(-t0/h))/h;}c+=uLampC*g*(.00010+.00034*uMist);
 c+=uLc*texture(uRay,vUV).r*(.018+.055*uMist);
 vec3 b=texture(uBloom,vUV).rgb;c=mix(c,b,.055)+b*.012;
 /* in the dark the rods take over: colour fades and blue-green looks brighter (the Purkinje shift) */
 float Y=dot(c,vec3(.2126,.7152,.0722)),Sc=dot(c,vec3(.06,.50,.55));float rod=uScot*mix(.86,.38,uLong)*smoothstep(.16,.002,Y);c=mix(c,Sc*vec3(.80,.97,1.26),rod);c*=mix(vec3(1.),vec3(.80,.95,1.24),uScot*.75*(1.-smoothstep(.01,.55,Y)));
 vec2 v=(vUV-.5)*vec2(uAsp,1.);c*=1.-.20*smoothstep(.35,1.05,length(v));
 c=agx(c*1.18);float n=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*8191u+uint(uSeed)*7919u)+h1(uint(gl_FragCoord.x)*3u+uint(gl_FragCoord.y)*5003u+uint(uSeed)*104729u)-1.;c+=n*(1.5/255.+.006*uScot*(1.-dot(c,vec3(.333))));o=vec4(c*uFade,1.);}`);
  }
  resize(w, h) { (this.lv || []).forEach(freeTarget); [this.ao, this.ray].forEach(freeTarget); this.ao = target(w >> 1, h >> 1, { color: 'rgba8' }); this.ray = target(w >> 2, h >> 2, { color: 'rgba8' }); this.lv = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && a > 8 && b > 8; i++, a >>= 1, b >>= 1) this.lv.push(target(a, b)); }
  shade(depth, cam, ivp, asp, L, on) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); const k = 1 / Math.tan(cam.fov / 2) / 2; bindTarget(this.ao); this.pAO.use({ uDepth: depth, uIVP: ivp, uCam: cam.eye, uTx: [1 / this.ao.w, 1 / this.ao.h], uSpan: [k / asp, k] }); fsq();
    const v = cam.vp, w = v[3] * L[0] + v[7] * L[1] + v[11] * L[2], x = (v[0] * L[0] + v[4] * L[1] + v[8] * L[2]) / w * .5 + .5, y = (v[1] * L[0] + v[5] * L[1] + v[9] * L[2]) / w * .5 + .5, f = on && w > .05 ? Math.min(1, (w - .05) * 2.5) : 0; bindTarget(this.ray); this.pRay.use({ uDepth: depth, uSunS: [x, y, f], uAsp: asp }); fsq();
  }
  bloom(src, w, h) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); let t = src, tw = w, th = h; this.lv.forEach((l, i) => { bindTarget(l); this.pDown.use({ uTex: t, uTx: [1 / tw, 1 / th], uFirst: i ? 0 : 1 }); fsq(); t = l.c; tw = l.w; th = l.h; }); gl.enable(gl.BLEND); gl.blendColor(.62, .62, .62, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE_MINUS_CONSTANT_COLOR); for (let i = this.lv.length - 2; i >= 0; i--) { const s = this.lv[i + 1]; bindTarget(this.lv[i]); this.pUp.use({ uTex: s.c, uTx: [1 / s.w, 1 / s.h] }); fsq(); } gl.disable(gl.BLEND); return this.lv[0].c; }
}
