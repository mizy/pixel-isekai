import { freezeData } from '../schemas/catalog';

export const templateSkills = freezeData([
  {"id": "frost", "teacher": "luna", "level": 3, "action": {"kind": "pulse", "radius": 48}, "presentation": "ice", "name": "冰环", "short": "冰环", "icon": 2, "mp": 7, "cooldown": 7, "windup": 0.12, "recover": 0.16, "color": "#93eaff", "desc": "冻住近身小怪，首领只受伤害。无需武器，可接闪避脱离。"},
  {"id": "stone", "teacher": "luna", "level": 1, "action": {"kind": "launch", "body": "stone"}, "name": "飞石术", "short": "飞石", "icon": 24, "mp": 3, "cooldown": 2, "windup": 0.15, "recover": 0.18, "color": "#e7c48b", "desc": "抛出石头，中距离能击中头部。走近落石，点按踢、长按投。升级缩短冷却。"},
] as const);
