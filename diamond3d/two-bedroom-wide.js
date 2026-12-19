// Traçado sobre os PNGs comerciais de 2048 × 1024. As cotas verticais são
// ilustrativas; as coordenadas da vista superior são próprias de cada tipo.
const block=(kind,height,polygon)=>({kind,height,polygon});
function rect(kind,height,x,y,right,bottom){
  return block(kind,height,[[x,y],[right,y],[right,bottom],[x,bottom]]);
}
function rounded(kind,height,x,y,right,bottom,r){
  const polygon=[];
  const corners=[[right-r,y+r,-90],[right-r,bottom-r,0],[x+r,bottom-r,90],[x+r,y+r,180]];
  for(const [cx,cy,start] of corners)for(let j=0;j<=3;j++){
    const a=(start+j*30)*Math.PI/180;
    polygon.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
  }
  return block(kind,height,polygon);
}
function oval(kind,height,cx,cy,rx,ry=rx){
  return block(kind,height,Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;
    return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
  }));
}
function bar(kind,height,x1,y1,x2,y2,width){
  const length=Math.hypot(x2-x1,y2-y1);
  const dx=(y1-y2)*width/(2*length),dy=(x2-x1)*width/(2*length);
  return block(kind,height,[[x1+dx,y1+dy],[x2+dx,y2+dy],[x2-dx,y2-dy],[x1-dx,y1-dy]]);
}
const wall=(...box)=>rect('wall',1.09,...box);
const glass=(...box)=>rect('glass',.56,...box);
const door=(...line)=>bar('door',.86,...line,5);
const rug=(...box)=>rect('rug',.012,...box);
const counter=(...box)=>rect('counter',.9,...box);
const cabinet=(...box)=>rect('wood',1.02,...box);
function bed(x,y,right,bottom,double){
  const h=bottom-y,w=right-x;
  const pillow=(top,base)=>rounded('bed',.64,x+w*.066,top,x+w*.241,base,6);
  return [
    rounded('bed',.52,x,y,right,bottom,7),
    rect('wood',.71,x-4,y+2,x+2,bottom-2),
    ...(double?[pillow(y+h*.085,y+h*.43),pillow(y+h*.55,y+h*.90)]:[pillow(y+h*.09,bottom-h*.10)])
  ];
}
function sofa(x,y,right,bottom,facesDown){
  const w=right-x,h=bottom-y;
  const backY=facesDown?y+1:bottom-h*.21, backB=facesDown?y+h*.21:bottom-1;
  return [
    rounded('sofa',.44,x,y,right,bottom,Math.min(28,h*.31)),
    rounded('sofa',.76,x+w*.12,backY,right-w*.12,backB,h*.085),
    rounded('sofa',.62,x+2,y+h*.14,x+w*.11,bottom-h*.13,w*.042),
    rounded('sofa',.62,right-w*.11,y+h*.14,right-2,bottom-h*.13,w*.042)
  ];
}
function tvStand(x,y,right,bottom){
  const w=right-x,h=bottom-y,cy=y+h*.42;
  return [rect('wood',.39,x,y,right,bottom),rect('metal',.92,x+w*.14,cy-2,right-w*.14,cy+2)];
}
function stool(x,y,right,bottom){
  return [rounded('chair',.65,x,y,right,bottom,5),
    rounded('wood',.82,right-9,y+1,right-1,bottom-1,3)];
}
function toilet(x,y,right,bottom){
  return [oval('fixture',.42,x+(right-x)*.41,(y+bottom)/2,(right-x)*.4,(bottom-y)*.46),
    rect('fixture',.61,right-(right-x)*.25,y,right,bottom)];
}
function basin(x,y,right,bottom){
  return [rect('wood',.76,x,y,right,bottom),
    rounded('fixture',.79,x+3,y+3,right-3,bottom-3,3)];
}
function outlinePlant(x,y,r,height=.42){
  const polygon=Array.from({length:22},(_,i)=>{
    const a=i*Math.PI/11,d=r*(i%2?.64:1);
    return [x+d*Math.cos(a),y+d*Math.sin(a)];
  });
  return block('plant',height,polygon);
}

