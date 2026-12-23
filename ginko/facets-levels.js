const chapterNames=['Separation','Pairs','Diamonds','Shapes','Neighbours','Sprouts','Mirrors','Twins','Exceptions'];
const levels=[
 // Move the boundary off centre, then change which way it runs.
 ['First split',1,'WB','WB'],
 ['The narrow end',1,'WWWB','W..B'],
 ['The middle row',1,'W.W','B..','B.B'],
 ['One change',1,'W.W','W..','B.B'],
 // Repeated colours can live in separate pieces.
 ['Between',2,'W.W','B.B','W.W'],
 ['Upright',2,'WBW','...','WBW'],
 // The last cut stops at the first. Move that junction by one cell.
 ['Turn the corner',2,'WBB','.W.','WWW'],
 ['Longer reach',2,'WBB','.B.','WWW'],
 ['Pinwheel',3,'WW.B','B..B','B.WW','B..W'],
 ['One more turn',4,'WW.B','B..B','B.WW','B..B'],
 // Uppercase letters are dots, lowercase letters are stars.
 // Start with pairs, substitute dots, then put two colours on the same board.
 ['Two pairs of stars',1,'wwww','....'],
 ['Trading places',1,'wW.','.wW'],
 ['One too many',1,'w.','W.','W.'],
 // Both cuts separate the dots. Swapping only the stars changes which cut works.
 ['Choose a colour',1,'.Ww','..B','b..'],
 ['Trade partners',1,'.Wb','..B','w..'],
 // A pair of black stars can share a piece with a white star and its dot.
 ['In company',1,'w.b','b.W','..W'],
 ['Borrowed light',2,'w.W','BW.','..w'],
 ['Room for two',2,'w.w.','BW.b','..bW'],
 ['Nightfall',3,'.B.w','B.bW','w..B','...w'],
 ['Far apart',4,'..bW.','B....','...w.','B...b','WwWWb'],
 // Diamonds sit midway along grid segments. Slide or turn one marker
 // on a familiar board to change the available opening cuts.
 ['A single mark',1,[[3,.5]],'....','....'],
 ['One stroke',1,[[.5,1],[3.5,1]],'....','....','....'],
 ['Two rails',2,[[1,1.5],[3,.5]],'....','....'],
 ['Around the bend',2,[[1,.5],[1,2.5],[2.5,1]],'W.W','...','W.W'],
 ['Across first',2,[[.5,1],[2.5,1],[1,2.5]],'W.W','...','W.W'],
 ['One side',2,[[2,.5]],'W.W','W..','B.B'],
 ['The other side',2,[[2,2.5]],'W.W','W..','B.B'],
 ['The crossing',3,[[1,.5],[1,2.5]],'WBW','...','WWW'],
 ['Parallel lives',3,[[.5,1]],'Ww.B','....','B..b','b.Ww'],
 ['Junction',4,[[2,.5],[2,3.5],[.5,1]],'Ww.B','...b','B.Ww','b..B'],
 // S = square, H = wider, V = taller. Change just the required proportion.
 ['Take a square',1,'S...','....'],
 ['Leave a strip',2,'S...','...H','....','....'],
 ['Standing room',1,'..V','S..'],
 ['Two windows',2,'S.H','..H'],
 ['Small squares',2,'SS','H.'],
 ['On its side',2,'VS','.S'],
 ['Pair of frames',2,[[2,.5]],'SW.B','W..B','..HH'],
 ['Picture window',3,'SW.B','W..B','..HH','V..B'],
 ['A narrow ledge',3,'H..H','S..W','V..S','B..W'],
 ['Patchwork',4,'H..S','S..W','V..S','B..W'],
 // A and C are separate pairs. Each pair needs a shared edge.
 // Start with one pair, then separate both colours with the same cut.
 ['Close by',1,'..AA','....'],
 ['Two colours',1,'A.C','A..','..C'],
 ['Over the wall',2,'A.A','WWB','..W'],
 ['By the window',2,'A.S','..A','..H'],
 ['Two pairs',2,'ACS','.C.','..A'],
 ['Take turns',2,'ACV','.C.','..A'],
 ['Through the middle',3,[[2,.5],[1,1.5],[2.5,1]],'A.A','...'],
 ['Next door',3,[[2,.5],[1,1.5],[2.5,1]],'...','.AA'],
 ['Alongside',3,'A..W','W..B','B.AC','B.CB'],
 ['Common ground',4,'A..W','W..B','B.AC','B.CS'],
 // G = seed. Every piece, including an otherwise blank one, needs one.
 ['Three shoots',2,'GGG','...'],
 ['A fork',2,'G.G','G.H'],
 ['No empty strip',2,'GG.','...','G.V'],
 ['On the seam',2,[[1,.5]],'G.G','..G'],
 ['Stripes',2,'GHG','W.B','G..'],
 ['Across the grain',2,'GWG','H..','GB.'],
 ['Four corners',3,'GG','GG'],
 ['Under cover',3,[[1,.5],[1,2.5]],'GGW','W.B','G.G'],
 ['Orchard',3,'G.WG','W..B','B.WW','G..G'],
 ['Grove',4,'G.WG','B..B','G.SG','W.GB'],
 // A reflected cut costs one move, even when it creates two seams.
 ['Reflected band',1,'vertical','WBBBW','.....'],
 ['Through the centre',1,'vertical','WWBB','....'],
 ['Still water',1,'horizontal','W.','B.','W.'],
 ['Opposite shores',2,'horizontal','W.W','BBB','W.W','B.B','W.W'],
 ['Two gates',2,'vertical','WBBW','B..B'],
 ['The pivot',2,'horizontal','WB','B.','B.','WB'],
 ['Glasshouse',2,'vertical','G.G.G','W...W','B...B','G...G'],
 ['Moving walls',3,'vertical','G.G.G','W.S.W','B...B','G.G.G'],
 ['Arcade',3,'vertical','WBBW','BWWB','BWWB'],
 ['Kaleidoscope',4,'vertical','WBBW','WWWB','BWWB'],
 // T = matched rectangles. Quarter turns are allowed.
 ['Balance',1,'T....T','......'],
 ['The spare strip',2,'T.T','...'],
 ['Above and below',1,'T..','...','..T','...'],
 ['Off centre',2,'T..','...','T..'],
 ['Quarter twist',2,[[1,.5],[2.5,1]],'T..','..T'],
 ['Two measures',2,[[1,.5]],'T.W','B.T'],
 ['Same size',3,'TW.B','B..T','W..W'],
 ['Across the gap',3,'T..B','B..T','B.WW','W..W'],
 ['The double',3,'TW.B','B..T','W..W','....'],
 ['Cut from one cloth',4,'TW.B','B..T','WS.W','....'],
 // X = cancel exactly one conflicting local clue.
 ['One exception',1,'WWB','BXB'],
 ['The exception moves',1,'BWW','BXB'],
 ['A spare partner',1,'WwW','..X','B.B'],
 ['Spare star',2,'wBX','WBB'],
 ['A false frame',2,'SXH','SBW','...'],
 ['The odd partner',2,'wXB','WWW','..B'],
 ['Cross purposes',2,'XWB','WBW','WBX'],
 ['An alibi',3,'XW.B','S..B','B.WW','B..B'],
 ['The last word',3,'Ww.B','B..b','b.Ww','X..W'],
 ['Facets',4,'Ww.B','B.Bb','b.Ww','X..W']
].map(([name,limit,...lines])=>{
 const mirror=['horizontal','vertical'].includes(lines[0])?lines.shift():null;
 const diamonds=Array.isArray(lines[0])?lines.shift():[];
 return {facets:2,name,limit,diamonds,mirror,cols:lines[0].length,rows:lines.length,
  dots:lines.flatMap((row,y)=>[...row].flatMap((c,x)=>c==='.'?[]:[[x,y,'WBwb1234SHVACGTX'.indexOf(c)]]))
 };
});
