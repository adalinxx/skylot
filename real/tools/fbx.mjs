import fs from 'node:fs';
const el=()=>({style:{},addEventListener(){},removeEventListener(){},set src(v){}});
globalThis.document={createElementNS:el,createElement:el};globalThis.window=globalThis;globalThis.self=globalThis;
const P='/private/tmp/claude-501/s/791142948387/scratchpad/look/pkg/three-0.188.0/';
export const THREE=await import(P+'build/three.module.js');
import {register} from 'node:module';
export const {FBXLoader}=await import(P+'examples/jsm/loaders/FBXLoader.js');
export const read=f=>{const b=fs.readFileSync(f);return new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')};
