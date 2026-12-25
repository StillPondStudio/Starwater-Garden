/* The sky: scattering for day, dusk and moonlight, the Milky Way, real bright stars and the moon. */
import { gl, Prog, Mesh, tex, target, bindTarget, RAD, rng, clamp } from './gl.js';
import { HASH, SKYUV } from './glsl.js';
import { STARS, GAL, eqVec } from './astro.js';

const FSQ = `in vec3 aPos;out vec2 vUV;void main(){vUV=aPos.xy*.5+.5;gl_Position=vec4(aPos.xy,1.,1.);}`;
export const FS_VERT = FSQ;
let quad;
export const fsq = () => { if (!quad) quad = new Mesh({ pos: [-1, -1, 0, 3, -1, 0, -1, 3, 0] }); quad.draw(); };

/* Rayleigh, Mie and ozone, single scattering plus a soft second bounce */
const ATMO = `
const float RE=6371e3,RA=6471e3;const vec3 bR=vec3(5.802,13.558,33.1)*1e-6;const vec3 bO=vec3(.65,1.881,.085)*1e-6;const float bM=3.0e-6,bMe=3.4e-6;
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 od){return exp(-(bR*od.x+bMe*od.y+bO*od.z));}
float hitAtm(vec3 o,vec3 d){float b=dot(o,d);float c=dot(o,o)-RA*RA;return -b+sqrt(max(b*b-c,0.));}
float hitGnd(vec3 o,vec3 d){float b=dot(o,d);float c=dot(o,o)-RE*RE;float h=b*b-c;return (h<0.||b>0.)?-1.:-b-sqrt(h);}
vec3 toLight(vec3 p,vec3 s){float b=dot(p,s),r2=dot(p,p);float miss=sqrt(max(r2-b*b,0.));float sh=b<0.?smoothstep(RE-9000.,RE+3000.,miss):1.;if(sh<=0.)return vec3(0);
 float L=hitAtm(p,s),t=0.;vec3 od=vec3(0);for(int i=0;i<8;i++){float a=(float(i)+1.)/8.;float t1=L*a*a;float m=(t+t1)*.5;od+=dens(max(length(p+s*m)-RE,0.))*(t1-t);t=t1;}return ext(od)*sh;}
vec3 scatter(vec3 rd,vec3 s){vec3 o=vec3(0,RE+400.,0);float L=hitAtm(o,rd),g=hitGnd(o,rd);if(g>0.)L=g;float mu=dot(rd,s);float pR=.0596831*(1.+mu*mu);const float k=.76;float pM=.1193662*(1.-k*k)*(1.+mu*mu)/((2.+k*k)*pow(1.+k*k-2.*k*mu,1.5));
 vec3 od=vec3(0),c=vec3(0);float t=0.;for(int i=0;i<28;i++){float a=(float(i)+1.)/28.;float t1=L*a*a;float dt=t1-t;vec3 p=o+rd*(t+t1)*.5;float h=length(p)-RE;vec3 d=dens(max(h,0.))*dt;od+=d*.5;vec3 T=ext(od);od+=d*.5;vec3 sun=toLight(p,s);
  vec3 up=p/length(p);float el=dot(up,s);vec3 ms=mix(vec3(.10,.13,.19),vec3(.24,.27,.30),clamp(el*1.5,0.,1.))*smoothstep(-.22,.25,el)*.95;
  c+=T*((bR*d.x*pR+bM*d.y*pM)*sun+(bR*d.x+bM*d.y)*ms*.0796*1.8);t=t1;}
 return c;}
`;

