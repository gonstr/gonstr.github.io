// The player and the solver both aim in whole board units.
const width=640,height=600;
function hitMask(board,[x,y]){
 const r2=board.radius**2;
 let mask=0;
 board.pearls.forEach(([,a,b],i)=>{
   if((a-x)**2+(b-y)**2<=r2)mask|=1<<i;
 });
 return mask;
}
function rules(board){
 const masks={white:0,black:0,gold:0,quiet:0,double:0};
 board.pearls.forEach(([kind],i)=>masks[kind]|=1<<i);
 return masks;
}
// Each of the eight membership patterns belongs to one region, including
// the water outside all the waves. Return every pearl in a mixed region.
function conflicts({white,black},a=0,b=0,c=0){
 if(!white||!black)return 0;
 let bad=0;
 while(white){
   const bit=white&-white;
   const region=(a&bit?a:~a)&(b&bit?b:~b)&(c&bit?c:~c);
   if(black&region)bad|=(white|black)&region;
   white&=~region;
 }
 return bad;
}
function failures(r,a=0,b=0,c=0){
 const any=a|b|c,twice=(a&b|a&c|b&c)&~(a&b&c);
 return (r.gold&~any)|(r.quiet&any)|(r.double&~twice)|conflicts(r,a,b,c);
}
