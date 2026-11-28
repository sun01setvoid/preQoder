import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildGalaxyDensity,sampleGalaxyDensity} from '../galaxy-density.mjs';
const luminance=v=>v[0]*.2126+v[1]*.7152+v[2]*.0722;

test('spatial density is deterministic and occupies many vertical slices, including absorbing dust',()=>{
  const a=buildGalaxyDensity({dimensions:[32,32,32]}),b=buildGalaxyDensity({dimensions:[32,32,32]});
  assert.deepEqual(a.data,b.data);assert.equal(a.data.length,32**3*4);
  assert.ok(a.nonzero>10000);assert.ok(a.absorbing>100);
  const slices=new Set();
  for(let z=0;z<32;z++)for(let y=0;y<32;y++)for(let x=0;x<32;x++)if(a.data[((z*32+y)*32+x)*4]>10)slices.add(y);
  assert.ok(slices.size>16,'Starlight must exist throughout a volume, not one or two sheets');
});

test('a central bulge remains luminous off the plane while outer disc light falls away',()=>{
  const volume=buildGalaxyDensity({dimensions:[48,48,48]});
  const core=luminance(sampleGalaxyDensity(volume,[0,2,0]));
  const disc=luminance(sampleGalaxyDensity(volume,[14,2,0]));
  assert.ok(core>.02);assert.ok(core>disc*8,{core,disc});
  assert.ok(luminance(sampleGalaxyDensity(volume,[0,0,0]))>core);
});

test('dust is concentrated spatially near the disc and empty space does not acquire extinction',()=>{
  const volume=buildGalaxyDensity({dimensions:[48,48,48]});
  const lane=sampleGalaxyDensity(volume,[10,.1,4])[3],above=sampleGalaxyDensity(volume,[10,3,4])[3];
  assert.ok(lane>.001);assert.ok(lane>above*10);
  assert.deepEqual(sampleGalaxyDensity(volume,[100,0,0]),[0,0,0,0]);
  assert.ok(sampleGalaxyDensity(volume,[0,0,0]).every(Number.isFinite));
});

test('malformed voxel dimensions and reference data are rejected before allocation',()=>{
  assert.throws(()=>buildGalaxyDensity({dimensions:[0,32,32]}),/dimensions/);
  assert.throws(()=>buildGalaxyDensity({dimensions:[257,32,32]}),/dimensions/);
  assert.throws(()=>buildGalaxyDensity({reference:{width:2,height:2,data:new Uint8Array(3)}}),/reference/);
});
