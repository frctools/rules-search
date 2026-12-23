<script lang="ts">
import { parseHtmlFragmentBrowser } from "~/utils/parseHtmlFragmentBrowser";
import { fixCp1252, ruleHeading } from "~/utils/rule";

export default {
  props: {
    html: String,
    highlights: Array,
    headless: Boolean,
    size: { type: String, default: "base" },
  },
  setup(opts) {
    const parse = parseHtmlFragmentBrowser;

    const Skeleton = resolveComponent("USkeleton");
    const ClientOnly = resolveComponent("ClientOnly");
    const Tooltip = resolveComponent("Tooltip");

    const isElement = (node: ChildNode): node is Element => node.nodeType === 1;
    const classOf = (el: Element) => el.getAttribute("class") || "";

    function textNodes(node: Node, out: Text[] = []): Text[] {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === 3) out.push(child as Text);
        else if (child.nodeType === 1) textNodes(child, out);
      }
      return out;
    }

    function deleteLeadingText(el: Element, length: number) {
      let remaining = length;
      for (const t of textNodes(el)) {
        if (remaining <= 0) break;
        const len = t.nodeValue?.length ?? 0;
        t.nodeValue = (t.nodeValue ?? "").slice(Math.min(remaining, len));
        remaining -= len;
      }
    }

    function trimLeading(el: Element) {
      for (const t of textNodes(el)) {
        t.nodeValue = (t.nodeValue ?? "").replace(/^\s+/, "");
        if (t.nodeValue) break;
      }
    }

    function takeLeading(el: Element, re: RegExp): string | null {
      const text = textNodes(el)
        .map((t) => t.nodeValue)
        .join("");
      const match = text.match(re);
      if (!match) return null;
      deleteLeadingText(el, match[0].length);
      return match[1];
    }

    function stripLead(el: Element): boolean {
      const lead = ruleHeading(opts.html)?.lead;
      if (!lead) return false;
      const pattern = lead
        .split(/\s+/)
        .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("\\s+");
      const text = fixCp1252(
        textNodes(el)
          .map((t) => t.nodeValue)
          .join(""),
      );
      const match = text.match(
        new RegExp(`^\\s*[A-Z]{1,3}\\d{2,4}[a-z]?\\s*${pattern}\\s*`),
      );
      if (!match) return false;
      deleteLeadingText(el, match[0].length);
      return true;
    }

    let marks = new WeakMap<Text, [number, number][]>();

    const fold = (c: string) =>
      c == "\u2018" || c == "\u2019"
        ? "'"
        : c == "\u201C" || c == "\u201D"
          ? '"'
          : c == "\u2013" || c == "\u2014"
            ? "-"
            : c.toLowerCase();

    function phraseRegex(phrase: string) {
      const words = Array.from(phrase.trim())
        .map(fold)
        .join("")
        .split(/\s+/)
        .filter(Boolean);
      return words.length
        ? new RegExp(
            words
              .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
              .join(" ?"),
            "g",
          )
        : null;
    }

    function computeMarks(root: Element) {
      marks = new WeakMap();
      const highlights =
        (opts.highlights as string[] | undefined)?.filter(Boolean) ?? [];
      if (!highlights.length) return;

      const nodes = textNodes(root);
      let folded = "";
      const owner: number[] = [];
      const offset: number[] = [];
      let lastSpace = true;
      nodes.forEach((t, i) => {
        const text = fixCp1252(t.nodeValue ?? "");
        for (let j = 0; j < text.length; j++) {
          const space = /\s/.test(text[j]!);
          if (space && lastSpace) continue;
          lastSpace = space;
          folded += space ? " " : fold(text[j]!);
          owner.push(i);
          offset.push(j);
        }
      });

      const spans: [number, number][] = [];
      const find = (phrase: string) => {
        const re = phraseRegex(phrase);
        if (!re) return false;
        let found = false;
        for (const m of folded.matchAll(re)) {
          spans.push([m.index!, m.index! + m[0].length]);
          found = true;
        }
        return found;
      };
      for (const phrase of highlights) {
        if (find(phrase)) continue;
        for (const piece of phrase.split(
          /[.:;]\s+(?:[A-Za-z0-9]{1,3}[.)]\s+)?/,
        )) {
          if (piece.trim().length >= 10) find(piece);
        }
      }

      for (const [start, end] of spans) {
        for (let k = start; k < end;) {
          const node = owner[k]!;
          let last = k;
          while (last + 1 < end && owner[last + 1] == node) last++;
          const t = nodes[node]!;
          const ranges = marks.get(t) ?? [];
          ranges.push([offset[k]!, offset[last]! + 1]);
          marks.set(t, ranges);
          k = last + 1;
        }
      }
    }

    function renderText(node: Text) {
      return () => {
        const text = fixCp1252(node.nodeValue ?? "");
        const ranges = marks.get(node)?.sort((a, b) => a[0] - b[0]);
        if (!ranges) return text;
        const out: any[] = [];
        let pos = 0;
        for (const [a, b] of ranges) {
          const from = Math.max(a, pos);
          if (b <= from) continue;
          if (from > pos) out.push(text.slice(pos, from));
          out.push(h("mark", { class: "rule-highlight" }, text.slice(from, b)));
          pos = b;
        }
        out.push(text.slice(pos));
        return out;
      };
    }

    function processNode(
      node?: Element | ChildNode | null,
    ): (() => any) | null {
      if (!node) return null;
      if (node.nodeType === 3) {
        return node.textContent ? renderText(node as Text) : null;
      }
      if (!isElement(node)) return null;

      const tag = node.tagName.toLowerCase();
      const cls = classOf(node);
      const style = node.getAttribute("style") || "";

      if (
        tag == "span" &&
        /Times New Roman/.test(style) &&
        !node.textContent?.trim()
      ) {
        return node.textContent ? () => " " : null;
      }
      if (tag == "tooltip") {
        if (!node.textContent?.trim()) return null;
        const label = node.getAttribute("label") || "";
        const content = Array.from(node.childNodes)
          .map(processNode)
          .filter(Boolean) as (() => any)[];
        return () =>
          h(
            Tooltip,
            { label },
            { default: () => content.map((child) => child()) },
          );
      }

      if (
        /^(b|strong|i|em|span|u)$/.test(tag) &&
        !node.textContent &&
        !node.querySelector("img")
      ) {
        return null;
      }

      const props: Record<string, string> = {};
      for (const attr of Array.from(node.attributes)) {
        if (attr.name != "style") props[attr.name] = attr.value;
      }

      const prefix: (() => any)[] = [];
      const childNodes = Array.from(node.childNodes);

      if (tag == "p" && cls.startsWith("RuleNumber")) {
        props.class = `${cls} rule-lead`;
        if (opts.headless && stripLead(node)) {
          props.class += " rule-lead-stripped";
        }
      } else if (tag == "p" && cls == "Violation") {
        const label = takeLeading(node, /^\s*(Violation):?\s*/i);
        if (label)
          prefix.push(() =>
            h("span", { class: "rule-violation-label" }, label),
          );
      } else if (tag == "p" && /List/i.test(cls)) {
        const marker = takeLeading(node, /^\s*([A-Za-z0-9]{1,3}[.)])\s*/);
        if (marker) {
          props.class = `${cls} rule-list-item`;
          prefix.push(() => h("span", { class: "rule-list-marker" }, marker));
        }
      } else if (tag == "div" && /ABD8E7|#0083AE/i.test(style)) {
        props.class = `${cls} rule-callout`.trim();
      } else if (tag == "a" && !props.href) {
        props.class = "rule-anchor";
      }

      if (tag == "p") {
        trimLeading(node);
        if (
          !node.textContent?.trim() &&
          !node.querySelector("img") &&
          !prefix.length
        )
          return null;
      }

      const children = [
        ...prefix,
        ...childNodes.map(processNode).filter(Boolean),
      ] as (() => any)[];
      return () =>
        h(
          tag,
          props,
          children.map((child) => child()),
        );
    }

    return () =>
      h(
        ClientOnly,
        {},
        {
          placeholder: () =>
            h(
              "div",
              { class: "flex flex-col gap-3 py-1", "aria-busy": "true" },
              ["w-full", "w-full", "w-11/12", "w-4/5", "w-3/5"].map((w) =>
                h(Skeleton, { class: `h-3.5 ${w}` }),
              ),
            ),
          default: () => {
            const doc = parse(
              `<div class="rule-content rule-content-${opts.size}">${opts.html ?? ""}</div>`,
            ) as DocumentFragment;
            const root = doc.children[0]!;
            const render = processNode(root);
            computeMarks(root);
            return render?.();
          },
        },
      );
  },
};
</script>
