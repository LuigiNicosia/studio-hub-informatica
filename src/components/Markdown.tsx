"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import clsx from "clsx";
import MermaidDiagram from "./MermaidDiagram";
import { useTheme } from "@/lib/theme";

export default function Markdown({ children, className }: { children: string; className?: string }) {
  const dark = useTheme((s) => s.resolved) === "dark";
  return (
    <div
      className={clsx(
        dark && "prose-invert",
        "prose prose-sm max-w-none prose-headings:font-semibold prose-h2:mt-6 prose-h2:text-lg prose-pre:bg-zinc-900 prose-pre:border prose-pre:border-zinc-800 prose-code:before:content-none prose-code:after:content-none prose-code:text-indigo-200 prose-table:text-sm prose-th:text-zinc-200",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className: cls, children: code, ...props }) {
            const lang = /language-(\w+)/.exec(cls ?? "")?.[1];
            if (lang === "mermaid") return <MermaidDiagram code={String(code).trim()} />;
            return (
              <code className={cls} {...props}>
                {code}
              </code>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
