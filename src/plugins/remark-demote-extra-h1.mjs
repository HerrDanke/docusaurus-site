// remark-demote-extra-h1 —— 修复「一个文档里有多个 h1」导致的标题层级混乱
//
// 背景（2026-12-12）：
//   vault 的许多文档是「多个独立块拼接」而成（如 Tech/Tools/CLAUDE.md 由
//   superpowers-zh / openspec-workflow / ego-browser / scope-limits 四块组成），
//   每块原本是独立文件、自带 `#` 一级标题。合并后一个文档里出现多个 h1。
//
//   语义上，这些 h1 是**并列的多个主题**，它们下面的 `##` 才是各自的子节：
//
//       # Superpowers-ZH 中文增强版      ┐
//       ## 核心规则                       │ 主题 A
//       # OpenSpec 工作流                │
//       # 浏览器操作                     ├ 主题 B/C/D，与 A 同级
//       ## 第 0 步                        │
//       # 范围约束                       │
//       ## 先分清两件事                   ┘
//
//   但一个文档只能有一个主标题。Docusaurus 把**第一个** h1 当文档标题消费掉，
//   其余 h1 则被 remark/toc 当作「另一个文档标题」直接跳过（`node.depth < 2 → continue`），
//   于是那些主题**从右侧目录里整个消失**。
//
// 正确做法 —— **整体下移一级**，让结构变成：
//
//       ## Superpowers-ZH 中文增强版      ┐
//       ### 核心规则                      │
//       ## OpenSpec 工作流               ├ 四个主题仍**彼此同级**
//       ## 浏览器操作                     │
//       ### 第 0 步                       │
//       ## 范围约束                       │
//       ### 先分清两件事                   ┘
//
//   这样：四个主题同级、各自的子节在下一级、全部进入 TOC。
//
// 触发条件（重要）：
//   仅当文档含 **≥2 个 h1** 时才整体下移。
//   只有一个 h1 的普通文档**完全不动**（它的 h1 就是文档标题，行为正确）。
//
// 为什么必须是 remark 插件而不是 rehype：
//   TOC 在 **remark 阶段**由 remark/toc 生成，等到 rehype 阶段再改标题已太晚。
//   同理必须挂 beforeDefaultRemarkPlugins，排在 remark/toc 之前。
//
// 为什么不直接改 vault 原文：
//   这些块带 `<!-- xxx:begin (do not edit between these markers) -->` 标记，
//   由外部工具（superpowers-zh / BitFun / Proma）维护，改原文可能被下次同步覆盖。

const HEADING_DEPTH_MAX = 6;

/**
 * @returns {(tree: import('mdast').Root) => void}
 */
export default function remarkDemoteExtraH1() {
  return (tree) => {
    /** @type {{node: any, depth: number}[]} 文档顺序的标题列表 */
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

    // 只处理「多个 h1」的文档；单 h1 文档保持原样
    const h1Count = headings.filter((h) => h.depth === 1).length;
    if (h1Count < 2) return;

    // 整体下移一级：h1->h2, h2->h3, ... 钳制到 h6
    for (const h of headings) {
      h.node.depth = Math.min(h.depth + 1, HEADING_DEPTH_MAX);
    }
  };
}
