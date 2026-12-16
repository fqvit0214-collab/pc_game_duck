import * as T from 'three';
import { usePrefs, useView, barrel } from '../../preferences';
import { useDisplay } from './display';

// Linear scene colour, one output transform. DOM overlays are composed by Chromium afterwards.
export function createPipeline(renderer:T.WebGLRenderer, scene:T.Scene, camera:T.PerspectiveCamera) {
  // Nested mirror renders, the depth pass and HDR resolve belong to one presented frame.
  renderer.info.autoReset=false;
  const capable = renderer.extensions.has('EXT_color_buffer_float');
  const size = new T.Vector2();
  const target = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, depthTexture:new T.DepthTexture(1,1), minFilter:T.LinearFilter,
  });
  const uniforms = {
    image:{value:target.texture}, depths:{value:target.depthTexture}, pixel:{value:new T.Vector2()},
    range:{value:new T.Vector2()}, focus:{value:10}, blur:{value:0}, glow:{value:0},
    grain:{value:0}, distortion:{value:0}, corners:{value:0}
  };
  const material = new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D image, depths;
      uniform vec2 pixel,range;
      uniform float focus,blur,glow,grain,distortion,corners;
      void main() {
        vec2 p=vUv*2.-1.;
        vec2 uv=.5+.5*p*(1.+distortion*dot(p,p))/(1.+2.*distortion);
        vec3 col=texture2D(image,uv).rgb;
        float z=texture2D(depths,uv).r;
        float distanceZ=range.x*range.y/(range.y-z*(range.y-range.x));
        float coc=blur*smoothstep(0.05,.64,abs(distanceZ-focus)/max(1.,distanceZ));
        vec2 d=pixel*(1.1+coc*5.);
        vec3 soft=.25*(texture2D(image,uv+d).rgb+texture2D(image,uv-d).rgb+
            texture2D(image,uv+vec2(-d.x,d.y)).rgb+texture2D(image,uv+vec2(d.x,-d.y)).rgb);
        col=mix(col,soft,clamp(.16+coc,0.,.92))+glow*max(soft-vec3(1.15),vec3(0.));
        col*=1.-corners*smoothstep(.44,1.85,dot(p,p));
        gl_FragColor=vec4(max(col,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=grain*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
      }`
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  const flat = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const pass = new T.Scene();
  pass.add(quad);
  const stats={hdr:false,draws:0,triangles:0,luminance:.45,pixels:[0,0]};
  const sample=new Uint16Array(4);
  let meterAt=0,disposed=false,measuring=false;
  function draw(now:number,dt:number) {
    renderer.info.reset();
    const prefs=usePrefs.getState();
    const view=useView.getState();
    stats.hdr=capable && prefs.hdr;
    const exposure=T.MathUtils.clamp(.94+(.42-stats.luminance)*.23,.84,1.04);
    renderer.toneMappingExposure=T.MathUtils.damp(renderer.toneMappingExposure,stats.hdr?exposure:.94,1.2,dt);
    renderer.getDrawingBufferSize(size);
    stats.pixels[0]=size.x;
    stats.pixels[1]=size.y;
    if(!stats.hdr){
      renderer.render(scene,camera);
      stats.draws=renderer.info.render.calls;
      stats.triangles=renderer.info.render.triangles;
      return;
    }
    const scale=useDisplay.getState().quality==='light' && !view.photo ? .86 : 1;
    const w=Math.max(1,Math.round(size.x*scale)),h=Math.max(1,Math.round(size.y*scale));
    stats.pixels[0]=w;
    stats.pixels[1]=h;
    target.setSize(w,h);
    uniforms.pixel.value.set(1/w,1/h);
    uniforms.range.value.set(camera.near,camera.far);
    uniforms.focus.value=view.focus;
    uniforms.blur.value=view.photo?view.aperture:0;
    uniforms.glow.value=prefs.bloom && !prefs.comfort?.11:0;
    uniforms.grain.value=prefs.grain && !prefs.comfort?.018:0;
    uniforms.distortion.value=barrel();
    uniforms.corners.value=prefs.vignette?.17:0;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    stats.draws=renderer.info.render.calls;
    stats.triangles=renderer.info.render.triangles;
    if(now>=meterAt && !prefs.comfort && !measuring) {
      measuring=true;
      meterAt=now+1100;
      const offset=(Math.floor(now/1100)%3-1)*.18;
      renderer.readRenderTargetPixelsAsync(target,Math.floor(w*(.5+offset)),Math.floor(h*.56),1,1,sample)
        .then(()=>{
          if(disposed)return;
          const luma=[.2126,.7152,.0722].reduce((v,k,i)=>v+k*T.DataUtils.fromHalfFloat(sample[i]),0);
          if(Number.isFinite(luma))stats.luminance=T.MathUtils.lerp(stats.luminance,Math.min(1.4,luma),.26);
        })
        .catch(()=>{meterAt=Number.POSITIVE_INFINITY})
        .finally(()=>{measuring=false});
    }
    renderer.setRenderTarget(null);
    renderer.render(pass,flat);
    stats.draws=renderer.info.render.calls;
    stats.triangles=renderer.info.render.triangles;
  }
  return {draw,stats,dispose(){
    disposed=true;
    target.dispose();material.dispose();quad.geometry.dispose();pass.clear();
  }};
}
