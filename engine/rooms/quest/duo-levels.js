import { countCmds } from './code-logic.js';

const robot = (x,z,dir) => ({x,z,dir});
const starts = (rabbit,turtle) => ({rabbit,turtle});
const program = text => text ? text.split(' ') : [];
const words = (th,en) => ({th,en});
const lockT = text => ({lockedRails:{turtle:program(text)}});
const level = (id, grid, positions, offers, rabbit, turtle, teaches, goalText, hint, extra = {}) => {
  const solution = {rabbit:typeof rabbit === 'string' ? program(rabbit) : rabbit, turtle:program(turtle)};
  const tiles = {rabbit:program(offers[0]),turtle:program(offers[1])};
  const headroom = {a:1,b:2,c:3}[id[0]];
  const slots = {};
  for (const owner of Object.keys(solution)){
    slots[owner] = countCmds(solution[owner]) + (extra.lockedRails?.[owner] ? 0 : headroom);
  }
  return {id,grid,starts:positions,tiles,solution,teaches,goalText,hint,
    par:countCmds(solution.rabbit)+countCmds(solution.turtle),slots,starter:{},...extra};
};

const bridge = ['..R..','~~~~~','~~~~~','..S..','....T'];
const bridgeStarts = starts(robot(0,4,1),robot(2,4,0));
const bridgeRabbit = 'F F L F F HOP', bridgeTurtle = 'PUSH R F F R F';
const bridgeGoal = words('ดันหินลงน้ำ แล้วกระโดดข้ามน้ำ','Push the stone into the water, then hop across');
const bridgeHint = words('เทอร์บอทดันหินก่อน โรโบบิทค่อยข้าม','TurBot pushes first. Then Robobit can cross');
const carrot = words('ไปหาแครอท','Reach the carrot');

