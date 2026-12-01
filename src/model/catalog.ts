// L1 视图模型入口：分组、搜索、空状态。
// 搜索算法的实现位于 search.ts（见规格 5.3）；这里只对外暴露纯函数入口。
export { normalize, searchCatalog } from "./search";
export type { SearchGroup, ScoredItem } from "./types";
