import katex from 'katex'
import 'katex/dist/katex.min.css'
import { memo } from 'react'

// Only delimited math reaches KaTeX. Plain text is escaped by React.
const pattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g
export const MathText = memo(({ text }: { text: string }) => (
  <span className="math-text">
    {text.split(pattern).map((part, i) => {
      if (i % 2 === 0) return part
      const displayMode = part.startsWith('$$') || part.startsWith('\\[')
      const n = part[0] === '$' && !displayMode ? 1 : 2
      try {
        const html = katex.renderToString(part.slice(n, -n), {
          throwOnError: true,
          trust: false,
          maxSize: 10,
          maxExpand: 500,
          displayMode,
          strict: 'ignore',
        })
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />
      } catch {
        return part
      }
    })}
  </span>
))
