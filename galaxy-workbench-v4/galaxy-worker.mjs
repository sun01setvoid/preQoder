// Worker imports the exact content-versioned density module resolved by the page.
const source=new URL(self.location.href).searchParams.get('density');
const url=new URL(source,self.location.href);
if(url.origin!==self.location.origin)throw new Error('Density module must share the application origin');
const densityModule=import(url.href);
self.onmessage=async event=>{
  try{
    const {buildGalaxyDensity,buildSpiralStars}=await densityModule;
    const {dimensions,reference,count,seed}=event.data;
    const volume=buildGalaxyDensity({dimensions,reference});
    const stars=buildSpiralStars({reference,count,seed});
    self.postMessage({volume,stars},[volume.data.buffer,stars.positions.buffer,stars.colors.buffer,stars.sizes.buffer,stars.alphas.buffer]);
  }catch(error){self.postMessage({error:error.message});}
};
