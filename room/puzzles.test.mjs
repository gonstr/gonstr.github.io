import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sequence,seams,divide,conflicts} from './puzzles.mjs';

test('a gap stops a cut before the opposite arm',()=>{
 const b=sequence[6];
 const horizontal=seams(b,b.cells).filter(([a,z])=>a[1]===1&&z[1]===1);
 assert.deepEqual(horizontal,[[[0,1],[2,1]],[[4,1],[6,1]]]);
 const halves=divide(b,b.cells,horizontal[0]);
 assert.deepEqual(halves.map(c=>c.size),[2,b.cells.size-2]);
 assert.ok(conflicts(b,halves[1]).length);
});

for(const b of sequence)test(b.name+' needs exactly '+b.limit+' cuts',()=>{
 const memo=new Map();
 function minimum(cells){
  if(!conflicts(b,cells).length)return 0;
  const key=[...cells].sort().join(',');
  if(memo.has(key))return memo.get(key);
  let best=Infinity;
  for(const cut of seams(b,cells)){
   const [a,z]=divide(b,cells,cut);
   assert.ok(a.size&&z.size,'a continuous seam must split the shape');
   best=Math.min(best,1+minimum(a)+minimum(z));
  }
  memo.set(key,best);
  return best;
 }
 assert.equal(minimum(b.cells),b.limit);
});
