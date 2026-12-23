// Coordinates are in simulation cells. Zones and walls use x, y, width, height.
const levels=[
 {name:'First ripple',initial:[[25,56]],goals:[[108,56]],answer:[[82,56]]},
 {name:'Between',goals:[[50,56],[110,56]],answer:[[80,56]]},
 {name:'Triad',goals:[[55,30],[115,44],[72,87]],answer:[[80,54]]},
 {name:'The headland',zone:[12,12,57,88],walls:[[78,-18,4,82]],goals:[[98,72],[65,84]],answer:[[64,72]]},
 {name:'Through the gate',zone:[12,10,50,92],walls:[[76,-18,5,54],[76,54,5,76]],goals:[[96,39],[95,51]],answer:[[60,45]]},
 {name:'The bend',zone:[12,12,59,30],walls:[[0,51,57,4],[86,19,4,93]],goals:[[60,67],[71,62]],answer:[[64,41]]},
 {name:'Mirror',zone:[20,59,120,34],walls:[[18,25,125,4]],goals:[[80,41,'strong']],answer:[[80,62]]},
 {name:'Sounding board',zone:[20,57,120,37],walls:[[18,24,125,4]],goals:[[65,42,'strong'],[95,42,'strong']],answer:[[80,61]]},
 {name:'Alcove',zone:[14,13,132,41],walls:[[48,70,4,31],[108,70,4,31],[48,97,64,4]],goals:[[56,84,'strong'],[104,84,'strong']],answer:[[80,49]]},
 {name:'Duet',limit:2,zone:[14,65,132,32],goals:[[80,41,'strong']],answer:[[71,66],[89,66]]},
 {name:'In step',limit:2,zone:[12,65,136,35],goals:[[59,40,'strong'],[101,40,'strong']],answer:[[59,66],[101,66]]},
 {name:'Still point',fixed:[[40,56]],goals:[[80,56,'quiet'],[108,56]],answer:[[132,56]]},
 {name:'A seam of silence',fixed:[[44,56]],goals:[[80,35,'quiet'],[80,77,'quiet'],[106,56],[54,56]],answer:[[129,56]]},
 {name:'Twin slits',zone:[20,10,120,28],walls:[[-18,48,69,4],[70,48,20,4],[109,48,69,4]],goals:[[62,54],[69,66,'quiet'],[88,65,'quiet'],[98,54]],answer:[[80,36]]},
 {name:'The instrument',limit:2,zone:[14,10,132,33],walls:[[21,55,4,49],[135,55,4,49],[21,100,118,4]],goals:[[80,86,'strong'],[48,72,'quiet'],[112,72,'quiet'],[80,54]],answer:[[47,37],[113,37]]}
];
const chapters=['Propagation','Openings','Reflection','Interference','Silence'];
