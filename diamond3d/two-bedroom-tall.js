// Contours in native PNG pixels. Heights describe the illustrated cutaway.
const rectangle=(left,top,right,bottom)=>[[left,top],[right,top],[right,bottom],[left,bottom]];
function rounded(left,top,right,bottom,radius){
  const r=Math.min(radius,(right-left)/2,(bottom-top)/2);
  const corners=[[right-r,top+r,-90],[right-r,bottom-r,0],[left+r,bottom-r,90],[left+r,top+r,180]];
  return corners.flatMap(([x,y,angle])=>[0,22.5,45,67.5,90].map(step=>{
    const a=(angle+step)*Math.PI/180;
    return [x+r*Math.cos(a),y+r*Math.sin(a)];
  })).filter(([x,y],i,points)=>i===0||Math.hypot(x-points[i-1][0],y-points[i-1][1])>.001);
}
function oval(x,y,rx,ry){
  return Array.from({length:28},(_,i)=>{
    const a=2*Math.PI*i/28;
    return [x+rx*Math.cos(a),y+ry*Math.sin(a)];
  });
}
const shape=(kind,height,polygon)=>({kind,height,polygon});
const box=(kind,height,...bounds)=>shape(kind,height,rectangle(...bounds));
const soft=(kind,height,...bounds)=>shape(kind,height,rounded(...bounds));
const disc=(kind,height,...bounds)=>shape(kind,height,oval(...bounds));
const walls=sections=>sections.map(r=>box('wall',1.09,...r));
const panes=sections=>sections.map(r=>box('glass',.56,...r));
const mirror=polygon=>polygon.map(([x,y])=>[980-x,y]).reverse();
const mirrorItems=items=>items.map(item=>({...item,polygon:mirror(item.polygon)}));

// 01 has the kitchen at the top and a second balcony outside the main bedroom.
const outline01=[
  [116,96],[346,96],[346,92],[495,92],[495,96],[655,96],[655,72],[720,72],[720,70],
  [844,70],[844,72],[885,72],[885,1386],[500,1386],[500,1573],[134,1573],[134,1591],
  [116,1591],[116,913],[51,913],[51,924],[37,924],[37,506],[51,506],[51,519],[116,519]
];
const solids01=[
  ...walls([
    [116,96,134,207],[134,96,346,114],[346,92,495,117],[495,96,674,114],
    [655,72,672,96],[672,72,714,90],[852,72,868,90],[868,72,885,1386],
    [116,421,135,519],[134,508,345,519],[345,494,496,518],[496,508,519,519],
    [161,519,174,559],[505,519,519,854],[161,865,175,913],
    [116,913,135,978],[135,912,494,923],[546,912,655,923],[644,923,655,945],
    [771,912,868,923],[644,1056,655,1368],[655,1094,675,1106],[772,1094,868,1106],
    [116,1193,134,1591],[135,1366,145,1385],[345,1363,495,1390],
    [495,1367,670,1386],[749,1367,868,1386]
  ]),
  ...panes([[116,211,133,420],[162,565,175,859],[116,982,134,1188],[146,1369,342,1387],[676,1369,745,1384]]),
  // Main-entrance threshold, hinged leaves, and balcony rails.
  box('trim',.035,721,71,842,90),box('door',.86,839,91,846,217),
  box('door',.86,530,943,644,950),box('door',.86,672,1106,679,1204),
  box('metal',.52,37,507,50,923),box('metal',.55,475,1391,496,1553),
  box('metal',.55,135,1551,499,1572),disc('plant',.61,408,1476,54,55),
  // Kitchen, utility counter, island and the two seats partly underneath it.
  box('counter',.88,136,117,242,220),box('counter',.88,248,118,551,221),
  box('metal',.98,563,119,668,220),
  shape('counter',.90,[[137,409],[496,408],[498,411],[687,412],[688,502],[682,511],[520,514],
    [520,505],[495,505],[495,492],[345,492],[345,506],[136,506]]),
  box('metal',.921,337,418,442,491),
  shape('chair',.60,[[511,411],[515,397],[524,380],[536,372],[550,367],[559,368],[572,374],[585,395],[591,411]]),
  shape('chair',.60,[[594,410],[601,390],[613,377],[627,368],[640,368],[653,375],[665,389],[674,411]]),
  // Single bedroom and living room.
  box('rug',.016,179,567,432,895),soft('bed',.47,192,575,315,880,9),
  soft('bed',.56,202,591,304,666,8),disc('table',.43,350,619,32,30),
  box('wood',.81,438,567,504,809),box('rug',.016,604,588,851,867),
  soft('sofa',.43,729,582,861,873,21),soft('sofa',.67,825,586,862,868,14),
  soft('sofa',.58,747,582,839,610,12),soft('sofa',.58,748,842,841,872,12),
  box('wood',.51,520,611,557,838),box('metal',.88,537,655,545,798),
  // Main bedroom, wardrobe, dressing table and washbasin/bathroom.
  box('wood',.86,146,925,478,1000),box('wood',.74,136,999,149,1362),
  box('rug',.016,149,1012,479,1345),soft('bed',.49,151,1054,436,1281,10),
  soft('bed',.58,156,1075,200,1168,9),soft('bed',.58,156,1177,200,1263,9),
  box('wood',.45,149,1004,197,1060),box('wood',.45,156,1283,209,1353),
  box('wood',.74,573,1069,641,1365),box('metal',1.00,635,1121,640,1222),
  disc('chair',.46,543,1298,32,37),box('counter',.82,816,927,866,1092),
  box('fixture',.85,793,1009,855,1070),
  soft('fixture',.42,761,1141,865,1208,31),box('fixture',.52,832,1142,865,1207),
  box('glass',.55,656,1240,840,1246),box('trim',.10,840,1241,865,1366)
];

