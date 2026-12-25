/* Mist and glow, the settling of many quick frames into one sharp picture, and the film response. */
import { gl, Prog, tex, target, freeTarget, bindTarget } from './gl.js';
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
 float R=mix(.16,.75,smoothstep(.6,9.,d));vec2 sc=uSpan*R/d;float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u+uint(uSeed)*15731u)*6.2831;float occ=0.;for(int i=0;i<12;i++){float r=sqrt((float(i)+.6)/12.);float t=j+float(i)*2.39996;vec3 v=wp(vUV+vec2(cos(t),sin(t))*r*sc)-P;float l=length(v)+1e-5;occ+=max(dot(v/l,N)-.16,0.)/(1.+pow(l/R,3.)*1.6);}o=vec4(vec3(clamp(1.-occ/12.*2.3,0.,1.)),1.);}`);
    /* shafts: how much open sky lies between each point and the sun */
    this.pRay = new Prog('ray', FS_VERT, `${HASH}in vec2 vUV;out vec4 o;uniform sampler2D uDepth;uniform vec3 uSunS;uniform float uAsp,uSeed;void main(){vec2 d=(uSunS.xy-vUV);float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u+uint(uSeed)*15731u);float s=0.,w=0.;for(int i=0;i<22;i++){float t=(float(i)+j)/22.;vec2 u=vUV+d*t*min(1.,.75/length(d*vec2(uAsp,1.)));float k=1.-t*.6;w+=k;if(max(abs(u.x-.5),abs(u.y-.5))<.5)s+=k*step(.99999,textureLod(uDepth,u,0.).r);else s+=k*.6;}float r=length(d*vec2(uAsp,1.));o=vec4(vec3(s/w*exp(-r*2.1)*uSunS.z),1.);}`);
    /* the air between you and everything else. Alpha says how much of the stars shows through, and is nothing where something stands in front of the sky */
    this.pAir = new Prog('air', FS_VERT, `${HASH}${SKYUV}
