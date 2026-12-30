import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const { inventoryIntents, INV_UI, createMenuFocus } = await load('ui');
const tap = (panel, x, y, tab = 0, index = 0) => inventoryIntents(
  { panel, tab, index, skills: 9, hasScroll: false },
  { click: { x, y }, pressed: () => true },
);

test('分页、空格和分类切换不会执行消费，跨菜单实例互不影响', () => {
  const grid = Array.from({length:17}, () => ({action:'potion'}));
  assert.deepEqual(tap({grid}, 215, 242), [{kind:'bag',index:15}]);
  assert.deepEqual(tap({grid,cursor:15}, 80, 110), [{kind:'bag',index:16}]);
  assert.deepEqual(tap({grid,cursor:15}, 126, 110), []);
  assert.deepEqual(tap({grid,cursor:15}, 170, 242), [{kind:'bag',index:0}]);
  assert.deepEqual(tap({grid:[]}, 355, 235), []);
  assert.deepEqual(tap({grid,hero:{hp:60,maxHp:60}},355,235), []);
  assert.deepEqual(tap({grid,hero:{hp:59,maxHp:60}},355,235), [{kind:'potion'}]);
  const a = createMenuFocus(), b = createMenuFocus();
  a.select('bag',16);
  assert.equal(b.read('bag'),0);
  a.select('filter',2);
  assert.equal(a.read('bag'),0);
  assert.equal(a.select('filter',5),false);
});

test('购买需要可用报价，重复确认不会卸下，已持有时不依赖报价', () => {
  const panel = {choices:[{owned:false}]};
  const confirm = purchase => tap({...panel,weaponBudget:{purchase}},355,235,2);
  assert.deepEqual(confirm(null),[]);
  assert.deepEqual(confirm({error:'余额不足',remainingCoins:null}),[]);
  assert.deepEqual(confirm({error:'',remainingCoins:0}),[{kind:'weapon'}]);
  assert.deepEqual(tap({choices:[{owned:true}]},355,235,2),[{kind:'weapon'}]);
  assert.deepEqual(tap({current:{}},355,235,2,5),[]);
  assert.deepEqual(tap({current:{}},288,235,2,5),[{kind:'toggleWeapon'}]);
});

test('横屏最小布局下的触控尺寸与热区间距', () => {
  const a=INV_UI;
  const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  const header=[...list(a.tabCount,a.tab),a.close];
  for(const body of [
    [...list(5,a.filter),...list(15,a.cell),a.page(0),a.page(1),a.action],
    [...list(11,a.skill),...list(3,a.slot),a.cancel,a.confirm],
    [...list(5,a.gear),...list(10,a.option),a.action],
    list(3,a.brush),
    [], // role is read-only, only header controls remain active
  ]){
    const boxes=[...header,...body];
    for(const [i,[x,y,w,h]] of boxes.entries()){
      assert.ok(Math.min(w,h)*568/480>=44);
      assert.ok(x>=0 && y>=0 && x+w<=480 && y+h<=270);
      for(const [u,v,s,t] of boxes.slice(i+1))
        assert.ok(x+w<=u || y+h<=v || u+s<=x || v+t<=y);
    }
  }
});

test('角色成长只读，点击旧加点区与按旧快捷键不消耗技能点',()=>{
  for(const x of [275,398])assert.deepEqual(tap({skillPoints:3},x,182,3),[]);
  for(const key of ['a','d'])assert.deepEqual(inventoryIntents(
    {tab:3,index:0,skills:9,hasScroll:false},{pressed:k=>k===key}),[]);
});

test('独立画笔页触摸或按数字只切换画法，普通技能页只动三槽',()=>{
  assert.deepEqual(tap({},300,25,1),[{kind:'tab',tab:4,index:0}]);
  const key=(tab,k)=>inventoryIntents({tab,index:0,skills:10,hasScroll:false},{pressed:id=>id===k});
  for(const [i,tone] of ['neutral','shelter','bind'].entries()){
    const [x,y]=INV_UI.brush(i);
    const want=[{kind:'brushTone',tone}];
    assert.deepEqual(tap({},x+10,y+10,4),want);
    assert.deepEqual(key(4,String(i+1)),want);
    assert.deepEqual(key(1,String(i+1)),[{kind:'slot',slot:i}]);
  }
  assert.deepEqual(key(4,'enter'),[]);
  assert.deepEqual(key(4,'e'),[{kind:'tab',tab:0,index:0}]);
  assert.deepEqual(key(0,'q'),[{kind:'tab',tab:4,index:0}]);
});