/* Milky Way in galactic longitude and latitude: star light, then the dust in front of it, which dims blue more than red */
const MILKY = `${HASH}
in vec2 vUV;out vec4 o;
const float D=57.29578;
float ga(float x,float s){return exp(-x*x/(2.*s*s));}
float wr(float l){return l-360.*floor((l+180.)/360.);}
float blob(float l,float b,vec4 q){return ga(wr(l-q.x)*cos(b/D),q.z)*ga(b-q.y,q.w);}
float ridge(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){float v=1.-abs(2.*n3(p)-1.);s+=a*v*v;p=p*2.07+vec3(3.1,7.7,1.3);a*=.5;}return s;}
void main(){
 float l=(vUV.x-.5)*360.,b=(vUV.y-.5)*90.;float cb=cos(b/D);vec3 g=vec3(cb*cos(l/D),cb*sin(l/D),sin(b/D));
 vec3 w=vec3(fbm3(g*5.+3.,5),fbm3(g*5.+19.,5),fbm3(g*5.+41.,5))-.5;
 vec3 w2=vec3(fbm3(g*17.+w*3.+3.,5),fbm3(g*17.+w*3.+9.,5),fbm3(g*17.+w*3.+27.,5))-.5;
 float bw=b+w.x*5.+w2.x*1.6,lw=l+w.y*7.+w2.y*2.;
 /* smooth star light: a thin disc, a thick disc and the central bulge */
 float al=abs(l);float prof=.34+.66*exp(-al*al/(2.*48.*48.));prof*=1.-.45*smoothstep(110.,180.,al);
 float disc=ga(bw+.6,2.6+2.3*exp(-al/40.))*prof;float thick=ga(b,7.5+3.*exp(-al/45.))*prof*.13;
 float bulge=exp(-pow(length(vec2(l*.60,(b+1.8)*1.35))/6.4,1.15))*1.55;
 float clouds=0.;clouds+=1.3*blob(lw,bw,vec4(1.5,-4.2,5.,2.3));clouds+=.9*blob(lw,bw,vec4(12.6,-1.6,1.8,.9));clouds+=1.0*blob(lw,bw,vec4(27.,-3.,4.2,2.6));clouds+=.45*blob(lw,bw,vec4(45.,-4.,7.,3.));clouds+=.75*blob(lw,bw,vec4(74.,2.6,9.,3.2));clouds+=.35*blob(lw,bw,vec4(104.,-1.,9.,3.));clouds+=.28*blob(lw,bw,vec4(135.,-2.5,6.,2.5));clouds+=.6*blob(lw,bw,vec4(331.,-2.,8.,3.));clouds+=.8*blob(lw,bw,vec4(287.,-1.,8.,2.8));clouds+=.35*blob(lw,bw,vec4(312.,-3.,9.,3.));clouds+=.2*blob(lw,bw,vec4(207.,-1.,9.,3.));clouds+=.22*blob(lw,bw,vec4(240.,-3.,9.,3.));
 float grain=fbm3(g*38.+w2*2.,5);float mott=.55+.9*grain;
 vec3 oldS=vec3(1.,.85,.67),young=vec3(.80,.88,1.);
 vec3 c=young*disc*.62*mott+mix(young,oldS,.55)*thick+oldS*bulge*(.75+.5*grain)+mix(oldS,young,smoothstep(6.,60.,al))*clouds*mott;
 /* dust: the Great Rift from the centre up through Aquila to Cygnus, and knots off the plane */
 float rn=ridge(g*9.+w*2.2,6);float fil=ridge(g*24.+w2*2.4+w*3.,6);float tb=fbm3(g*13.+w*2.5,6);
 float cb1=l<0.?.4+1.1*exp(-al/12.):.5+3.4*exp(-pow((l-28.)/20.,2.))+1.6*exp(-l/7.)-.6*smoothstep(50.,85.,l);
 float wd=1.7+1.7*exp(-pow((l-24.)/22.,2.))+1.1*exp(-al/9.)+.7*exp(-pow((l-80.)/12.,2.));
 float dd=(bw-cb1);float lane=exp(-dd*dd/(2.*wd*wd))*smoothstep(165.,95.,al)*(l<0.?.72:1.);
 float tau=lane*(.25+3.1*smoothstep(.30,.72,tb*.62+rn*.45));
 float side=0.;side+=2.2*blob(lw,bw,vec4(1.,5.6,5.2,1.35));side+=1.6*blob(lw,bw,vec4(357.5,7.4,2.,1.8));side+=1.9*blob(lw,bw,vec4(353.2,15.5,3.4,1.9));side+=1.1*blob(lw,bw,vec4(356.,11.,1.2,4.5));side+=.9*blob(lw,bw,vec4(8.,9.,7.,1.8));side+=2.4*blob(l+w2.x*2.,b+w2.y*2.,vec4(302.,-.4,2.6,2.3));side+=1.6*blob(lw,bw,vec4(92.,3.,4.,2.4));side+=1.2*blob(lw,bw,vec4(38.,6.,9.,3.2));side+=.8*blob(lw,bw,vec4(110.,9.,8.,3.));side+=.9*blob(lw,bw,vec4(172.,-14.,8.,3.5));side+=.7*blob(lw,bw,vec4(205.,-17.,5.,4.));side+=1.2*blob(lw,bw,vec4(338.,13.,5.,3.));
 tau+=side*(.15+1.9*smoothstep(.34,.72,fil*.55+tb*.5));
 tau+=.75*smoothstep(.42,.75,fil)*exp(-abs(b)/9.)*smoothstep(170.,60.,al)*(.5+.8*tb);
 vec3 tr=exp(-tau*vec3(.74,1.0,1.36));
 vec3 front=young*.045*exp(-abs(b)/15.)*prof;c=c*tr+front;
 /* glowing hydrogen */
 vec3 H=vec3(1.,.26,.33);float hg=.4+1.2*fil;
 float h2=0.;h2+=1.5*blob(l,b,vec4(6.05,-1.3,.55,.42));h2+=.7*blob(l,b,vec4(6.9,-.25,.22,.22));h2+=1.1*blob(l,b,vec4(15.05,-.7,.4,.3));h2+=.9*blob(l,b,vec4(17.,.75,.4,.35));h2+=.9*blob(l,b,vec4(351.4,.65,.55,.45));h2+=.7*blob(l,b,vec4(353.1,.7,.4,.35));h2+=.7*blob(lw,bw,vec4(85.2,-.8,1.1,.9));h2+=.42*blob(lw,bw,vec4(79.,1.4,3.4,2.2));h2+=1.8*blob(l,b,vec4(287.6,-.7,.9,.7));h2+=.5*blob(l,b,vec4(206.4,-2.,.7,.7));h2+=.45*blob(lw,bw,vec4(160.4,-12.6,1.2,.5));h2+=1.6*blob(l,b,vec4(209.,-19.4,.5,.5));h2+=.35*blob(lw,bw,vec4(134.5,1.,1.8,1.));h2+=.4*blob(lw,bw,vec4(99.3,3.7,1.3,1.2));
 float ring=abs(length(vec2(wr(l-207.)*cb,b+19.))-6.4);h2+=.16*ga(ring,.7)*smoothstep(202.,212.,l+360.*step(l,0.)-0.);
 c+=H*h2*hg*.85;
 /* our neighbours: Andromeda and the Magellanic Clouds */
 vec2 m=vec2(wr(l-121.17)*cb,b+21.57);m=mat2(.82,.57,-.57,.82)*m;c+=vec3(1.,.9,.76)*(1.2*exp(-length(m*vec2(1.3,4.4))*2.2)+.7*exp(-length(m*vec2(2.4,6.))*5.));
 c+=vec3(.86,.92,1.)*(.9*blob(lw,b,vec4(280.5,-32.9,2.3,1.7))*mott+.55*blob(lw,b,vec4(302.8,-44.3,1.3,1.6))*mott);
 o=vec4(sqrt(clamp(c*.30,0.,1.)),1.);}
`;