export const DUO_LEVELS = {
  a:[
    level('a1',['...','.R.','...'], starts(robot(0,1,1),robot(2,2,0)),
      ['F',''],'F','','forward',carrot,words('เพิ่มลูกศรเดินหน้า','Add one forward arrow'),lockT('')),
    level('a2',['....','..R#','....'], starts(robot(0,1,1),robot(3,2,0)),
      ['F',''],'F F','','queue',carrot,words('วางลูกศรสองอัน แล้วกดเริ่ม','Queue two arrows, then press Run'),lockT('')),
    level('a3',['#..','.R.','...'], starts(robot(0,2,0),robot(2,2,0)),
      ['F R',''],'F R F','','turn right',carrot,words('เดิน หันขวา แล้วเดิน','Walk, turn right, walk'),
      {...lockT(''),starter:{rabbit:['F','F']},starterInsert:{rabbit:1}}),
    level('a4',['.R.','...','.#.'], starts(robot(0,1,1),robot(2,2,0)),
      ['F L R',''],'F L F','','turn left',carrot,words('หันซ้ายจากทางที่มองอยู่','Turn left from the direction you face'),lockT('')),
    level('a5',['#R#.','#.##','..##'], starts(robot(0,2,1),robot(3,0,0)),
      ['F L R',''],'F L F F','','repair',carrot,words('เปลี่ยนลูกศรเลี้ยว','Change the turn arrow'),
      {...lockT(''),starter:{rabbit:['F','R','F','F']}})
  ],
  b:[
    level('b1',['####','###T','..R.','.##.'], starts(robot(0,3,0),robot(3,3,0)),
      ['F L R',''],'F R F F','F F','corner',words('วางแผนเลี้ยวไปหาแครอท','Plan a turn to reach the carrot'),
      words('เดินถึงมุมก่อนหันขวา','Walk to the corner before turning right'),lockT('F F')),
    level('b2',['#####','...##','...##','.#RT.','####.'], starts(robot(0,1,1),robot(4,4,0)),
      ['F L R',''],'F F R F F','F L F','compare routes',words('ลองหาเส้นทางที่ใช้ไทล์น้อยที่สุด','Find the route that uses the fewest tiles'),
      words('ไปทางขวาก่อน แล้วค่อยลง','Head right first, then down'),lockT('F L F')),
    level('b3',bridge,bridgeStarts,['','PUSH F R'],bridgeRabbit,bridgeTurtle,'bridge push',bridgeGoal,bridgeHint,
      {lockedRails:{rabbit:program(bridgeRabbit)}}),
    level('b4',['#####','#####','#####','X.RT.','...#.'],starts(robot(0,4,0),robot(4,4,0)),
      ['F L R',''],'R F F L F','F L F','closed route',words('ซ่อมเส้นทางที่ติดป้ายปิด','Repair the route blocked by the closed sign'),
      words('เลี้ยวขวาก่อนเดิน','Turn right before moving'),{...lockT('F L F'),starter:{rabbit:program('F R F F'),turtle:program('F L F')}}),
    level('b5',['..T##','#####','#####','....R'],starts(robot(0,3,1),robot(0,0,1)),
      ['F loop',''],[{loop:4,body:['F']}],'F F','repeat',carrot,words('ใส่เดินหน้าในกล่องทำซ้ำสี่รอบ','Put Forward inside Repeat and set it to four'),
      {...lockT('F F'),slots:{rabbit:2,turtle:2},starter:{rabbit:[{loop:4,body:[]}]}})
  ],
  c:[
    level('c1',bridge,bridgeStarts,['F L WAIT HOP','PUSH R F'],'WAIT '+bridgeRabbit,bridgeTurtle,'reset and predict',
      bridgeGoal,bridgeHint,{lockedTiles:{rabbit:[{at:[0],cmd:'WAIT'}]},starter:{rabbit:program('WAIT F F L F F HOP'),turtle:program('F R F F R F')}}),
    level('c2',['##R##','##D##','#..##','#P###','..###'],starts(robot(2,2,0),robot(0,4,1)),
      ['F WAIT loop','F L R WAIT'],'WAIT WAIT F F','F L F','plate and gate',words('เปิดประตูและยืนบนแผ่นกด','Open the gate and stay on the plate'),
      words('ประตูเปิดในจังหวะที่เทอร์บอทเหยียบแผ่นกด','The gate opens on the beat TurBot steps on the plate'),
      {requirePlateHeld:true,starter:{rabbit:program('F F'),turtle:program('F L F F')}}),
    level('c3',['#####','#####','..R##','#####','..T##'],starts(robot(0,2,1),robot(0,4,1)),
      ['if F HOP',''],[{if:'block',body:['HOP']},'F','F'],'F F','if blocked',
      words('ใช้คิวเดียวให้ผ่านทั้งสองกระดาน','Use one queue to solve both boards'),
      words('ถ้ามีบล็อกให้กระโดด แล้วเดินหน้าสองครั้ง','If blocked, hop. Then walk twice'),
      {...lockT('F F'),starter:{rabbit:[{if:'block',body:[]},'F','F']},variants:[{grid:['#####','#####','.b..R','#####','..T##']}]}),
    level('c4',['######','######','.b..R#','######','...T##'],starts(robot(0,2,1),robot(0,4,1)),
      ['F HOP ifElse loop',''],[{loop:2,body:[{ifElse:'block',then:['HOP'],else:['F']}]},'F'],'F F F','if or else',
      words('ตรวจทางทุกครั้งที่ทำซ้ำ','Check the path on each repeat'),
      words('มีบล็อกให้กระโดด ทางโล่งให้เดิน','Hop over a block. Walk on a clear path'),
      {...lockT('F F F'),repeatMax:2,variants:[{grid:['######','######','..b.R#','######','...T##']}]}),
    level('c5',['#####','#####','.B.R#','#####','..T##'],starts(robot(0,2,1),robot(0,4,1)),
      ['F S WAIT',''],'F S F F','E F F','bell signal',words('กดกระดิ่งให้เทอร์บอทเริ่มเดิน','Ring the bell to get TurBot moving'),
      words('ไปที่กระดิ่งแล้วส่งสัญญาณ เทอร์บอทเริ่มจังหวะถัดไป','Send from the bell. TurBot starts on the next beat'),lockT('E F F'))
  ]
};

// Keep the numbered level and any alternate boards isolated from editing and playback.
export function makeDuoLevel(band,index){
  const list = DUO_LEVELS[band] ?? DUO_LEVELS.b;
  return structuredClone(list[Math.max(0,Math.min(list.length-1,index|0))]);
}
