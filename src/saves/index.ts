// 存档公开入口：数据契约/规范化/摘要 + 注入式槽位持久化
export * from './slots/storage';
export * from './snapshots/slots';
export { normalizeSave } from './migrations/normalize';
export { parseSaveJson } from './validation/parse';
export { createMemorySlots } from './slots/memory';
export {streetFacts,type StreetFact,type StreetEntry,type StreetSave} from './snapshots/street';