const SKYFS = `${HASH}${SKYUV}
in vec2 vUV;out vec4 o;uniform mat4 uIVP;uniform mat3 uEq,uGal;uniform vec3 uCam,uSun,uMoon,uSunRad,uMoonRad;uniform sampler2D uSky,uMilky;uniform float uStar,uLong,uT,uPts,uPx,uCirrus,uFine;uniform vec4 uMet;uniform vec3 uMetD;uniform vec3 uGlow;
vec3 extinct(float y){float X=1./(max(y,0.)+.15*pow(max(93.885-acos(clamp(y,-1.,1.))*57.29578,.5),-1.253)+.0001);return exp(-vec3(.060,.082,.125)*min(X,38.)*.85);}
/* countless faint stars on a cube grid, denser where the galaxy is brighter */
vec3 dust(vec3 e,float dens,float scale,float bright){vec3 a=abs(e);int f=a.x>a.y&&a.x>a.z?0:(a.y>a.z?1:2);vec2 u=f==0?e.yz/a.x:f==1?e.xz/a.y:e.xy/a.z;f=f*2+(f==0?(e.x>0.?1:0):f==1?(e.y>0.?1:0):(e.z>0.?1:0));
 vec2 q=u*scale;ivec2 c=ivec2(floor(q));vec3 s=vec3(0);vec3 r=h33(ivec3(c,f*7+int(scale)));if(r.z>dens)return s;vec3 r2=h33(ivec3(c.yx,f*13+int(scale)+5));
 vec2 d=(q-vec2(c)-.2-.6*r.xy)/scale;float px=max(uPx,.00001);float g=exp(-dot(d,d)/(px*px*.55));float m=pow(r2.x,5.)+.10;vec3 col=mix(vec3(1.,.78,.56),vec3(.72,.84,1.),r2.y);return col*g*m*bright;}
vec3 faint(vec3 e,float lum){vec3 st=dust(e,.07+min(lum*1.1,.80),300.,.50)+dust(e,.05+min(lum*.9,.6),170.,.75)*.8;st+=dust(e,.035+lum*.12,70.,1.4);return st*mix(.35,1.,uLong)*(.45+.75*lum);}
vec3 meteor(vec3 d){if(uMet.w<=0.)return vec3(0);vec3 m=uMet.xyz;float along=dot(d,uMetD),off=length(d-m-uMetD*dot(d-m,uMetD)),x=along/uMet.w;return x>-1.&&x<0.&&dot(d,m)>.5?vec3(.9,1.,.95)*exp(-off*off/(uPx*uPx*2.2))*pow(1.+x,2.2)*1.6*min(1.,uStar*4.):vec3(0);}
float moonTex(vec3 n){float m=fbm3(n*2.1+7.,5);float mare=smoothstep(.44,.60,m);float r=0.;for(int k=0;k<3;k++){float sc=4.+float(k)*7.;vec3 p=n*sc;ivec3 i=ivec3(floor(p));for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 c=i+ivec3(x,y,z);vec3 h=h33(c+k*31);float d=length(p-vec3(c)-h)/(.18+.42*h.x);r+=(smoothstep(1.15,.92,d)*smoothstep(.55,.95,d)*.16-smoothstep(.9,.3,d)*.07);}}return mix(1.,.52,mare)*(1.+r)*(.9+.2*fbm3(n*30.,3));}
float cir(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
void main(){vec4 h=uIVP*vec4(vUV*2.-1.,1.,1.);vec3 d=normalize(h.xyz/h.w-uCam);float up=d.y;
 vec3 c=textureLod(uSky,skyUV(vec3(d.x,max(d.y,.0005),d.z)),0.).rgb;
 if(up>-.03){
  vec3 X=extinct(up)*smoothstep(-.03,.0,up);
  /* air glow: a faint natural green, stronger low down */
  c+=uGlow*(.55+.45/(max(up,0.)+.16))*X*.35;
  if(uStar>.0002){vec3 e=d*uEq;vec3 g=e*uGal;float l=atan(g.y,g.x)/(2.*PI)+.5,b=asin(clamp(g.z,-1.,1.))*57.29578;vec3 mw=vec3(0);vec2 muv=vec2(l,b/90.+.5);
   vec2 gx=dFdx(muv),gy=dFdy(muv);if(abs(gx.x)>.5)gx.x-=sign(gx.x);if(abs(gy.x)>.5)gy.x-=sign(gy.x);gx*=uFine;gy*=uFine;
   if(abs(b)<45.){mw=textureGrad(uMilky,muv,gx,gy).rgb;mw*=mw/.30;mw*=smoothstep(45.,34.,abs(b));}
   float lum=dot(mw,vec3(.3,.5,.2));
   /* by eye the band is nearly colourless and softer; a long exposure brings out its colour and depth */
   vec3 eye=vec3(.86,.93,1.)*pow(lum,1.05)*.30;vec3 cam=max(mix(vec3(lum),mw,1.12),0.)*pow(lum+.02,.32)*.86;
   c+=mix(eye,cam,uLong)*X*uStar;if(uPts>.5)c+=faint(e,lum)*X*uStar;}
  /* high thin cloud by day */
  if(uCirrus>.01&&up>.02){vec2 p=d.xz/(up+.12);vec2 q=vec2(p.x*.9+p.y*.35,p.y*2.6-p.x*.6)*.55+uT*.0012;float w=cir(q*.7+3.);float f=cir(q*2.+vec2(w*2.4,w)+uT*.002);float k=smoothstep(.50,.86,f*.75+w*.42)*smoothstep(.02,.22,up)*uCirrus;float mu=max(dot(d,uSun),0.);vec3 lc=uSunRad*(.0000115*(1.+2.6*pow(mu,8.)))+c*.55;c=mix(c,c*.75+lc,k*.72);}
  float ms=dot(d,uSun);if(ms>.999){float a=acos(min(ms,1.));float R=.00465;float lim=smoothstep(R*1.08,R*.94,a);float mu=sqrt(max(1.-a*a/(R*R),0.));c+=uSunRad*X*lim*(.4+.6*mu);c+=uSunRad*X*.00006*exp(-a*220.);}
  float mm=dot(d,uMoon);const float MR=.0068;if(mm>.9994){vec3 rt=normalize(cross(vec3(0,1,0),uMoon)),u=cross(uMoon,rt);vec2 q=vec2(dot(d,rt),dot(d,u))/MR;float r2=dot(q,q);if(r2<1.){vec3 n=normalize(rt*q.x+u*q.y-uMoon*sqrt(1.-r2));float nl=dot(n,uSun);float tx=moonTex(vec3(q.x,q.y,sqrt(1.-r2)));float edge=smoothstep(1.,.955,sqrt(r2));c=mix(c,c*.25,edge*uStar)+uMoonRad*X*edge*tx*(smoothstep(-.02,.22,nl)*(.75+.25*nl)+.006);}}
  /* a meteor: brightening then fading along its track */
  if(uPts>.5)c+=meteor(d)*X;
 }
 o=vec4(max(c,0.),1.);}
`;