// 07 and 08 share mirrored exterior geometry, bedroom suite and wet areas.
// Beds, sofa, partition and millwork in their second bedrooms are traced separately.
const outline07=[
  [95,5],[358,5],[358,1],[526,1],[526,5],[746,5],[746,1],[837,1],[837,5],
  [980,5],[980,1416],[942,1416],[942,1414],[789,1414],[789,1417],[761,1417],
  [761,1603],[94,1603],[94,1123],[20,1123],[20,1137],[4,1137],[4,666],[20,666],
  [20,680],[94,680],[94,552],[92,552],[92,342],[95,342]
];
const shared07=[
  ...walls([
    [96,6,113,340],[113,6,358,24],[358,1,526,28],[526,6,744,24],[838,6,960,24],
    [960,6,978,1414],[716,24,730,451],[730,420,749,432],[870,420,960,433],
    [95,553,113,677],[113,669,729,681],[716,585,729,669],[862,668,960,680],
    [149,679,159,724],[149,1080,159,1127],[95,1127,113,1254],
    [95,1465,113,1603],[113,1585,750,1603],[747,1406,760,1585],[760,1403,788,1414],
    [942,1404,960,1414]
  ]),
  ...panes([[93,345,113,547],[750,4,832,22],[148,731,159,1077],[94,1258,113,1458]]),
  box('trim',.04,790,1404,928,1413),box('door',.86,926,1254,932,1403),
  box('door',.86,752,311,759,421),box('door',.86,585,582,714,588),
  box('metal',.53,4,667,19,1135),
  // Main bedroom and bathroom.
  box('rug',.016,135,89,510,472),box('wood',.64,116,69,133,486),
  soft('bed',.50,134,164,459,411,12),soft('bed',.60,137,175,193,280,11),
  soft('bed',.60,137,287,194,397,10),box('wood',.46,140,76,204,159),
  box('wood',.46,134,418,184,480),box('wood',.76,634,28,715,370),
  box('metal',1.05,705,195,710,309),disc('chair',.46,599,107,34,40),
  box('wood',.86,118,580,510,664),box('wood',.74,511,604,675,663),
  box('counter',.82,895,439,955,665),box('fixture',.86,871,461,944,534),
  soft('fixture',.42,833,236,954,314,37),box('fixture',.52,924,236,953,313),
  box('glass',.55,731,177,955,182),
  // Fixed cabinetry at the bottom and the cooking counter opposite it.
  box('counter',.88,119,1469,238,1581),box('counter',.88,245,1468,613,1581),
  box('metal',.99,618,1461,738,1580),box('counter',.90,118,1139,239,1252)
];
const leftKitchen07=[
  shape('counter',.90,[[247,1138],[355,1138],[355,1154],[529,1154],[529,1140],[723,1140],[723,1251],[247,1251]]),
  box('metal',.925,320,1158,439,1247),
  shape('chair',.60,[[546,1253],[625,1253],[621,1273],[611,1290],[594,1301],[579,1303],[564,1298],[552,1281]]),
  shape('chair',.60,[[636,1253],[716,1253],[712,1274],[701,1292],[685,1302],[670,1301],[655,1291],[644,1277]])
];
const middle07=[
  ...walls([[159,1125,529,1137],[517,769,529,1125],[509,682,527,697],[355,1138,529,1151]]),
  box('rug',.016,179,710,436,1113),soft('bed',.47,174,706,304,1073,11),
  soft('bed',.56,180,738,298,819,13),soft('table',.45,305,706,369,775,8),
  box('wood',.83,441,779,514,1122),box('wood',.51,532,805,575,1098),
  box('metal',.90,543,869,552,1044),box('rug',.016,577,730,940,1103),
  soft('sofa',.44,826,732,952,1037,20),soft('sofa',.68,926,741,951,1024,11),
  soft('sofa',.59,847,731,929,756,10),soft('sofa',.59,844,1007,933,1036,10),
  disc('table',.42,893,1075,53,34),disc('plant',.53,912,1064,17,19)
];
const middle08=[
  ...walls([[422,776,437,1137],[437,1138,868,1151],[420,682,427,704]]),
  box('rug',.016,565,756,806,1105),soft('bed',.47,681,724,808,1100,13),
  soft('bed',.56,695,747,801,816,11),disc('table',.44,656,744,27,32),
  box('wood',.83,441,798,511,1132),box('wood',.51,385,816,420,1089),
  box('metal',.90,403,863,409,1046),box('rug',.016,35,731,385,1118),
  soft('sofa',.44,26,727,149,1118,15),soft('sofa',.68,27,743,57,1101,10),
  soft('sofa',.59,31,728,125,756,10),soft('sofa',.59,31,1090,129,1118,10),
  // The island and seats extend farther to the left in this photograph.
  shape('counter',.90,[[201,1137],[419,1137],[419,1153],[735,1153],[735,1252],[201,1252]]),
  box('metal',.925,541,1159,660,1247),
  shape('chair',.60,[[215,1253],[305,1253],[297,1278],[278,1297],[258,1300],[238,1296],[222,1280]]),
  shape('chair',.60,[[316,1253],[406,1253],[399,1277],[387,1293],[365,1301],[346,1297],[329,1282]]),
  disc('plant',1.02,248,1176,31,33)
];
export const tallPlans={
  '01':{width:946,height:1663,pixelsPerMeter:156,outline:outline01,solids:solids01},
  '07':{width:981,height:1604,pixelsPerMeter:175,outline:outline07,solids:[...shared07,...leftKitchen07,...middle07]},
  '08':{width:981,height:1604,pixelsPerMeter:175,outline:mirror(outline07),solids:[...mirrorItems(shared07),...middle08]}
};
