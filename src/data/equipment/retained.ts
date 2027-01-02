import { freezeData } from '../schemas/catalog';
// Stable wardrobe keys for previously crafted garments. No recipes or skill modifiers.
export const retained = freezeData({
  'relay-coat': {id:'relay-coat',slot:'coat',tone:'ember',name:'引针衣'},
  'relay-trousers': {id:'relay-trousers',slot:'trousers',tone:'ember',name:'越隙裤'},
  'rime-coat': {id:'rime-coat',slot:'coat',tone:'silver',name:'凝露衣'},
  'rime-trousers': {id:'rime-trousers',slot:'trousers',tone:'silver',name:'霰雨裤'},
  'spindle-coat': {id:'spindle-coat',slot:'coat',tone:'ember',name:'棱镜衣'},
  'spindle-trousers': {id:'spindle-trousers',slot:'trousers',tone:'ember',name:'踏风裤'},
  'well-coat': {id:'well-coat',slot:'coat',tone:'silver',name:'陨铁衣'},
  'well-trousers': {id:'well-trousers',slot:'trousers',tone:'silver',name:'沉砂裤'},
  'halo-coat': {id:'halo-coat',slot:'coat',tone:'ember',name:'烛芯衣'},
  'halo-trousers': {id:'halo-trousers',slot:'trousers',tone:'ember',name:'逐日裤'},
  'compass-coat': {id:'compass-coat',slot:'coat',tone:'silver',name:'横纹衣'},
  'compass-trousers': {id:'compass-trousers',slot:'trousers',tone:'silver',name:'纵纹裤'},
  'huntstar-coat': {id:'huntstar-coat',slot:'coat',tone:'ember',name:'赤契衣'},
  'huntstar-trousers': {id:'huntstar-trousers',slot:'trousers',tone:'ember',name:'寻踪裤'},
  'mirror-coat': {id:'mirror-coat',slot:'coat',tone:'silver',name:'映火衣'},
  'mirror-trousers': {id:'mirror-trousers',slot:'trousers',tone:'silver',name:'对影裤'},
  'swarm-coat': {id:'swarm-coat',slot:'coat',tone:'ember',name:'群蜂衣'},
  'swarm-trousers': {id:'swarm-trousers',slot:'trousers',tone:'ember',name:'蜜蜡裤'},
  'sundial-coat': {id:'sundial-coat',slot:'coat',tone:'silver',name:'定摆衣'},
  'sundial-trousers': {id:'sundial-trousers',slot:'trousers',tone:'silver',name:'拨针裤'},
} as const);