/* only the points of light, for laying over the settled picture at full size: skipped wherever something stands in front of the sky */
const POINTFS = SKYFS.slice(0, SKYFS.indexOf('float moonTex(')) + `uniform sampler2D uMask;
void main(){o=vec4(0,0,0,1);if(textureLod(uMask,vUV,0.).a<.004)return;vec4 h=uIVP*vec4(vUV*2.-1.,1.,1.);vec3 d=normalize(h.xyz/h.w-uCam);if(d.y<-.03)return;vec3 X=extinct(d.y)*smoothstep(-.03,.0,d.y);
 vec3 e=d*uEq,g=e*uGal;float b=asin(clamp(g.z,-1.,1.))*57.29578;vec3 mw=vec3(0);if(abs(b)<45.){mw=textureLod(uMilky,vec2(atan(g.y,g.x)/(2.*PI)+.5,b/90.+.5),1.).rgb;mw*=mw/.30;mw*=smoothstep(45.,34.,abs(b));}
 o.rgb=max((faint(e,dot(mw,vec3(.3,.5,.2)))*uStar+meteor(d))*X,0.);}`;

const STARV = `in vec4 iA;in vec4 iB;out vec3 vC;out float vS;uniform mat4 uVP;uniform mat3 uEq;uniform vec3 uCam;uniform float uStar,uT,uH,uFlip;
void main(){vec3 d=uEq*iA.xyz;float mag=iA.w;float X=1./max(d.y+.03,.03);vec3 ex=exp(-vec3(.060,.085,.135)*min(X,30.)*.85)*smoothstep(-.02,.02,d.y);
 float sc=1.+.42*min(X,7.)/7.*(sin(uT*(7.+iB.w*9.)+iB.w*80.)*.6+sin(uT*(13.+iB.w*5.)+iB.w*33.)*.4)*smoothstep(3.,.5,mag);
 float f=pow(10.,-.4*(mag-1.));float s=clamp(uH/900.,.7,2.2);float r=(1.25+1.5*pow(f,.27))*s;vS=r;vC=iB.rgb*ex*sc*uStar*min(3.6*pow(f,.62),26.)/(1.+.10*r*r/s/s);
 vec4 p=uVP*vec4(uCam+d*900.,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);gl_PointSize=r*3.2+1.;if(d.y<-.02||uStar<.0005)gl_Position=vec4(9.,9.,9.,1.);}`;