in vec2 vUV;out vec4 o;uniform sampler2D uTex,uDepth,uSky,uAO,uRay;uniform vec2 uATx;uniform mat4 uIVP;uniform vec3 uCam,uLd,uLc,uStarAmb,uLampC;uniform vec4 uLamp[14];uniform vec4 uWind;uniform float uT,uMist,uSeed;
void main(){vec3 c=texture(uTex,vUV).rgb;if(!(c.r+c.g+c.b>=0.&&c.r+c.g+c.b<1e6))c=vec3(.02);float z=textureLod(uDepth,vUV,0.).r;vec4 q=uIVP*vec4(vec3(vUV,z)*2.-1.,1.);vec3 P=q.xyz/q.w;vec3 d=P-uCam;float L=length(d);d/=L;bool sky=z>.99999;if(sky)L=1500.;else{vec2 t=uATx*.9;float ao=(textureLod(uAO,vUV+t*vec2(1,.5),0.).r+textureLod(uAO,vUV+t*vec2(-.5,1),0.).r+textureLod(uAO,vUV+t*vec2(-1,-.5),0.).r+textureLod(uAO,vUV+t*vec2(.5,-1),0.).r)*.25;c*=mix(1.,ao,.82*smoothstep(45.,25.,L)*smoothstep(6.,1.5,dot(c,vec3(.33))));}
 /* air: thin haze that thickens toward the ground, and slow banks of mist over grass and water */
 float hs=9.;float a0=.00042+.0011*uMist;float y0=max(uCam.y,0.);float k=d.y/hs;float od=a0*exp(-y0/hs)*(abs(k)<1e-5?L:(1.-exp(-clamp(k*L,-20.,40.)))/k);
 float mist=0.;if(uMist>.01){float tb=min(L,70.);float j=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4099u+uint(uSeed));float pt=0.;for(int i=0;i<7;i++){float f=(float(i)+j)/7.;float t=tb*f*f;float dt=t-pt;pt=t;vec3 p=uCam+d*t;if(p.y>3.2)continue;float n=n3(vec3(p.xz*.16+uWind.xy*uT*-.05,p.y*.5+uT*.02))*.65+n3(vec3(p.xz*.47-uT*.03,p.y+3.))*.35;float w=exp(-dot(p.xz-vec2(-1.,1.),p.xz-vec2(-1.,1.))/420.);mist+=dt*exp(-max(p.y,0.)*1.7)*smoothstep(.42,.80,n)*(.25+.75*w);}mist*=.030*uMist;}
 float T=exp(-od-mist);vec3 up=textureLod(uSky,skyUV(vec3(0,1,0)),4.).rgb,hz=textureLod(uSky,skyUV(normalize(vec3(d.x,.12,d.z))),3.).rgb;float mu=dot(d,uLd);float hg=.0796*(1.-.49)/pow(1.49-1.4*mu,1.5);vec3 air=mix(up,hz,.7)+uStarAmb*.16+uLc*hg*.55;c=mix(air,c,T);
 /* lantern light caught in the air: the inverse square law summed along the view */
 vec3 g=vec3(0);for(int i=0;i<14;i++){if(uLamp[i].w<=0.)continue;vec3 l=uLamp[i].xyz-uCam;float t0=dot(l,d);float h=sqrt(max(dot(l,l)-t0*t0,.0025));g+=uLamp[i].w*(atan((L-t0)/h)-atan(-t0/h))/h;}c+=uLampC*g*(.00010+.00034*uMist);
 c+=uLc*textureLod(uRay,vUV,0.).r*(.018+.055*uMist);
 /* squeezed into 0 to 1 so that one bright lantern cannot outvote its neighbours when frames are blended */
 c=max(c,0.);o=vec4(c/(1.+max(c.r,max(c.g,c.b))),sky?T:0.);}`);
    /* Settling. Each frame is drawn small and very slightly shifted, so every one catches different points of the scene. Here the new points are added to the full-size picture
       built from the frames before it, found again wherever you have since moved or turned. Anything that no longer fits what the new frame shows nearby is let go. */
    this.pSettle = new Prog('settle', FS_VERT, `in vec2 vUV;layout(location=0) out vec4 o;layout(location=1) out float oN;uniform sampler2D uCur,uDepth,uHist,uCnt,uMove,uMove0;uniform mat4 uRe;uniform vec2 uJit,uSz,uOut,uHsz;uniform float uNew,uLen;
vec3 ycc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25)));}
vec3 rgb(vec3 y){float t=y.x-y.z;return vec3(t+y.y,y.x+y.z,t-y.y);}
/* the old picture, read between its points without softening it (Catmull-Rom) */
vec4 old(vec2 uv){vec2 p=uv*uHsz,c=floor(p-.5)+.5,f=p-c;vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d,t=(c+d/m)/uHsz,t0=(c-1.)/uHsz,t3=(c+2.)/uHsz;
 vec4 r=textureLod(uHist,vec2(t.x,t0.y),0.)*m.x*a.y+textureLod(uHist,vec2(t0.x,t.y),0.)*a.x*m.y+textureLod(uHist,t,0.)*m.x*m.y+textureLod(uHist,vec2(t3.x,t.y),0.)*e.x*m.y+textureLod(uHist,vec2(t.x,t3.y),0.)*m.x*e.y;return max(r/(m.x*a.y+a.x*m.y+m.x*m.y+e.x*m.y+m.x*e.y),0.);}
