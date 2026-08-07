declare module "prismjs" {
  interface GrammarToken {
    pattern: RegExp;
    lookbehind?: boolean;
    greedy?: boolean;
    alias?: string | string[];
    inside?: Grammar;
  }

  interface Grammar {
    [name: string]: GrammarToken | RegExp;
  }

  interface Languages {
    [name: string]: Grammar | undefined;
    typescript?: Grammar;
  }

  interface PrismStatic {
    languages: Languages;
    highlight(text: string, grammar: Grammar, language: string): string;
  }

  const Prism: PrismStatic;

  export default Prism;
}