const STARF = `in vec3 vC;in float vS;out vec4 o;void main(){vec2 q=(gl_PointCoord-.5)*(vS*3.2+1.);float r2=dot(q,q)/(vS*vS);float g=exp(-r2*2.8)+.018/(r2*1.6+.12)*smoothstep(2.4,.4,r2);o=vec4(vC*g,1.);}`;

const bv = b => { const T = 4600 * (1 / (.92 * b + 1.7) + 1 / (.92 * b + .62)); /* Ballesteros */ return kelvin(T, .62); };
export function kelvin(T, sat = 1) { /* Planckian colour in linear RGB (fit after Krystek and Kang), normalised */
  T = clamp(T, 1000, 40000); let x = T <= 4000 ? -.2661239e9 / T ** 3 - .2343589e6 / T ** 2 + .8776956e3 / T + .17991 : -3.0258469e9 / T ** 3 + 2.1070379e6 / T ** 2 + .2226347e3 / T + .24039, y;
  y = T <= 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - .20219683 : T <= 4000 ? -.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - .16748867 : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - .37001483;
  const X = x / y, Z = (1 - x - y) / y, c = [3.2406 * X - 1.5372 - .4986 * Z, -.9689 * X + 1.8758 + .0415 * Z, .0557 * X - .204 + 1.057 * Z].map(v => Math.max(v, .002)), m = Math.max(...c); return c.map(v => 1 + (v / m - 1) * sat);
}

