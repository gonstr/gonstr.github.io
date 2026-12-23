// Run with node --test facets.test.cjs. Use the browser's actual worker code.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const context=vm.createContext({importScripts:file=>vm.runInContext(source(file),context)});
const {levels,first,applyCut,solve,irreversible,boardFaults,divisions}=vm.runInContext(
 source('facets-levels.js')+'\n'+source('facets-solver.js')+
 '\n({levels,first,applyCut,solve,irreversible,boardFaults,divisions})',context);

test('every board solves within its intended minimum without early failure',()=>{
 assert.equal(levels.length,90);
 assert.ok(levels.every(b=>!b.dots.some(p=>p[2]>=4&&p[2]<=7)));
 for(const [i,b] of levels.entries()){
  const plan=solve(b);
  assert.equal(plan?.length,b.limit,b.name);
  assert.ok(b.limit<=4&&(b.limit<4||i%10===9),b.name);
  let pieces=[first(b)];
  for(const cut of plan){
   assert.ok(boardFaults(pieces).length,b.name);
   pieces=applyCut(pieces,cut);
   assert.ok(pieces,b.name);
   assert.equal(irreversible(pieces).length,0,b.name);
  }
  assert.equal(boardFaults(pieces).length,0,b.name);
 }
});

test('the first six star boards each require a specific cut and teach both kinds of partner',()=>{
 const partners=new Set();
 for(const board of levels.slice(10,16)){
  const piece=first(board);
  const wins=divisions(piece).filter(move=>!boardFaults(move.children).length);
  assert.equal(wins.length,1,board.name);
  for(const child of wins[0].children){
   for(const star of child.dots.filter(p=>p[2]===2||p[2]===3)){
    const matches=child.dots.filter(p=>p!==star&&p[2]<4&&p[2]%2===star[2]%2);
    assert.equal(matches.length,1);
    partners.add(matches[0][2]);
   }
  }
 }
 assert.deepEqual(partners,new Set([0,1,2,3]));
});

test('swapping only the stars in 14 and 15 changes the required cut',()=>{
 const [a,b]=levels.slice(13,15);
 assert.deepEqual(Array.from(a.dots,([x,y,t])=>[x,y,t<2?t:5-t]),structuredClone(b.dots));
 for(const [puzzle,other] of [[a,b],[b,a]]){
  const [cut]=solve(puzzle);
  const errors=boardFaults(applyCut([first(other)],cut));
  assert.equal(errors.length,2);
  assert.ok(errors.every(p=>p[2]===2||p[2]===3));
 }
});

test('cutting a blank strip is legal, but a seeded board needs a seed on both sides',()=>{
 const cut=[[1,0],[1,2]];
 const board={cols:3,rows:2,dots:[[1,0,13],[2,1,13]]};
 const pieces=applyCut([first(board)],cut);
 assert.equal(irreversible(pieces).length,1);
 const empty=applyCut([first({...board,dots:[]})],cut);
 assert.equal(boardFaults(empty).length,0);
});

test('mirrored cuts split both sides, including cuts made after the first move',()=>{
 const b={cols:4,rows:3,dots:[],mirror:'vertical'};
 const pieces=applyCut([first(b)],[[1,0],[1,3]]);
 assert.equal(pieces.length,3);
 assert.equal(applyCut(pieces,[[0,2],[1,2]]).length,5);
 assert.equal(applyCut([first(b)],[[2,0],[2,3]]).length,2);
});

test('twins can rotate, and equal area alone is insufficient',()=>{
 const b={cols:3,rows:2,dots:[[0,0,14],[2,1,14]]};
 const split=applyCut([first(b)],[[1,0],[1,2]]);
 assert.equal(boardFaults(split).length,2);
 assert.equal(boardFaults(applyCut(split,[[1,1],[3,1]])).length,0);
 const larger=first({...b,cols:4,rows:4});
 const parts=applyCut([larger],[[1,0],[1,4]]);
 const strips=applyCut(parts,[[3,0],[3,4]]);
 assert.equal(boardFaults(applyCut(strips,[[1,2],[3,2]])).length,2);
});

test('cancellation must repair a conflict, and cannot erase a ring',()=>{
 const errors=dots=>boardFaults([first({cols:3,rows:2,dots})]).length;
 assert.equal(errors([[0,0,15],[1,0,0],[2,0,1]]),0);
 assert.ok(errors([[0,0,15],[1,0,0]]));
 assert.ok(errors([[0,0,15],[1,0,11]]));
});

// Check the optimiser against exhaustive play on small custom boards.
function brute(pieces){
 if(!boardFaults(pieces).length)return 0;
 let best=Infinity;
 for(const p of pieces)for(const {cut} of divisions(p)){
  best=Math.min(best,1+brute(applyCut(pieces,cut)));
 }
 return best;
}
test('solver matches exhaustive play with linked pieces and mirrors',()=>{
 for(const mirror of [null,'horizontal','vertical']){
  for(let a=0;a<6;a++)for(let b=a+1;b<6;b++){
   const dots=Array.from({length:6},(_,i)=>[i%3,Math.floor(i/3),i===a||i===b?14:8+i%3]);
   for(const p of dots.filter(d=>d[2]!==14).slice(0,2))p[2]=11;
   const board={cols:3,rows:2,dots,mirror};
   assert.equal(solve(board)?.length??Infinity,brute([first(board)]));
  }
 }
});
