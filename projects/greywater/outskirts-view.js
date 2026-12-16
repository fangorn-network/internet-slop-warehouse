export function outskirtsView(renderer,{draw=(scene,camera)=>renderer.render(scene,camera),sized=()=>{}}={}) {
  const gpu=renderer.getContext();
  const extension=gpu.getExtension('WEBGL_debug_renderer_info');
  const software=extension && /swiftshader|llvmpipe|software/i.test(gpu.getParameter(extension.UNMASKED_RENDERER_WEBGL));
  let scale=software?.60:1;
  let frames=0, slow=0, fast=0, nextAdjustment=0, width=1, height=1;

  function applySize() {
    const pixelCap=Math.sqrt(1250000/(width*height));
    const ratio=Math.min(devicePixelRatio,1.25,pixelCap)*scale;
    renderer.setDrawingBufferSize(width,height,ratio);
    sized();
  }
  return {
    software,
    get detailDistance() { return software || scale<.70 ? 88 : 155; },
    resize(w,h) {
      width=w;
      height=h;
      applySize();
    },
    render(scene,camera,now,elapsed,moving) {
      if (elapsed>0 && elapsed<3 && !document.hidden) {
        frames++;
        if (elapsed>.030) slow++;
        if (elapsed<.018) fast++;
      }
      if (frames>=18 && now>nextAdjustment) {
        const next=slow>frames*.55?Math.max(.42,scale-.14):!moving&&fast>frames*.90?Math.min(1,scale+.08):scale;
        if (next!==scale) {
          scale=next;
          applySize();
          nextAdjustment=now+2300;
        }
        frames=slow=fast=0;
      }
      draw(scene,camera);
    },
  };
}
