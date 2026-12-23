// W and B must be separated. G needs water, Q needs silence and D needs two hits.
function puzzle(drops,radius,rows,space=120){
 const pearls=[],key={W:'white',B:'black',G:'gold',Q:'quiet',D:'double'};
 rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
   if(key[ch])pearls.push([key[ch],320+(x-(row.length-1)/2)*space,300+(y-(rows.length-1)/2)*space]);
 }));
 return {waveRegions:1,drops,radius,pearls};
}
const levels=[
 puzzle(1,135,['WB'],170),
 puzzle(1,120,['WBW'],165),
 puzzle(1,165,['W.B','WWB','W.B'],140),
 puzzle(2,120,['WB','BW'],180),
 puzzle(2,155,['WBW','BWB','WBW'],145),
 puzzle(1,145,['G.G','.Q.'],115),
 puzzle(1,160,['Q.G','.W.','B.G'],120),
 puzzle(2,130,['GQG','W.B','GQG'],110),
 puzzle(2,165,['GW.B','QBBQ','B.WG'],125),
 puzzle(3,145,['G.B.G','WQWQW','B.G.B'],110),
 puzzle(2,145,['G.D.G'],115),
 puzzle(2,155,['W.G.B','..D..','B.G.W'],105),
 puzzle(2,170,['G.W.Q','..D..','Q.B.G'],100),
 puzzle(3,175,['G.W.G','.D.D.','B...B','.W.W.','GBG..'],90),
 puzzle(3,190,['B.G.W','.D.D.','W.B.W','.G.Q.','Q.WBG'],105)
];
