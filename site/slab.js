/* Axis slab engine
   A small WebGL2 simulation of wet concrete seen from above.
   mode "pour": timber forms spell a word over a rebar mat; a boom pump pours around them.
   mode "sign": a finished wet slab that can be written in and troweled smooth again.

   Height field h is stored in a half-float texture (1 = finished slab level) and moved by a
   thick, yield-stress flow, so fresh concrete keeps its lumps for a moment, then settles. */
(() => {
  const VS = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv = a*.5+.5; gl_Position = vec4(a,0.,1.); }`;

  const LIB = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 o;
uniform vec2 css;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
const vec2 SUN = vec2(-.72,.69);
`;

  /* Ground: compacted base with a tied rebar mat. Baked once per resize. */
  const BASE = LIB + `
uniform float gap;
float sand(vec2 p){ return fbm(p*.011)*.5+fbm(p*.05+9.)*.3+fbm(p*.22+3.)*.2; }
vec2 bars(vec2 p, float axis){            // x: distance to bar centre, y: bar id
  float c = axis<.5 ? p.x : p.y, l = axis<.5 ? p.y : p.x;
  float id=floor(c/gap); float best=1e3, bi=0.;
  for(float k=-1.;k<=1.;k++){ float i=id+k; float j=(hash(vec2(i,axis+3.))-.5)*gap*.13;
    float bend=(vn(vec2(l*.004+i*9.,axis))-.5)*7.; float e=c-(i+.5)*gap-j-bend; if(abs(e)<abs(best)){best=e;bi=i;} }
  return vec2(best,bi);
}
vec3 steel(float e,float r,float l,float id){
  float t=clamp(e/r,-1.,1.); float z=sqrt(max(0.,1.-t*t));
  float rib=.5+.5*sin(l*1.15+sign(t)*.6);
  float li=.30+.62*z+.42*max(0.,-t)*z; li*=.80+.24*rib;
  vec3 c=mix(vec3(.30,.285,.275),vec3(.42,.27,.18),smoothstep(.38,.72,fbm(vec2(l*.02,id*3.7))));
  return c*li*1.18+pow(max(0.,1.-abs(t+.35)*2.2),4.)*.16*rib;
}
void main(){
  vec2 p=uv*css; float A=-.105; mat2 R=mat2(cos(A),-sin(A),sin(A),cos(A)); vec2 q=R*(p-css*.5)+4000.;
  float s=sand(p), sx=sand(p+vec2(2.5,0.)), sy=sand(p+vec2(0.,2.5));
  float lit=1.+((s-sx)*-SUN.x*-1.+(s-sy)*SUN.y*1.)*5.;
  vec3 c=mix(vec3(.66,.545,.385),vec3(.87,.775,.60),smoothstep(.28,.70,s));
  c*=clamp(lit,.6,1.35);
  vec2 g=p/7.; vec2 gi=floor(g); float peb=0.,ph=0.;                    // scattered limestone
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 k=gi+vec2(x,y); float hh=hash(k+2.); if(hh>.80){
    vec2 ce=k+.2+.6*vec2(hash(k+5.),hash(k+8.)); vec2 dv=(g-ce); float rr=.14+.34*hash(k+11.);
    float dd=length(dv*vec2(1.,1.25)); float sh=length(dv-vec2(.16,-.16)); c*=1.-.38*(1.-smoothstep(rr*.7,rr*1.25,sh));
    float m=1.-smoothstep(rr*.8,rr,dd); peb=max(peb,m); ph=mix(ph,.86+.35*dot(dv/rr,SUN)+.2*hh,m);} }
  c=mix(c,vec3(.90,.85,.74)*ph,peb);
  float r=3.5;
  vec2 off=R*(vec2(-SUN.x,-SUN.y)*11.);                                 // bars sit on chairs, shadow lands offset
  float s1=abs(bars(q-off,0.).x), s2=abs(bars(q-off*1.35,1.).x);
  float sh=max(1.-smoothstep(r*.35,r*1.9,s1),1.-smoothstep(r*.35,r*2.2,s2));
  c*=mix(vec3(1.),vec3(.44,.42,.46),sh*.86);
  vec2 v=bars(q,0.), h=bars(q,1.); float bar=0.;
  float mv=1.-smoothstep(r-.6,r+.5,abs(v.x)), mh=1.-smoothstep(r-.6,r+.5,abs(h.x));
  vec3 cv=steel(v.x*-1.,r,q.y,v.y); cv*=1.-.55*(1.-smoothstep(r*.5,r*2.,abs(h.x-2.6)));
  c=mix(c,cv,mv); c=mix(c,steel(h.x,r,q.x,h.y+50.),mh); bar=max(mv,mh);
  vec2 x=vec2(v.x,h.x); float tie=min(abs(x.x+x.y),abs(x.x-x.y))*.707;   // wire ties
  float tm=(1.-smoothstep(.5,1.3,tie))*(1.-smoothstep(5.5,7.,length(x)));
  c=mix(c,vec3(.17,.155,.15)+.24*step(0.,x.y-x.x),tm*.9); bar=max(bar,tm);
  o=vec4(pow(c,vec3(1.)),bar);
}`;

  /* Aggregate and paste detail. rg: normal, b: tone, a: aggregate. Baked once per resize. */
  const DETAIL = LIB + `
float f(vec2 p){ return fbm(p*.03)*.75+fbm(p*.17+4.)*.42+vn(p*.55)*.20+vn(p*1.1+3.)*.13; }
void main(){ vec2 p=uv*css; float e=.9; float c=f(p);
  vec2 n=vec2(c-f(p+vec2(e,0.)),c-f(p+vec2(0.,e)))*2.4;
  float tone=fbm(p*.006+2.)*.62+fbm(p*.03+8.)*.38;
  vec2 g=p/5.; vec2 k=floor(g); vec2 d=fract(g)-.5-.3*(vec2(hash(k),hash(k+3.))-.5);
  float ag=step(.74,hash(k+7.))*(1.-smoothstep(.12,.34,length(d)));
  o=vec4(n*.5+.5,tone,ag); }`;

  const SIM = LIB + `
uniform sampler2D S, D; uniform vec2 cell; uniform vec4 src; uniform vec2 prv; uniform float rate, yield_, grow, fill, t, letters;
uniform vec4 pen; uniform vec2 penPrev; uniform vec4 trowel;
const float BW=9.;
float dist(vec2 u){ return letters>.5 ? texture(D,u).r-BW*.5 : 500.; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.,1.); return length(pa-ba*h); }
void main(){
  vec4 s=texture(S,uv); float h=s.r, fr=s.g; float d=dist(uv); bool out_=d>0.;
  float sum=0., mx=0.; vec2 e[4]; e[0]=vec2(cell.x,0.); e[1]=-e[0]; e[2]=vec2(0.,cell.y); e[3]=-e[2];
  for(int i=0;i<4;i++){ vec2 q=uv+e[i]; if((dist(q)>0.)==out_){ float hn=texture(S,q).r; mx=max(mx,hn);
    float dd=hn-h, up=dd>0.?hn:h; float mob=up*up/(up*up+.10); sum+=sign(dd)*max(abs(dd)-yield_,0.)*mob; } }
  h+=.21*sum; vec2 p=uv*css;
  // pour
  if(rate>0.){ float ds=seg(p,prv,src.xy); float lump=.55+.9*vn(p*.045+t*2.3); float g=exp(-ds*ds/(src.z*src.z))*lump;
    h+=rate*g*(1.-smoothstep(1.0,1.42,h)); fr=max(fr,min(1.,g*1.5)); }
  if(letters>.5){
    if(out_){ if(grow>0.&&mx>.22&&h<1.) h+=grow*(.35+1.3*vn(p*.02+11.))*(1.-h*.94); h-=max(h-1.,0.)*.006; }
    else { float dep=-d; float front=fill*78.-dep-16.*(fbm(p*.02)-.5)*2.;
      if(front>0.) h+=(.985-h)*.035*step(h,.985); else h-=h*(fill>0.?.012:.0022); }
  }
  // finger in wet concrete
  if(pen.w>0.){ float ds=seg(p,penPrev,pen.xy); float r=pen.z; float gr=1.-smoothstep(r*.35,r,ds);
    h=min(h,mix(h,1.-.52,gr)); float ring=smoothstep(r*.8,r*1.15,ds)*(1.-smoothstep(r*1.25,r*2.0,ds));
    h=max(h,mix(h,1.13+.05*vn(p*.12),ring*.8*step(.86,h))); fr=max(fr,ring*.7); }
  // trowel pass
  if(trowel.w>0.){ float ax=p.x-trowel.x-(p.y-css.y*.5)*.16; float m=smoothstep(-trowel.z,-trowel.z*.3,ax)*(1.-smoothstep(0.,5.,ax)); h=mix(h,1.+.004*sin(p.y*.5),m*.45); fr*=1.-m*.3;
    float bead=smoothstep(0.,6.,ax)*(1.-smoothstep(8.,22.,ax)); h=max(h,1.+bead*.14); }
  fr*=.9975; o=vec4(clamp(h,0.,1.6),fr,0.,1.);
}`;

  const NORM = LIB + `
uniform sampler2D S,D; uniform vec2 cell; uniform float letters;
void main(){ vec4 s=texture(S,uv); float h=s.r; float d=letters>.5?texture(D,uv).r:500.; bool out_=d>4.5;
  #define H(v) ((letters<.5||((texture(D,uv+(v)).r>4.5)==out_))?texture(S,uv+(v)).r:h)
  float l=H(vec2(-cell.x,0.)),r=H(vec2(cell.x,0.)),b=H(vec2(0.,-cell.y)),t=H(vec2(0.,cell.y));
  vec2 g=vec2(l-r,b-t); float hs=(h*2.+l+r+b+t)/6.;
  o=vec4(hs,g,s.g); }`;

  const SHOW = LIB + `
uniform sampler2D N,D,B,T,M; uniform float letters,cure,gs,boomOn,flow,dpr; uniform vec2 P0,P1,P2,P3; uniform vec4 stampR;
const float BW=9.;
float top(vec2 u){ float h=texture(N,u).r; if(letters>.5){ float d=texture(D,u).r; h=max(h,1.16*step(0.,d)*step(d,BW)*(1.-cure)); } return h; }
vec2 bx(vec2 p,vec2 a,vec2 b,float w0,float w1){ vec2 ba=b-a; float L=length(ba); vec2 u=ba/L; vec2 q=p-a; float x=dot(q,u), y=dot(q,vec2(-u.y,u.x));
  float w=mix(w0,w1,clamp(x/L,0.,1.)); return vec2(max(abs(y)-w,max(-x,x-L)),y/w); }
float bshadow(vec2 p,float soft){ float s=0.; float a=bx(p,P0,P1,20.,15.).x,b=bx(p,P1,P2,19.,10.).x,c=length(p-P1)-19.; float hs=1e3; { vec2 pa=p-P2,ba=P3-P2; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-3),0.,1.); hs=length(pa-ba*h)-8.; }
  return 1.-smoothstep(-soft,soft,min(min(a,b),min(c,hs))); }
void main(){
  vec2 p=uv*css; vec4 n=texture(N,uv); vec4 det=texture(T,uv); vec4 base=texture(B,uv); float h=n.r; float d=letters>.5?texture(D,uv).r:500.;
  vec2 dn=det.rg*2.-1.; float fresh=n.a;
  // sun shadow marched across the height field
  float cur=max(h,0.); float sh=0.;
  for(int i=1;i<=9;i++){ float k=float(i)*3.1; vec2 q=(p+SUN*k)/css; float ht=top(q); sh=max(sh,smoothstep(.02,.20,ht-(cur+k*.030))*(1.-float(i)*.045)); }
  sh*=1.-cure*.85;
  // stamp
  float st=0.; vec2 sg=vec2(0.);
  if(stampR.z>0.){ vec2 su=(p-stampR.xy)/stampR.zw; if(all(greaterThan(su,vec2(0.)))&&all(lessThan(su,vec2(1.)))){ float e=1.1; st=texture(M,su).r;
    sg=vec2(st-texture(M,su+vec2(e,0.)/stampR.zw).r, st-texture(M,su+vec2(0.,e)/stampR.zw).r); } }
  // ground
  vec3 col=base.rgb*mix(1.,.50,sh);
  // concrete
  float rough=mix(.50,1.35,fresh)*(1.-.62*cure);
  vec2 g=n.gb*gs; g=g/(1.+length(g)*.22);
  vec3 nn=normalize(vec3(g+dn*rough-sg*vec2(-1.)*-2.6,1.));
  vec3 L=normalize(vec3(SUN,.82)); float df=max(dot(nn,L),0.)/L.z;
  vec3 wet=mix(vec3(.530,.533,.520),vec3(.628,.628,.608),smoothstep(.28,.72,det.b)); wet=mix(wet,vec3(.30,.30,.30),det.a*.20*(.4+fresh)); wet*=1.-.10*fresh;
  vec3 dry=vec3(.812,.804,.780)*(.955+.09*smoothstep(.25,.75,det.b)); dry*=1.-det.a*.035;
  vec3 alb=mix(wet,dry,cure);
  float li=mix(.36+.66*df,.62+.38*df,cure);
  vec3 c=alb*li*mix(1.,.56,sh); vec3 Hv=normalize(L+vec3(0.,0.,1.)); float nh=max(dot(nn,Hv),0.);
  c+=(pow(nh,70.)*.20+pow(nh,14.)*.055)*(1.-cure)*(1.-sh)*vec3(1.,.99,.96);
  c*=1.-st*.17;
  float ao=smoothstep(.0,.55,h); c*=mix(.74,1.,ao);
  float cov=smoothstep(.05,.13,h+(det.b-.5)*.10+(det.a)*.03); cov*=1.-base.a*(1.-smoothstep(.20,.46,h));
  col=mix(col,c,cov);
  // timber forms, then saw-cut joints once the slab cures
  if(letters>.5){
    vec2 gd=vec2(dFdx(d),dFdy(d)); gd/=max(length(gd),1e-4); vec2 tg=vec2(-gd.y,gd.x);
    float al=dot(p,tg); float m=smoothstep(-.7,.7,d)*(1.-smoothstep(BW-.7,BW+.7,d));
    float gr=vn(vec2(al*.035+dot(floor(p/220.),vec2(3.,7.)),d*1.5))*.6+vn(vec2(al*.12,d*3.4))*.4;
    vec3 wd=mix(vec3(.66,.47,.28),vec3(.90,.72,.48),gr);
    float bev=smoothstep(2.4,0.,d)*dot(gd,-SUN)*-.0+smoothstep(2.2,.2,d)*dot(-gd,SUN)*.30+smoothstep(BW-2.2,BW-.2,d)*dot(gd,SUN)*.30;
    wd*=1.+bev; wd*=.96;
    float bd=smoothstep(.45,.85,cure);
    col=mix(col,wd,m*(1.-bd));
    float j=1.-smoothstep(.9,2.3,abs(d-BW*.5)); float jl=1.-smoothstep(.6,1.8,abs(d-BW*.5+2.2));
    col=mix(col,col*.60,j*bd); col=mix(col,min(col*1.10,1.),jl*bd*.5*step(0.,dot(gd,SUN)));
  }
  // boom pump
  if(boomOn>.001){
    vec2 so=-SUN*vec2(1.,1.); float s1=bshadow(p-so*62.,9.); col*=1.-.46*s1*boomOn;
    vec2 ph=P3; vec2 pa=p-P2,ba=ph-P2; float k=clamp(dot(pa,ba)/max(dot(ba,ba),1e-3),0.,1.); vec2 ce=P2+ba*k; float hd=length(p-ce); float hm=1.-smoothstep(7.2,8.2,hd);
    float ht=dot((p-ce)/8.,SUN); vec3 hc=vec3(.085,.085,.09)*(1.+1.6*max(0.,ht))+.18*pow(max(0.,1.-abs(ht-.45)*3.),3.);
    col=mix(col,hc,hm*boomOn);
    float mo=length(p-ph); col=mix(col,vec3(.13),(1.-smoothstep(9.6,10.6,mo))*boomOn); col=mix(col,mix(vec3(.05),vec3(.50,.50,.485)*(.75+.5*vn(p*.2+flow)),step(.01,flow)),(1.-smoothstep(5.8,6.8,mo))*boomOn);
    vec2 pr=normalize(P1-P0); vec2 nrm=vec2(-pr.y,pr.x); vec2 pr2=normalize(P2-P1); vec2 nr2=vec2(-pr2.y,pr2.x);
    for(int i=0;i<2;i++){ vec2 a=i==0?P1:P0, b=i==0?P2:P1; vec2 nm=i==0?nr2:nrm; float w0=i==0?19.:22., w1=i==0?10.:19.;
      vec2 e=bx(p,a+nm*(w0+7.),b+nm*(w1+6.),4.6,4.6); float al=dot(p-a,i==0?pr2:pr);          // delivery line
      vec3 pc=vec3(.20,.205,.215)*(.55+1.0*sqrt(max(0.,1.-e.y*e.y)))+.20*pow(max(0.,1.-abs(e.y-.4)*2.6),3.); pc*=1.-.5*step(.93,fract(al/110.));
      col=mix(col,pc,(1.-smoothstep(-.6,.6,e.x))*boomOn);
      vec2 f=bx(p,a,b,w0,w1); float lt=dot(nm,SUN); vec3 oc=vec3(.925,.335,.075); float y=f.y;
      float sd=.80+.13*vn(vec2(al*.02,y*2.)); sd+=smoothstep(.62,.80,y*sign(lt))*.24; sd-=smoothstep(.62,.80,-y*sign(lt))*.30; sd-=.10*(1.-smoothstep(.0,.05,abs(abs(y)-.62)));
      sd*=1.-.18*step(.985,fract(al/160.)); vec3 bc=oc*sd; bc=mix(bc,vec3(.30,.27,.25),smoothstep(.70,.9,fbm(p*.05+al*.01))*.30);
      col=mix(col,bc,(1.-smoothstep(-.7,.7,f.x))*boomOn); }
    float el=length(p-P1); vec3 ec=vec3(.80,.27,.06)*(.82+.4*dot((p-P1)/19.,SUN)); ec=mix(ec,vec3(.17),1.-smoothstep(8.,9.,el)); ec=mix(ec,vec3(.46)*(.8+.5*dot((p-P1)/5.,SUN)),1.-smoothstep(4.,5.,el));
    col=mix(col,ec,(1.-smoothstep(18.3,19.3,el))*boomOn);
    float e2=length(p-P2); vec3 e2c=vec3(.16)*(1.+.8*dot((p-P2)/11.,SUN)); col=mix(col,e2c,(1.-smoothstep(10.4,11.4,e2))*boomOn);
  }
  col+=(hash(p*dpr+.5)-.5)*.018;
  o=vec4(col,1.);
}`;

  /* Exact distance transform (Felzenszwalb), used to turn a word into form boards. */
  const INF = 1e20;
  function edt1(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s;
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    for (let q = 0, k2 = 0; q < n; q++) { while (z[k2 + 1] < q) k2++; const r = v[k2]; d[q] = f[r] + (q - r) * (q - r); }
  }
  function edt(g, w, h) {
    const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
  }

  class Slab {
    constructor(canvas, opt = {}) {
      this.c = canvas; this.o = Object.assign({ mode: 'pour', font: 'Special Gothic Expanded One', still: false }, opt);
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!this.o.keep });
      if (!gl) throw new Error('no webgl2');
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
      canvas.addEventListener('webglcontextlost', () => { this.off = true; this.o.lost && this.o.lost(); });
      this.p = {}; for (const [k, s] of Object.entries({ BASE, DETAIL, SIM, NORM, SHOW })) this.p[k] = this.prog(s);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.t = 0; this.scroll = 0; this.intro = 0; this.ptr = null; this.idle = 9; this.boom = 0; this.running = false; this.pens = []; this.trw = 0;
      this.quality = 1; this.slow = 0;
      this.frame = this.frame.bind(this);
    }
    /* Shaders compile in parallel off the main thread; setup is split so the page stays responsive. */
    async init() {
      const gl = this.gl, ext = gl.getExtension('KHR_parallel_shader_compile'), nap = ms => new Promise(r => setTimeout(r, ms)), ps = Object.values(this.p);
      for (let i = 0; ext && i < 300 && ps.some(o => !gl.getProgramParameter(o.p, ext.COMPLETION_STATUS_KHR)); i++) await nap(16);
      for (const o of ps) { this.link(o); await nap(0); }
      this.ready = true; this.resize(); return this;
    }
    prog(fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
      }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return { p, u: null };
    }
    link(o) {
      const gl = this.gl, p = o.p; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader link');
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
      o.u = u;
    }
    tex(w, h, half, data = null, r = false) {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      if (r) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
      else if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      return { t, w, h };
    }
    target(w, h, half, data) {
      const gl = this.gl, x = this.tex(w, h, half, data); x.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, x.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, 0); return x;
    }
    draw(name, to, uni) {
      const gl = this.gl, { p, u } = this.p[name]; gl.useProgram(p); let unit = 0;
      for (const k in uni) {
        if (!u[k]) continue; const [l, ty] = u[k], v = uni[k];
        if (ty === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, unit++); }
        else if (ty === gl.FLOAT) gl.uniform1f(l, v); else if (ty === gl.FLOAT_VEC2) gl.uniform2f(l, v[0], v[1]); else gl.uniform4f(l, v[0], v[1], v[2], v[3]);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : this.c.width, to ? to.h : this.c.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    free(...xs) { const gl = this.gl; for (const x of xs) if (x) { gl.deleteTexture(x.t); if (x.f) gl.deleteFramebuffer(x.f); } }

    resize() {
      if (!this.ready) return;
      const r = this.c.getBoundingClientRect(), w = Math.max(2, Math.round(r.width)), h = Math.max(2, Math.round(r.height));
      if (this.w === w && Math.abs(this.h - h) < 1) return;
      this.w = w; this.h = h; this.css = [w, h];
      const cap = this.o.mode === 'sign' ? 2 : 1.6; this.dpr = Math.min(devicePixelRatio || 1, cap, Math.sqrt(2.8e6 / (w * h))) * this.quality;
      this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr);
      const cs = this.o.mode === 'sign' ? 1.5 : (w < 700 ? 1.9 : 2.3); this.cell = cs; this.sw = Math.round(w / cs); this.sh = Math.round(h / cs);
      this.free(this.A, this.B, this.N, this.D, this.base, this.det);
      this.buildLetters();
      this.A = this.target(this.sw, this.sh, true, this.initial()); this.B = this.target(this.sw, this.sh, true); this.N = this.target(this.sw, this.sh, true);
      this.base = this.target(this.c.width, this.c.height); this.det = this.target(this.c.width, this.c.height);
      if (!this.M) this.M = this.tex(1, 1, false, new Uint8Array([0, 0, 0, 255]));
      this.draw('BASE', this.base, { css: this.css, gap: w < 700 ? 46 : Math.max(62, Math.min(86, w / 19)) }); this.draw('DETAIL', this.det, { css: this.css });
      if (this.o.still) this.settle();
      this.wake();
    }
    /* Word layout. One line on wide screens, stacked in pairs on phones. */
    buildLetters() {
      if (this.o.mode !== 'pour') { this.D = this.tex(1, 1, false, null, true); this.D.w = 1; const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.D.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([500])); return; }
      const s = Math.min(.75, 900 / this.w), W = Math.round(this.w * s), H = Math.round(this.h * s);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
      const box = this.o.layout(this.w, this.h); this.rows = [];
      for (const [txt, bx, by, bw, bh] of box) {
        x.font = `200px "${this.o.font}"`; try { x.letterSpacing = '0px'; } catch { }
        const gapPx = this.w < 700 ? 24 : bw * .022; let tot = 0; const ms = [...txt].map(ch => { const m = x.measureText(ch); const l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight; tot += l + r; return { ch, l, w: l + r }; });
        const m = x.measureText('I'), cap = m.actualBoundingBoxAscent; const k = (bw - gapPx * (txt.length - 1)) / tot; const ky = bh / cap; let cx = bx;
        for (const g of ms) { x.save(); x.translate((cx + g.l * k) * s, (by + bh) * s); x.scale(k * s, ky * s); x.fillText(g.ch, 0, 0); x.restore(); cx += g.w * k + gapPx; }
        this.rows.push([bx, by, bw, bh]);
      }
      const px = x.getImageData(0, 0, W, H).data, a = new Float64Array(W * H), b = new Float64Array(W * H);
      for (let i = 0; i < W * H; i++) { const v = px[i * 4] / 255; a[i] = v >= .5 ? 0 : INF; b[i] = v >= .5 ? INF : 0; if (v > 0 && v < 1) { const e = .5 - v; a[i] = Math.max(0, e) ** 2; b[i] = Math.max(0, -e) ** 2; } }
      edt(a, W, H); edt(b, W, H);
      const out = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const j = y * W + i; out[(H - 1 - y) * W + i] = (a[j] - b[j]) / s; }
      this.D = this.tex(W, H, false, out, true);
    }
    /* Pour starts part-way through: the lower part of the slab is already placed. */
    initial() {
      const { sw, sh } = this, d = new Float32Array(sw * sh * 4);
      if (this.o.mode === 'sign') { for (let i = 0; i < sw * sh; i++) { d[i * 4] = 1; d[i * 4 + 3] = 1; } return d; }
      const line = this.o.start(this.w, this.h), S = Math.sin, top = this.o.top || 0;
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        const X = x * this.cell, Y = this.h - y * this.cell, e = line + S(X * .011) * 16 + S(X * .031 + 2) * 9 + S(X * .083 + 1) * 4;
        const e2 = top + S(X * .013 + 4) * 7 + S(X * .037) * 5 + S(X * .09 + 3) * 2; const v = Math.min(1, Math.max(0, (Y - e) / 26, (e2 - Y) / 22)); const i = (y * sw + x) * 4; d[i] = v * (v < 1 ? .9 : 1); d[i + 1] = v > 0 && v < 1 ? .7 : 0; d[i + 3] = 1;
      } return d;
    }
    step(n, u = {}) {
      const sign = this.o.mode === 'sign';
      const base = { D: this.D, css: this.css, cell: [1 / this.sw, 1 / this.sh], src: [0, 0, 1, 0], prv: [0, 0], rate: 0, yield_: sign ? .055 : .012, grow: 0, fill: 0, t: this.t, letters: sign ? 0 : 1, pen: [0, 0, 0, 0], penPrev: [0, 0], trowel: [0, 0, 0, 0] };
      for (let i = 0; i < n; i++) { this.draw('SIM', this.B, Object.assign(base, u, { S: this.A })); [this.A, this.B] = [this.B, this.A]; }
    }
    settle() { this.intro = 1; for (let i = 0; i < 260; i++) this.step(4, { grow: .03 }); }

    /* Two-link arm: pivot off screen, elbow solved, hose hangs off the tip. */
    arm(tx, ty) {
      const w = this.w, h = this.h, P0 = [w * 1.08, h * 1.34], dx = tx - P0[0], dy = ty - P0[1], D = Math.hypot(dx, dy) || 1, L1 = Math.hypot(w, h) * .55, L2 = Math.max(D - L1 * .82, Math.hypot(w, h) * .52);
      const a = Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))), ang = Math.atan2(dy, dx) - Math.acos(a);
      return [P0, [P0[0] + Math.cos(ang) * L1, P0[1] + Math.sin(ang) * L1], [tx, ty]];
    }
    pointer(x, y) { this.ptr = [x, this.h - y]; this.idle = 0; this.wake(); }
    leave() { this.ptr = null; }
    pen(x, y, first) { const q = [x, this.h - y]; if (first) this.last = q; this.pens.push([this.last, q]); this.last = q; this.idle = 0; this.wake(); }
    trowel() { this.trw = .0001; this.stampOn = false; this.idle = 0; this.wake(); }
    /* Press a vector mark into the slab. path: Path2D, size: its own width and height. */
    stamp(path, size, rect) {
      const c = document.createElement('canvas'), s = 2; c.width = rect[2] * s; c.height = rect[3] * s; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      x.scale(c.width / size[0], c.height / size[1]); x.fillStyle = '#fff'; x.fill(path, 'evenodd');
      const gl = this.gl; this.free(this.M); this.M = this.tex(1, 1, false, new Uint8Array(4)); gl.bindTexture(gl.TEXTURE_2D, this.M.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      this.stampR = [rect[0], this.h - rect[1] - rect[3], rect[2], rect[3]]; this.stampOn = true; this.idle = 0; this.wake();
    }
    setScroll(p) { if (Math.abs(p - this.scroll) > .0005) { this.scroll = p; this.idle = Math.min(this.idle, 1.5); this.wake(); } }
    wake() { if (this.ready && !this.running && !this.off) { this.running = true; this.last_ = performance.now(); requestAnimationFrame(this.frame); } }
    pause(v) { this.off = v; if (!v) this.wake(); }

    frame(now) {
      if (this.off) { this.running = false; return; }
      const dt = Math.min(.05, (now - this.last_) / 1000 || .016); const raw = now - this.last_; this.last_ = now; this.t += dt; this.idle += dt;
      // step resolution down once if the device cannot keep up
      if (raw > 30 && raw < 200 && !document.hidden) this.slow++; else this.slow = Math.max(0, this.slow - .5);
      if (this.slow > 40 && this.quality > .6 && this.o.mode === 'pour') { this.quality *= .75; this.slow = 0; this.rescale(); }
      this.o.mode === 'sign' ? this.tickSign(dt) : this.tickPour(dt);
      this.render();
      if (this.idle > 7 && this.intro >= 1 && this.boom < .002 && !this.trw) { this.running = false; return; }
      requestAnimationFrame(this.frame);
    }
    rescale() {
      this.dpr *= .75; this.c.width = Math.round(this.w * this.dpr); this.c.height = Math.round(this.h * this.dpr); this.free(this.base, this.det);
      this.base = this.target(this.c.width, this.c.height); this.det = this.target(this.c.width, this.c.height);
      this.draw('BASE', this.base, { css: this.css, gap: this.w < 700 ? 46 : Math.max(62, Math.min(86, this.w / 19)) }); this.draw('DETAIL', this.det, { css: this.css });
    }
    tickPour(dt) {
      const w = this.w, h = this.h; let want = null, on = 0;
      if (this.intro < 1) {
        this.intro = Math.min(1, this.intro + dt / 6.2); const e = this.intro, [bx, by, bw] = this.rows[0], last = this.rows[this.rows.length - 1], bh = last[1] + last[3] - by;
        const s = e * 3.2, leg = Math.floor(s), f = s - leg, ff = f * f * (3 - 2 * f), yy = by + bh * (1.02 - Math.min(1, e * 1.12) * 1.08);
        want = [bx + bw * (leg % 2 ? 1 - ff : ff) * 1.0, h - yy + Math.sin(e * 21) * 12]; on = 1;
        if (this.ptr && e > .35) { want = this.ptr; }
      } else if (this.ptr && this.idle < 2.2 && this.scroll < .25) { want = this.ptr; on = 1; }
      const park = [w * 1.25, h * 1.3]; const goal = want || park;
      if (!this.tip) { this.tip = [w * .9, h * .95]; this.vel = [0, 0]; this.hose = [...this.tip]; }
      const k = want ? 46 : 10, c = want ? 11 : 6.5; for (let i = 0; i < 2; i++) { this.vel[i] += ((goal[i] - this.tip[i]) * k - this.vel[i] * c) * dt; const mxv = 1700; this.vel[i] = Math.max(-mxv, Math.min(mxv, this.vel[i])); this.tip[i] += this.vel[i] * dt; }
      const prev = [...this.hose]; for (let i = 0; i < 2; i++) this.hose[i] += (this.tip[i] - this.vel[i] * .035 - this.hose[i]) * Math.min(1, dt * 14);
      this.flow = (this.flow || 0) + ((on ? 1 : 0) - (this.flow || 0)) * Math.min(1, dt * 7);
      const away = this.tip[0] > w * 1.16 && !want; this.boom += ((away ? 0 : 1) - this.boom) * Math.min(1, dt * 9); if (away && this.boom < .02) this.boom = 0;
      const rush = Math.max(0, Math.min(1, (this.scroll - .22) / .2)), steps = Math.max(4, Math.min(18, Math.round(dt * 480 + rush * 6)));
      const rad = (w < 700 ? 22 : Math.max(26, w * .025)), fill = Math.min(1, Math.max(0, (this.scroll - .04) / .52));
      this.step(steps, { src: [this.hose[0], this.hose[1], rad, 0], prv: prev, rate: this.flow > .05 ? .105 * this.flow : 0, grow: (this.intro > .16 ? .007 + .02 * this.intro : .004) + rush * .06, fill });
    }
    tickSign(dt) {
      if (this.trw) { this.trw += dt / 1.5; const W = this.w * .16 + 60; const x = -80 + this.trw * (this.w + W + 220); this.step(3, { trowel: [x, 0, W, 1] }); if (this.trw >= 1) { this.trw = 0; this.o.smoothed && this.o.smoothed(); } }
      let n = 0; while (this.pens.length && n++ < 40) { const [a, b] = this.pens.shift(); this.step(1, { pen: [b[0], b[1], this.w < 700 ? 6.5 : 8, 1], penPrev: a }); }
      this.intro = 1; if (this.idle < 3) this.step(1); this.press = (this.press || 0) + ((this.stampOn ? 1 : 0) - (this.press || 0)) * Math.min(1, dt * 7);
    }
    render() {
      const sign = this.o.mode === 'sign', cure = sign ? 0 : Math.min(1, Math.max(0, (this.scroll - .46) / .42)), L = sign ? 0 : 1;
      this.draw('NORM', this.N, { S: this.A, D: this.D, css: this.css, cell: [1 / this.sw, 1 / this.sh], letters: L });
      const [a, b, c] = this.tip ? this.arm(this.tip[0], this.tip[1]) : [[0, 0], [1, 1], [2, 2]];
      this.draw('SHOW', null, { N: this.N, D: this.D, B: this.base, T: this.det, M: this.M, css: this.css, letters: L, cure: cure * cure * (3 - 2 * cure), gs: 13 / this.cell * 1.15, boomOn: sign || !this.boom ? 0 : 1, flow: this.flow > .05 ? this.t * 9 + 1 : 0, dpr: this.dpr, P0: a, P1: b, P2: c, P3: this.hose || c, stampR: this.stampR && this.press > .01 ? this.stampR : [0, 0, 0, 0] });
    }
  }
  window.Slab = Slab;
})();
