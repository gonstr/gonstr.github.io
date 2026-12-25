// A dot is an empty playable cell. Spaces are outside the puzzle.
function panel(name,limit,...lines){
 const cols=Math.max(...lines.map(row=>row.length));
 const cells=new Set(),dots=[];
 lines.forEach((row,y)=>[...row].forEach((c,x)=>{
  if(c===' ')return;
  cells.add(y*cols+x);
  if(c==='W'||c==='B')dots.push([x,y,Number(c==='B')]);
 }));
 return {name,limit,cols,rows:lines.length,cells,dots};
}
export const sequence=[
 panel('Across',1,
  'WB',
  '..'),
 panel('Below',1,
  'W.W',
  '.B.'),
 panel('Opposite',1,
  'W..',
  '...',
  '..B'),
 panel('Elbow',1,
  'W.',
  '.WB.',
  '...B'),
 panel('Between',2,
  'W..',
  '.B.',
  '..W'),
 panel('Shelf',2,
  '...W',
  'B...',
  '..',
  'W.'),
 panel('Two arms',2,
  'W.  .W',
  '..  ..',
  'B.  .B',
  '......'),
 panel('Switchback',3,
  'W.B.',
  '.W..',
  ' .BW.',
  ' ...B'),
 panel('Threshold',4,
  ' W....',
  ' ..B.W',
  'B.....',
  '..B W.',
  '.W. .B',
  'B.. ..'),
 panel('Fork',3,
  'W.',
  '.. .B',
  '.B .W',
  '....W',
  '..W..')
];

// A cut follows one continuous run of shared edges in one connected piece.
// Parallel runs separated by a notch are independent, even on the same line.
export function seams(b,cells){
 const lines=[];
 for(const axis of [0,1]){
  const width=axis===0?b.cols:b.rows,height=axis===0?b.rows:b.cols;
  const id=(i,j)=>axis===0?j*b.cols+i:i*b.cols+j;
  const point=(i,j)=>axis===0?[i,j]:[j,i];
  for(let i=1;i<width;i++){
   let start=null;
   for(let j=0;j<=height;j++){
    if(j<height&&cells.has(id(i-1,j))&&cells.has(id(i,j))){
     start??=j;
    }else if(start!==null){
     lines.push([point(i,start),point(i,j)]);
     start=null;
    }
   }
  }
 }
 return lines;
}

export function divide(b,cells,[a,end]){
 const axis=a[0]===end[0]?0:1;
 const left=new Set([cells.values().next().value]);
 for(const id of left){
  const x=id%b.cols,y=Math.floor(id/b.cols);
  for(const next of [id-b.cols,id+b.cols,x>0?id-1:-1,x<b.cols-1?id+1:-1]){
   if(!cells.has(next)||left.has(next))continue;
   const nx=next%b.cols,ny=Math.floor(next/b.cols);
   const across=axis===0?nx!==x&&Math.max(x,nx)===a[0]:ny!==y&&Math.max(y,ny)===a[1];
   const along=axis===0?y:x;
   if(across&&along>=a[1-axis]&&along<end[1-axis])continue;
   left.add(next);
  }
 }
 return [left,new Set([...cells].filter(id=>!left.has(id)))];
}

export function conflicts(b,cells){
 const dots=b.dots.filter(([x,y])=>cells.has(y*b.cols+x));
 return dots.some(p=>p[2]!==dots[0][2])?dots:[];
}
