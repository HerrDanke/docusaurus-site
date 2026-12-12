// remark-demote-extra-h1 —— 修复「一个文档里有多个 h1」导致的标题层级混乱
//
// 背景（2026-12-12）：
//   vault 的许多文档是「多个独立块拼接」而成（如 Tech/Tools/CLAUDE.md 由
//   superpowers-zh / openspec-workflow / ego-browser / scope-limits 四块组成），
//   每块原本是独立文件、自带 `#` 一级标题。合并后一个文档里出现多个 h1。
//
//   后果不只是「视觉上市一排等大的大标题」，更实际的是**右侧目录（TOC）丢小节**：
//   Docusaurus 的 remark/toc 插件有这行判断——
//       if (!value || node.depth < 2) continue;   // depth:1 视为「文档标题」，不进 TOC
//   于是后续那些 h1 所在小节**从目录里整个消失**，读者点不到。
//
// 为什么必须是 remark 插件而不是 rehype：
//   TOC 在 **remark 阶段**就生成好了（remark/toc 在 getDefaultRemarkPlugins 里），
//   等到 rehype 阶段再改 h1→h2，TOC 早已按原始层级算完，改了也不生效。
//   同理，本文档修正必须挂在 beforeDefaultRemarkPlugins，排在 remark/toc 之前。
//
// 算法（按「小节」重映射，保证相对层级不变）：
//   每个 h1 开启一个新节：
//     - 第 1 个 h1 所在节：偏移 0（完全不动，它是真正的文档标题）
//     - 之后每个 h1 所在节：偏移 +1（该节内所有标题整体下移一级）
//   偏移后层级钳制到 6，避免出现不存在的 h7。
//
//   例（Tech/Tools/CLAUDE.md）：
//     # A            -> # A       （首个，保留）
//       ## a1        -> ## a1
//     # B            -> ## B      （下移 1 级）
//     # C            -> ## C
//       ## c1        -> ### c1
//       ### c1a      -> #### c1a
//
// 为什么不直接改 vault 原文：
//   这些块带 `<!-- xxx:begin (do not edit between these markers) -->` 标记，
//   由外部工具（superpowers-zh / BitFun / Proma）维护，改原文可能被下次同步覆盖。
//   在渲染层修正更稳妥，且一次覆盖全站（458 篇里 60 篇有多个 h1）。

/**
 * @returns {(tree: import('mdast').Root) => void}
 */
export default function remarkDemoteExtraH1() {
  return (tree) => {
    /** @type {{node: any, depth: number}[]} */
    const headings = [];

    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'heading') {
        headings.push({ node, depth: node.depth });
        return; // heading 内部不再遍历（里面不会有标题）
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);

    if (headings.length < 2) return;

    const firstH1 = headings.findIndex((h) => h.depth === 1);
    if (firstH1 === -1) return; // 没有 h1，交给默认行为

    // sectionIdx：从第一个 h1 起，每遇到一个 h1 递增。
    // 第 0 节 = 首个 h1 及其子标题（不动）；第 1 节起 = 后续每个 h1 引领的节，整体 +1。
    let sectionIdx = -1;

    for (let i = firstH1; i < headings.length; i++) {
      const h = headings[i];
      if (h.depth === 1) sectionIdx += 1;
      if (sectionIdx <= 0) continue;

      h.node.depth = Math.min(h.depth + 1, 6);
    }
  };
}