export class Sky {
  constructor(low) {
    this.lut = target(192, 96, { mip: true, wrapS: gl.REPEAT }); 
    this.pLut = new Prog('skyLut', FSQ, `${SKYUV}${ATMO}in vec2 vUV;out vec4 o;uniform vec3 uSun,uMoon,uSunE,uMoonE,uGnd;
      void main(){float az=(vUV.x-.5)*2.*PI;float v=vUV.y*2.-1.;float el=sign(v)*v*v*PI*.5;vec3 d=vec3(cos(el)*sin(az),sin(el),-cos(el)*cos(az));vec3 du=vec3(d.x,max(d.y,.0),d.z);du=normalize(du);
      vec3 c=uSunE*scatter(du,uSun);if(uMoonE.x>1e-7)c+=uMoonE*scatter(du,uMoon);if(v<0.)c=mix(c,uGnd,smoothstep(0.,-.12,v));o=vec4(min(c,vec3(60000.)),1.);}`);
    this.mw = [low ? 2048 : 4096, low ? 512 : 1024];
    this.pMilky = new Prog('milky', FSQ, MILKY);
    this.pSky = new Prog('sky', FSQ, SKYFS);
    this.pStar = new Prog('star', STARV, STARF); this.pPoint = new Prog('points', FSQ, POINTFS);
    const A = [], B = [], r = rng(4242), put = (ra, dec, m, col) => { const v = eqVec(ra, dec); A.push(v[0], v[1], v[2], m); B.push(col[0], col[1], col[2], r()); };
    for (let i = 0; i < STARS.length; i += 4) if (STARS[i + 2] < 8) put(STARS[i] * 15 * RAD, STARS[i + 1] * RAD, STARS[i + 2], bv(STARS[i + 3]));
    this.real = A.length / 4;
    /* fainter stars are generated: counts rise about threefold per magnitude, crowded toward the galactic plane */
    const N = low ? 3000 : 6500; let k = 0; while (k < N) { const z = r() * 2 - 1, a = r() * 6.28318, s = Math.sqrt(1 - z * z), g = [s * Math.cos(a), s * Math.sin(a), z], b = Math.asin(z) / RAD, l = Math.atan2(g[1], g[0]) / RAD; if (r() > .3 + .7 * Math.exp(-Math.abs(b) / 16) * (.55 + .45 * Math.exp(-Math.abs(l) / 60))) continue; k++;
      const v = [0, 1, 2].map(i => GAL[i] * g[0] + GAL[3 + i] * g[1] + GAL[6 + i] * g[2]), m = 7.1 + Math.log10(Math.max(r(), 1e-4)) / .5; A.push(v[0], v[1], v[2], Math.max(m, 3.9)); const c = bv(r() < .55 ? r() * .5 - .1 : .5 + r() * 1.1); B.push(c[0], c[1], c[2], r()); }
    this.stars = new Mesh({ pos: [0, 0, 0], mode: gl.POINTS }).instances({ iA: new Float32Array(A), iB: new Float32Array(B) }, A.length / 4);
    this.key = '';
  }
  bake() { const t = target(this.mw[0], this.mw[1], { color: 'rgba8', mip: true, wrapS: gl.REPEAT }); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); bindTarget(t); this.pMilky.use(); fsq(); gl.bindTexture(gl.TEXTURE_2D, t.c); gl.generateMipmap(gl.TEXTURE_2D); this.milky = t.c; }
  update(E) { const k = [...E.sun, ...E.moon, ...E.sunE, ...E.gnd].map(v => v.toFixed(4)).join(); if (k === this.key) return; this.key = k; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); bindTarget(this.lut); this.pLut.use({ uSun: E.sun, uMoon: E.moon, uSunE: E.sunE, uMoonE: E.moonE, uGnd: E.gnd }); fsq(); gl.bindTexture(gl.TEXTURE_2D, this.lut.c); gl.generateMipmap(gl.TEXTURE_2D); }
  /* pts: whether the stars are drawn here too. fine: how much smaller than its finished size this view is drawn, so the galaxy keeps its fine detail */
  draw(E, cam, h, pts, fine = 1) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    this.pSky.use({ ...this.look(E, cam, h), uSky: this.lut.c, uPts: pts ? 1 : 0, uFine: fine, uSun: E.sun, uMoon: E.moon, uSunRad: E.sunRad, uMoonRad: E.moonRad, uCirrus: E.cirrus, uGlow: E.glow }); fsq();
    if (pts) this.bright(E, cam, h); gl.depthMask(true); gl.depthFunc(gl.LESS);
  }
  look(E, cam, h) { return { uIVP: cam.ivp, uCam: cam.eye, uEq: E.R, uGal: GAL, uMilky: this.milky, uStar: E.star, uLong: E.long, uT: E.t, uPx: 2 * Math.tan(cam.fov / 2) / h, uMet: E.met, uMetD: E.metD }; }
  bright(E, cam, h) { if (E.star <= .0005) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.pStar.use({ uVP: cam.vp, uEq: E.R, uCam: cam.eye, uStar: E.star, uT: E.t, uH: h }); this.stars.draw(); gl.disable(gl.BLEND); }
  points(E, cam, h, mask) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); if (E.star <= .0005) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; } this.pPoint.use({ ...this.look(E, cam, h), uMask: mask }); fsq(); this.bright(E, cam, h); }
}
