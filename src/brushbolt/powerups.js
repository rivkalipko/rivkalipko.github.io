export const POWERUPS={shield:{name:'Shield',icon:'◇',color:0x01f8fb,duration:20},magnet:{name:'Magnet',icon:'⊂',color:0xee8cc3,duration:9},focus:{name:'Slow motion',icon:'◷',color:0xf0f7a0,duration:6}};
export class PowerupState{
 constructor(){this.reset();}
 reset(){this.remaining={shield:0,magnet:0,focus:0};this.protected=new Set();this.grace=0;this.streak=0;this.bestStreak=0;this.comboLeft=0;}
 activate(kind){if(POWERUPS[kind])this.remaining[kind]=POWERUPS[kind].duration;}
 tick(dt){for(const key in this.remaining)this.remaining[key]=Math.max(0,this.remaining[key]-dt);this.grace=Math.max(0,this.grace-dt);this.comboLeft=Math.max(0,this.comboLeft-dt);if(!this.comboLeft)this.streak=0;}
 get speedFactor(){return this.remaining.focus>0?.65:1;}
 get multiplier(){return this.streak>=20?3:this.streak>=10?2:1;}
 collect(){this.streak++;this.bestStreak=Math.max(this.bestStreak,this.streak);this.comboLeft=3;return this.multiplier;}
 absorb(entity){if(this.protected.has(entity))return true;if(this.remaining.shield>0||this.grace>0){this.remaining.shield=0;this.protected.add(entity);this.grace=.65;return true;}return false;}
 forget(entity){this.protected.delete(entity);}
}