void main(){vec2 p=vUV*uSz-uJit,k=uOut/uSz;ivec2 c=ivec2(floor(p)),mx=ivec2(uSz)-1;
 vec4 s0=vec4(0),s1=vec4(0);float w0=0.,w1=0.,zn=1.,alo=1.,ahi=0.;vec3 m1=vec3(0),m2=vec3(0);ivec2 qn=clamp(c,ivec2(0),mx);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 q=c+ivec2(i,j);vec2 d=vec2(q)+.5-p;q=clamp(q,ivec2(0),mx);vec4 s=texelFetch(uCur,q,0);float r2=dot(d,d),a=exp(-1.7*r2),b=exp(-2.29*dot(d*k,d*k));s0+=s*a;w0+=a;s1+=s*b;w1+=b;vec3 y=ycc(s.rgb);m1+=y;m2+=y*y;alo=min(alo,s.a);ahi=max(ahi,s.a);if(i*j!=0||i==j){float z=texelFetch(uDepth,q,0).r;if(z<zn){zn=z;qn=q;}}}
 vec4 now=s0/w0;vec4 u=uRe*vec4(vec3(vUV,zn)*2.-1.,1.);vec2 was=u.xy/u.w*.5+.5;
 /* animals carry their own movement; and where one has just stepped away, what it hid is seen for the first time */
 vec4 mv=texelFetch(uMove,qn,0);bool bare=false;if(mv.a>.5)was=vUV-mv.xy;else{vec4 m0=texelFetch(uMove0,clamp(ivec2(was*uSz),ivec2(0),mx),0);bare=m0.a>.5&&m0.b*uOut.y>.5;}
 if(uNew>.5||bare||u.w<=0.||was.x<0.||was.y<0.||was.x>1.||was.y>1.){o=now;oN=min(w1/uLen,1.);return;}
 vec4 h=old(was);float n=textureLod(uCnt,was,0.).r*uLen,v=length((was-vUV)*uOut),still=1.-smoothstep(.02,1.2,v);
 vec3 mu=m1/9.,sg=sqrt(max(m2/9.-mu*mu,0.)),y=ycc(h.rgb)-mu,e=abs(y)/(sg*mix(1.15,2.4,still)+.0015);float m=max(e.x,max(e.y,e.z));if(m>1.){h.rgb=max(rgb(mu+y/m),0.);n*=mix(1.,.35,clamp((m-1.)*.6,0.,1.));}h.a=clamp(h.a,alo,ahi);
 /* where the view has held still long enough, each new point sharpens only the spot it fell on; where things move, every spot is refreshed alike, softly */
 n=min(n,uLen*mix(.4,1.,still));float t=smoothstep(.12,.6,n/uLen),w=mix(1.372/(k.x*k.y),w1,t);now=mix(now,s1/w1,t);float al=w/(n+w);o=mix(h,now,al);oN=min((n+w)/uLen,1.);}`);
    /* the film: sharpened a little, the stars laid in at full size, then glow, night vision, vignette, tone and grain */
    this.pFilm = new Prog('film', FS_VERT, `${HASH}
