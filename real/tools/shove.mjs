import {open} from "../skylot/e2e/play/drive.mjs";
const o=await open({url:"http://127.0.0.1:8415/real/index.html?sample&still&t=16.8&q=low",w:900,h:600});await o.until("window.REAL&&REAL.S.frames>60",40);
const s=()=>o.js("(()=>{const c=REAL.cars[4],p=c.b.translation(),v=c.b.linvel();return [p.x-29.3,p.y,p.z,v.x,v.z].map(n=>+n.toFixed(2)).join(' ')})()");
console.log("off,y,along,vx,vz:",await s());await o.js("REAL.cars[4].b.applyImpulse({x:-5000,y:0,z:0},true);0");for(let i=0;i<9;i++){await o.sleep(i<4?150:900);console.log(await s())}
// a block right in front of a moving car: does it stop?
await o.js("(()=>{const c=REAL.cars.find(c=>c.speed>5),p=c.b.translation();window.K=REAL.cars.indexOf(c);const b=REAL.drop(p.x+(c.way?c.dir*7:0),p.y-8.5,p.z+(c.way?0:c.dir*7));window.B=b;return 0})()");for(let i=0;i<5;i++){await o.sleep(700);console.log("speed",await o.js("[K,REAL.cars[K].speed.toFixed(2),B.translation().x.toFixed(1),B.translation().z.toFixed(1)].join(' ')"))}
console.log(o.errors);o.close();