const t03={
  width:2048,height:1024,pixelsPerMeter:148,
  outline:[[41,227],[830,227],[830,162],[1234,162],[1234,227],[1619,227],[1619,862],[41,862]],
  solids:[
    // Perímetro, três janelas da fachada superior e guarda-corpo da varanda.
    wall(41,227,64,862),wall(64,227,327,250),glass(327,232,533,247),
    wall(533,227,623,250),glass(623,233,699,248),wall(699,227,837,250),
    wall(837,261,933,286),glass(933,263,1228,282),
    glass(831,163,1234,167),glass(831,167,835,226),glass(1229,167,1234,228),
    wall(1228,227,1619,250),wall(1597,250,1619,862),
    wall(64,847,1091,862),wall(1209,847,1597,862),
    wall(64,784,586,805),wall(585,718,600,847),wall(585,249,599,613),
    // A abertura do banho e a entrada do segundo quarto têm folhas distintas.
    wall(599,546,619,560),wall(708,546,811,561),wall(821,249,838,452),
    wall(811,452,849,601),wall(822,601,838,713),
    wall(848,591,1119,601),wall(1220,591,1229,601),
    wall(1228,250,1242,411),wall(1242,397,1330,411),wall(1227,411,1231,590),wall(1229,736,1242,847),
    door(586,717,489,679),door(620,547,650,463),
    door(1223,596,1179,556),door(1206,844,1168,736),
    rug(166,328,399,594),...bed(83,354,368,568,true),
    oval('table',.48,122,319,31),rect('wood',.48,92,569,152,630),
    outlinePlant(119,598,13,.62),outlinePlant(531,288,24,.49),
    rect('wood',.70,79,708,462,780),
    rect('tile',.048,605,253,817,374),bar('glass',.78,606,375,816,375,3),
    rect('metal',.98,698,287,727,315),...toilet(713,450,811,513),...basin(754,567,819,648),
    ...bed(855,375,1094,490,false),cabinet(849,502,896,589),
    oval('table',.43,935,332,31),outlinePlant(878,333,24),outlinePlant(863,516,10,1.12),
    rug(869,686,1064,803),...sofa(862,601,1067,692,true),...tvStand(856,809,1074,843),
    counter(1230,414,1330,612),counter(1498,253,1594,355),
    counter(1498,362,1594,750),counter(1359,753,1594,848),
    rect('metal',1.10,1254,749,1343,844),rect('fixture',.91,1256,262,1336,349),
    ...stool(1348,429,1413,497),...stool(1348,529,1413,598)
  ]
};
const t04={
  width:2048,height:1024,pixelsPerMeter:146,
  outline:[[45,167],[1093,167],[1093,189],[1203,189],[1203,167],[1623,167],
    [1623,792],[1240,792],[1240,859],[828,859],[828,792],[45,792]],
  solids:[
    wall(45,167,67,791),wall(67,167,1093,189),wall(1203,167,1623,189),
    wall(1597,189,1623,792),wall(67,765,333,790),glass(333,768,538,785),
    wall(538,767,627,790),glass(627,769,699,785),wall(699,765,841,790),
    wall(839,736,937,758),glass(937,737,1225,755),
    glass(828,790,839,854),glass(832,849,1238,858),glass(1229,790,1239,850),
    wall(1225,766,1597,791),wall(590,189,604,295),wall(590,396,605,766),
    wall(604,463,624,477),wall(711,464,814,478),
    wall(824,318,839,427),wall(814,427,849,569),wall(824,569,840,737),
    wall(849,428,1119,446),wall(1204,428,1228,443),
    wall(1229,189,1243,296),wall(1224,442,1229,611),wall(1228,611,1330,625),wall(1228,625,1243,766),
    door(590,296,493,332),door(623,478,656,558),door(1204,430,1128,490),
    door(1204,190,1161,298),
    rug(167,423,400,702),...bed(89,453,372,672,true),
    rect('wood',.48,98,393,160,453),oval('table',.48,128,700,30),
    outlinePlant(128,420,15,.65),outlinePlant(544,724,27),
    rect('wood',.70,136,197,520,262),
    rect('tile',.048,608,645,820,765),bar('glass',.78,609,644,820,644,3),
    rect('metal',.98,699,702,729,730),...toilet(717,514,812,570),...basin(754,380,822,461),
    ...bed(852,630,1080,728,false),cabinet(850,447,912,596),
    oval('table',.35,869,615,17),outlinePlant(869,615,13,.46),
    rug(880,256,1085,375),...sofa(854,338,1066,427,false),...tvStand(883,194,1082,233),
    counter(1229,417,1329,610),counter(1358,191,1594,282),
    counter(1498,282,1594,661),counter(1497,665,1594,765),
    rect('metal',1.10,1255,194,1341,289),rect('fixture',.91,1258,673,1335,754),
    ...stool(1342,432,1411,499),...stool(1342,530,1411,597)
  ]
};
const t05={
  width:2048,height:1024,pixelsPerMeter:149,
  outline:[[40,185],[1091,185],[1091,198],[1207,198],[1207,185],[1624,185],
    [1624,826],[1239,826],[1239,893],[831,893],[831,826],[40,826]],
  solids:[
    wall(40,185,62,825),wall(62,185,1091,203),wall(1207,185,1623,203),
    wall(1601,203,1623,826),wall(62,802,337,825),glass(337,804,545,820),
    wall(545,803,633,825),glass(633,804,708,820),wall(708,803,839,825),
    wall(839,769,932,792),glass(932,771,1229,787),
    glass(831,825,837,892),glass(837,888,1238,893),glass(1233,825,1238,888),
    wall(1229,802,1600,825),wall(585,203,600,314),wall(585,422,600,803),
    wall(600,492,620,505),wall(709,492,813,506),
    wall(824,352,839,451),wall(812,451,849,599),wall(824,599,840,770),
    wall(849,450,1117,461),wall(1185,449,1230,461),
    wall(1230,203,1246,315),wall(1226,461,1231,642),wall(1230,642,1332,657),wall(1230,657,1246,803),
    door(587,312,494,350),door(619,506,649,588),door(1186,452,1126,513),
    door(1207,202,1168,314),
    rug(165,454,452,747),...bed(82,482,372,721,true),
    rect('wood',.46,95,422,151,479),oval('table',.47,121,741,30),
    outlinePlant(120,451,15,.66),outlinePlant(536,759,27),
    rect('wood',.70,126,196,516,281),
    rect('tile',.048,607,679,819,801),bar('glass',.78,608,679,818,679,3),
    rect('metal',.98,698,738,729,765),...toilet(714,546,812,603),...basin(754,405,822,486),
    ...bed(852,651,1085,758,false),cabinet(848,464,894,639),outlinePlant(869,481,12,1.12),
    rug(883,282,1086,402),...sofa(855,367,1077,450,false),...tvStand(881,204,1092,254),
    counter(1231,442,1331,642),counter(1360,203,1600,297),
    counter(1508,297,1600,689),counter(1505,694,1600,801),
    rect('metal',1.10,1257,208,1344,301),rect('fixture',.91,1260,707,1339,788),
    ...stool(1342,451,1416,535),...stool(1342,556,1416,634)
  ]
};
const t06={
  width:2048,height:1024,pixelsPerMeter:143,
  outline:[[80,232],[843,232],[843,168],[1238,168],[1238,232],[1611,232],
    [1611,848],[80,848]],
  solids:[
    wall(80,232,105,847),wall(105,232,359,256),glass(359,234,562,253),
    wall(562,232,647,256),glass(647,234,731,253),wall(731,232,853,256),
    wall(852,265,940,287),glass(940,267,1229,284),
    glass(844,168,1238,175),glass(844,175,851,232),glass(1232,175,1238,232),
    wall(1229,232,1610,256),wall(1588,256,1610,847),
    wall(105,826,1089,847),wall(1209,826,1588,847),
    wall(608,256,624,620),wall(608,722,624,826),
    wall(624,540,641,554),wall(729,540,827,554),
    wall(836,256,852,450),wall(826,450,862,595),wall(836,595,851,692),
    wall(860,586,1131,597),wall(1219,587,1228,596),
    wall(1229,256,1245,410),wall(1245,395,1326,410),wall(1226,410,1230,587),wall(1229,719,1244,826),
    door(609,722,518,682),door(640,542,671,452),door(1218,590,1170,549),
    door(1207,827,1171,723),
    rug(192,330,419,599),...bed(126,350,394,568,true),
    rect('wood',.48,134,560,191,620),oval('table',.48,162,321,31),
    outlinePlant(159,588,14,.64),outlinePlant(563,293,24),
    rect('wood',.70,161,755,541,823),
    rect('tile',.048,625,258,834,375),bar('glass',.78,625,375,834,375,3),
    rect('metal',.98,715,291,744,320),...toilet(733,450,825,503),...basin(768,563,834,639),
    ...bed(864,369,1095,475,false),cabinet(862,495,964,586),
    oval('table',.43,943,332,31),outlinePlant(885,325,24),
    rug(880,692,1077,781),...sofa(870,598,1086,689,true),...tvStand(881,789,1075,822),
    counter(1230,411,1327,604),counter(1495,258,1586,355),
    counter(1495,360,1586,737),counter(1352,738,1586,825),
    rect('metal',1.10,1253,733,1337,823),rect('fixture',.91,1254,266,1333,350),
    ...stool(1341,426,1408,492),...stool(1341,523,1408,591)
  ]
};
export const widePlans={'03':t03,'04':t04,'05':t05,'06':t06};