in vec2 vUV;out vec4 o;uniform sampler2D uTex,uStars,uBloom;uniform float uScot,uLong,uAsp,uFade,uSeed,uSharp;
vec3 agx(vec3 v){const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=a*max(v,1e-10);v=clamp((log2(v)+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
 v=pow(max(v,0.),vec3(1.26));v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.20);
 const mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(b*v,0.,1.);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),mx=textureSize(uTex,0)-1;vec4 h=texelFetch(uTex,min(p,mx),0);vec3 a=texelFetch(uTex,clamp(p+ivec2(0,1),ivec2(0),mx),0).rgb,b_=texelFetch(uTex,clamp(p-ivec2(0,1),ivec2(0),mx),0).rgb,d=texelFetch(uTex,clamp(p+ivec2(1,0),ivec2(0),mx),0).rgb,e=texelFetch(uTex,clamp(p-ivec2(1,0),ivec2(0),mx),0).rgb;
 /* contrast adaptive sharpening: strongest where it is soft, never past the brightest and darkest neighbour */
 vec3 lo=min(h.rgb,min(min(a,b_),min(d,e))),hi=max(h.rgb,max(max(a,b_),max(d,e)));vec3 w=-sqrt(clamp(min(lo,1.-hi)/max(hi,1e-4),0.,1.))*uSharp;vec3 c=clamp((h.rgb+(a+b_+d+e)*w)/(1.+4.*w),lo,hi);
 c/=max(1.-max(c.r,max(c.g,c.b)),.0008);c+=texelFetch(uStars,min(p,mx),0).rgb*h.a;
 vec3 b=textureLod(uBloom,vUV,0.).rgb;c=mix(c,b,.055)+b*.012;
 /* in the dark the rods take over: colour fades and blue-green looks brighter (the Purkinje shift) */
 float Y=dot(c,vec3(.2126,.7152,.0722)),Sc=dot(c,vec3(.06,.50,.55));float rod=uScot*mix(.86,.38,uLong)*smoothstep(.16,.002,Y);c=mix(c,Sc*vec3(.80,.97,1.26),rod);c*=mix(vec3(1.),vec3(.80,.95,1.24),uScot*.75*(1.-smoothstep(.01,.55,Y)));
 vec2 v=(vUV-.5)*vec2(uAsp,1.);c*=1.-.20*smoothstep(.35,1.05,length(v));
 c=agx(c*1.18);float n=h1(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*8191u+uint(uSeed)*7919u)+h1(uint(gl_FragCoord.x)*3u+uint(gl_FragCoord.y)*5003u+uint(uSeed)*104729u)-1.;c+=n*(1.5/255.+.006*uScot*(1.-dot(c,vec3(.333))));o=vec4(c*uFade,1.);}`);
  }
  /* the full-size pictures: two that take turns holding the settled view, and one for the stars. After a change of size the old view is read once more, so nothing flashes */
  full(W, H) { const two = () => { const t = target(W, H), n = tex(W, H, 'r16f', { nearest: false }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, n, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); t.n = n; return t; }; if (this.was) this.drop(this.now); else if (this.now) this.was = this.now; if (this.next) this.drop(this.next); this.now = two(); this.next = two(); freeTarget(this.stars); this.stars = target(W, H); }
  drop(t) { gl.deleteTexture(t.n); freeTarget(t); }
  settle(u, w, h) { const from = this.was || this.now, to = this.was ? this.now : this.next; bindTarget(to); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.pSettle.use({ uCur: this.air.c, uHist: from.c, uCnt: from.n, uHsz: [from.w, from.h], uSz: [w, h], uOut: [to.w, to.h], ...u }); fsq(); if (this.was) { this.drop(this.was); this.was = null; } else { this.next = from; this.now = to; } return to; }
  resize(w, h) { freeTarget(this.air); this.air = target(w, h); (this.lv || []).forEach(freeTarget); [this.ao, this.ray].forEach(freeTarget); this.ao = target(w >> 1, h >> 1, { color: 'rgba8' }); this.ray = target(w >> 2, h >> 2, { color: 'rgba8' }); this.lv = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && a > 8 && b > 8; i++, a >>= 1, b >>= 1) this.lv.push(target(a, b)); }
  shade(depth, cam, ivp, asp, L, on, seed) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); const k = 1 / Math.tan(cam.fov / 2) / 2; bindTarget(this.ao); this.pAO.use({ uDepth: depth, uIVP: ivp, uCam: cam.eye, uTx: [1 / this.ao.w, 1 / this.ao.h], uSpan: [k / asp, k], uSeed: seed }); fsq();
    const v = cam.vp, w = v[3] * L[0] + v[7] * L[1] + v[11] * L[2], x = (v[0] * L[0] + v[4] * L[1] + v[8] * L[2]) / w * .5 + .5, y = (v[1] * L[0] + v[5] * L[1] + v[9] * L[2]) / w * .5 + .5, f = on && w > .05 ? Math.min(1, (w - .05) * 2.5) : 0; bindTarget(this.ray); this.pRay.use({ uDepth: depth, uSunS: [x, y, f], uAsp: asp, uSeed: seed }); fsq();
  }
  bloom(src, w, h) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); let t = src, tw = w, th = h; this.lv.forEach((l, i) => { bindTarget(l); this.pDown.use({ uTex: t, uTx: [1 / tw, 1 / th], uFirst: i ? 0 : 1 }); fsq(); t = l.c; tw = l.w; th = l.h; }); gl.enable(gl.BLEND); gl.blendColor(.62, .62, .62, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE_MINUS_CONSTANT_COLOR); for (let i = this.lv.length - 2; i >= 0; i--) { const s = this.lv[i + 1]; bindTarget(this.lv[i]); this.pUp.use({ uTex: s.c, uTx: [1 / s.w, 1 / s.h] }); fsq(); } gl.disable(gl.BLEND); return this.lv[0].c; }
}
