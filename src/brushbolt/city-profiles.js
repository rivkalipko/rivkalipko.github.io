// Stylized, procedural city environments: these are not reconstructed maps.
export const INSPIRATION='f0f7a03303fb0b01f8fb5e8c';
const profiles={
 metro:{name:'Metro City',style:'brick',walls:[0x9e7462,0xb3aaa0,0x86989a],roof:0x3f5059,tree:'broad',green:0x506c4a,sky:0xb1c8d2,accent:0x01f8fb,height:1,water:false},
 tokyo:{name:'Tokyo',style:'neon',walls:[0xaaa9a2,0x879da6,0xbba993],roof:0x415261,tree:'broad',green:0x4c6b49,sky:0xafbacb,accent:0x01f8fb,height:1.35,water:false},
 paris:{name:'Paris',style:'mansard',walls:[0xd1c1a3,0xc1af90,0xd9ceb7],roof:0x485a6c,tree:'broad',green:0x587444,sky:0xbbcbd6,accent:0xf0f7a0,height:.8,water:true},
 london:{name:'London',style:'brick',walls:[0x986d57,0xab856c,0xc0b196],roof:0x4b5359,tree:'broad',green:0x466744,sky:0xa7b6c0,accent:0xe76954,height:.9,water:true},
 newyork:{name:'New York',style:'tower',walls:[0x8d7665,0xaaa496,0x708b99],roof:0x49555c,tree:'broad',green:0x55724b,sky:0xa7becd,accent:0xf0bf50,height:1.9,water:true},
 sanfrancisco:{name:'San Francisco',style:'terrace',walls:[0xc2b99f,0xa8bebb,0xb99189],roof:0x5a696d,tree:'pine',green:0x4e6b52,sky:0xc0d0d6,accent:0xe17750,height:.75,water:true,hills:true},
 amsterdam:{name:'Amsterdam',style:'gable',walls:[0x956c51,0xb48b6c,0x735950],roof:0x414d54,tree:'broad',green:0x557747,sky:0xb3c7d1,accent:0xf0bd68,height:.72,water:true},
 dubai:{name:'Dubai',style:'glass',walls:[0x8daab8,0xb9c8c9,0xc3b498],roof:0x81969e,tree:'palm',green:0x747345,sky:0xdac9ac,accent:0xf0d08c,height:2.2,water:true,desert:true},
 rio:{name:'Rio de Janeiro',style:'terrace',walls:[0xe4bf8e,0xe1d6c0,0xb9c5b5],roof:0x9a7056,tree:'palm',green:0x427047,sky:0xa8d4df,accent:0x03fb0b,height:1,water:true,hills:true},
 sydney:{name:'Sydney',style:'glass',walls:[0xb1bdc2,0xcbbd9f,0x829ca8],roof:0x506775,tree:'palm',green:0x53774d,sky:0xa4cfdf,accent:0x01f8fb,height:1.3,water:true},
 singapore:{name:'Singapore',style:'glass',walls:[0xa5bfc3,0xc5c5ae,0x80a3a7],roof:0x536e72,tree:'palm',green:0x41764d,sky:0xb4d0d4,accent:0x03fb0b,height:1.7,water:true},
 rome:{name:'Rome',style:'terrace',walls:[0xc99b76,0xd7b78c,0xd2a68f],roof:0x986b51,tree:'pine',green:0x617047,sky:0xc7d2d7,accent:0xf0c474,height:.75,water:false}
};
const aliases=[[/tokyo|osaka|kyoto|japan/i,'tokyo'],[/paris|lyon|france/i,'paris'],[/london|manchester|united kingdom|england/i,'london'],[/new york|manhattan|chicago/i,'newyork'],[/san francisco/i,'sanfrancisco'],[/amsterdam|netherlands|dutch/i,'amsterdam'],[/dubai|abu dhabi|united arab emirates/i,'dubai'],[/rio de janeiro|brazil/i,'rio'],[/sydney|melbourne|australia/i,'sydney'],[/singapore|hong kong/i,'singapore'],[/rome|roma|italy|italian/i,'rome']];
export function cityProfile(city){
 if(!city||city===true)return {...profiles.metro,key:'metro',exact:false};
 const title=typeof city==='string'?city:city.title,description=city.description||'',match=aliases.find(([re])=>re.test(title))||aliases.find(([re])=>re.test(description));
 let key=match?.[1];
 if(!key){const lat=city.coordinates?.lat;key=Number.isFinite(lat)&&Math.abs(lat)<24?'singapore':'metro';}
 return {...profiles[key],name:title,key,exact:false};
}
export function seededRandom(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h+=0x6D2B79F5;let t=Math.imul(h^h>>>15,1|h);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296;};}
export function districtFor(index,seed){const rng=seededRandom(`${seed}:${index}`);return {kind:['streets','park','market','station','waterfront'][Math.floor(rng()*5)],variation:rng(),seed:`${seed}:${index}`};}
