// rehype-demote-extra-h1 —— 修复「一个文档里有多个 h1」导致的标题层级混乱
//
// 背景（2026-12-12）：
//   vault 的许多文档是「多个独立块拼接」而成（如 Tech/Tools/CLAUDE.md 由
//   superpowers-zh / openspec-workflow / ego-browser / scope-limits 四块组成），
//   每块原本是独立文件、自带 `#` 一级标题。合并后一个文档里出现多个 h1。
//
//   Docusaurus 把**第一个** h1 当文档主标题，右侧 TOC 只收录 h2/h3，
//   于是后续那些 h1 的小节**从目录里整个消失**，页面上也出现一堆等大的大标题。
//
// 算法（按「小节」重映射，保证相对层级不变）：
//   把文档切成若干个「小节」，每个 h1 开启一个新节：
//     - 第 1 个 h1 所在节：偏移 0（完全不动）
//     - 之后每个 h1 所在节：偏移 +1（该节内所有标题整体下移一级）
//   偏移后层级钳制到 h6，避免出现不存在的 h7。
//
//   例（Tech/Tools/CLAUDE.md）：
//     h1 A          -> h1 A      （首个，保留）
//       h2 a1       -> h2 a1
//     h1 B          -> h2 B      （下移 1 级）
//     h1 C          -> h2 C
//       h2 c1       -> h3 c1
//       h3 c1a      -> h4 c1a
//     h1 D          -> h2 D
//       h2 d1       -> h3 d1
//
// 为什么放站点侧而不改 vault：
//   这些块带 `<!-- xxx:begin (do not edit between these markers) -->` 标记，
//   由外部工具（superpowers-zh / BitFun / Proma）维护，改原文可能被下次同步覆盖。
//   在渲染层修正更稳妥，且一次覆盖全部文档（全站 60 篇有多个 h1）。

const HEADING = /^h([1-6])$/;

/**
 * @returns {(tree: import('hast').Root) => void}
 */
export default function rehypeDemoteExtraH1() {
  return (tree) => {
    /** @type {{node: any, level: number}[]} 文档顺序的标题列表 */
    const headings = [];

    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'element' && HEADING.test(node.tagName)) {
        headings.push({ node, level: Number(node.tagName[1]) });
        return; // heading 内部不再遍历
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);

    if (headings.length < 2) return;

    const firstH1 = headings.findIndex((h) => h.level === 1);
    if (firstH1 === -1) return; // 没有 h1，交给默认行为

    // 从第一个 h1 起遍历；每个 h1 开启一个新节，节序号从 0 开始
    // offset = 节序号（第 0 节不动，第 1 节 +1，第 2 节 +1 ……）
    // 注意：所有后续节都是 +1，不是递增累计——
    // 因为它们的原始层级已自洽，只需整体下移一级以让出「文档标题」那一级。
    let sectionIdx = -1;

    for (let i = firstH1; i < headings.length; i++) {
      const h = headings[i];
      if (h.level === 1) sectionIdx += 1;
      if (sectionIdx <= 0) continue; // 第 0 节（首个 h1 及其子标题）不动

      const newLevel = Math.min(h.level + 1, 6);
      if (newLevel !== h.level) h.node.tagName = `h${newLevel}`;
    }
  };
}
